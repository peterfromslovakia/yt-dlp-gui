const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, powerSaveBlocker, session } = require('electron')
const path = require('path')
const fs = require('fs')
const { checkTools } = require('./tools')
const { fetchInfo, runJob, isHttpUrl } = require('./ytdlp')
const { checkUpdates, updateYtdlp, isSafeReleaseUrl } = require('./updates')

const MAX_PARALLEL = 2
const isDev = process.env.ELECTRON_DEV === '1'

let win = null

// IPC prijímame len z našej vlastnej stránky (dev server alebo lokálny súbor).
function trustedSender(e) {
  const url = (e.senderFrame && e.senderFrame.url) || ''
  return isDev ? url.startsWith('http://localhost:5173') : url.startsWith('file://')
}
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!trustedSender(e)) throw new Error('Untrusted IPC sender')
    return fn(e, ...args)
  })
}
const jobs = new Map() // id -> { data, runner }
const queue = [] // id-čka čakajúcich jobov

// ---- nastavenia (jednoduchý JSON v userData) ----
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')
function loadSettings() {
  try {
    return JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))
  } catch {
    return {}
  }
}
function saveSettings(s) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true })
  fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2))
}
function quitDialogStrings() {
  const lang = loadSettings().lang || 'sk'
  return lang === 'sk'
    ? { title: 'Prebieha sťahovanie', message: 'Skutočne chceš zatvoriť?', detail: 'Všetky bežiace sťahovania sa zrušia.', buttons: ['Zatvoriť', 'Pokračovať'] }
    : { title: 'Downloads running', message: 'Really close?', detail: 'All running downloads will be cancelled.', buttons: ['Close app', 'Keep running'] }
}
function defaultOutDir() {
  return path.join(app.getPath('downloads'), 'YT Downloader')
}

let quitConfirmed = false

function createWindow() {
  win = new BrowserWindow({
    width: 1080,
    height: 760,
    minWidth: 860,
    minHeight: 600,
    backgroundColor: '#0f1115',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  if (isDev) win.loadURL('http://localhost:5173')
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))

  // Zakáž DevTools v produkcii.
  if (!isDev) {
    win.webContents.on('devtools-opened', () => win.webContents.closeDevTools())
  }

  // Externé odkazy otvor v prehliadači, nie v appke.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!isDev || !url.startsWith('http://localhost:5173')) e.preventDefault()
  })

  // Potvrdenie pri zatvorení okna počas aktívneho sťahovania.
  win.on('close', (e) => {
    if (quitConfirmed) return
    const anyActive = [...jobs.values()].some((j) => ACTIVE.includes(j.data.status))
    if (!anyActive) return
    e.preventDefault()
    const s = quitDialogStrings()
    dialog.showMessageBox(win, {
      type: 'warning', title: s.title, message: s.message, detail: s.detail,
      buttons: s.buttons, defaultId: 1, cancelId: 1
    }).then(({ response }) => {
      if (response === 0) {
        for (const j of jobs.values()) if (j.runner) j.runner.cancel()
        quitConfirmed = true
        win.destroy()
      }
    })
  })
}

const ACTIVE = ['downloading', 'processing', 'converting']
let blockerId = null

// Počas sťahovania a prekódovania nenecháme Mac uspať.
function updateBlocker() {
  const anyActive = [...jobs.values()].some((j) => ACTIVE.includes(j.data.status))
  if (anyActive && blockerId === null) blockerId = powerSaveBlocker.start('prevent-app-suspension')
  if (!anyActive && blockerId !== null) {
    powerSaveBlocker.stop(blockerId)
    blockerId = null
  }
}

function emit(id, patch) {
  const job = jobs.get(id)
  if (!job) return
  Object.assign(job.data, patch)
  if (win && !win.isDestroyed()) win.webContents.send('job:update', { id, ...patch })
  updateBlocker()
}

// Hardvérové kódovanie sa použije, ak ho ffmpeg ponúka a čip (alebo ručná voľba) to dovoľuje.
let toolsCache = null
async function getTools(force = false) {
  if (!toolsCache || force) toolsCache = await checkTools()
  return toolsCache
}
function decideHw(chipMode, tools, codec) {
  const has = codec === 'hevc' ? tools.encoders.hevc_hw : tools.encoders.h264_hw
  if (!has) return false
  if (chipMode === 'intel') return false
  if (chipMode === 'apple') return true
  return !!tools.chip.isAppleSilicon
}

function pump() {
  const running = [...jobs.values()].filter((j) => ACTIVE.includes(j.data.status)).length
  let free = MAX_PARALLEL - running
  while (free > 0 && queue.length) {
    const id = queue.shift()
    const job = jobs.get(id)
    if (!job || job.data.status !== 'queued') continue
    const outDir = job.data.outDir
    fs.mkdirSync(outDir, { recursive: true })
    job.runner = runJob(job.data, outDir, (patch) => {
      emit(id, patch)
      if (['done', 'error', 'cancelled'].includes(patch.status)) pump()
    })
    free--
  }
}

// ---- IPC ----
handle('tools:check', () => getTools(true))

handle('settings:get', () => {
  const s = loadSettings()
  return { outDir: s.outDir || defaultOutDir(), chipMode: s.chipMode || 'auto', autoUpdateCheck: s.autoUpdateCheck !== false, lang: s.lang || 'sk' }
})

handle('settings:set', (_e, patch) => {
  const s = loadSettings()
  if (patch && ['auto', 'apple', 'intel'].includes(patch.chipMode)) s.chipMode = patch.chipMode
  if (patch && typeof patch.autoUpdateCheck === 'boolean') s.autoUpdateCheck = patch.autoUpdateCheck
  if (patch && (patch.lang === 'sk' || patch.lang === 'en')) s.lang = patch.lang
  saveSettings(s)
  return { outDir: s.outDir || defaultOutDir(), chipMode: s.chipMode || 'auto', autoUpdateCheck: s.autoUpdateCheck !== false, lang: s.lang || 'sk' }
})

handle('clipboard:read', () => clipboard.readText())

handle('settings:chooseDir', async () => {
  const res = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: loadSettings().outDir || defaultOutDir()
  })
  if (res.canceled || !res.filePaths[0]) return null
  const s = loadSettings()
  s.outDir = res.filePaths[0]
  saveSettings(s)
  return s.outDir
})

handle('info:fetch', async (_e, url) => {
  try {
    return { ok: true, info: await fetchInfo(String(url || '').trim()) }
  } catch (err) {
    return { ok: false, error: err.message }
  }
})

handle('job:add', async (_e, payload) => {
  const items = Array.isArray(payload) ? payload : [payload]
  const settings = loadSettings()
  const outDir = settings.outDir || defaultOutDir()
  const tools = await getTools()
  const added = []
  for (const p of items) {
    if (!isHttpUrl(p.url)) continue
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const data = {
      id,
      url: p.url,
      title: String(p.title || p.url),
      thumbnail: p.thumbnail || null,
      mode: p.mode === 'audio' ? 'audio' : 'video',
      container: ['mp4', 'mov', 'mkv'].includes(p.container) ? p.container : 'mp4',
      audioFormat: ['mp3', 'm4a', 'wav'].includes(p.audioFormat) ? p.audioFormat : 'mp3',
      height: Number(p.height) || 0,
      fps: Number(p.fps) || 0,
      convert: ['hevc', 'h264'].includes(p.convert) ? p.convert : 'none',
      convertQuality: ['low', 'standard', 'high'].includes(p.convertQuality) ? p.convertQuality : 'standard',
      keepOriginal: p.keepOriginal !== false,
      hw: false,
      cookies: ['none', 'chrome', 'firefox', 'safari', 'brave', 'edge', 'opera', 'chromium', 'vivaldi'].includes(p.cookies) ? p.cookies : 'none',
      subs: !!p.subs,
      thumb: !!p.thumb,
      outDir,
      status: 'queued',
      percent: 0,
      speed: '',
      eta: '',
      error: null,
      file: null
    }
    data.hw = data.convert !== 'none' && decideHw(settings.chipMode || 'auto', tools, data.convert)
    jobs.set(id, { data, runner: null })
    queue.push(id)
    added.push(data)
  }
  pump()
  return added
})

handle('job:cancel', (_e, id) => {
  const job = jobs.get(id)
  if (!job) return
  if (job.data.status === 'queued') {
    const i = queue.indexOf(id)
    if (i >= 0) queue.splice(i, 1)
    emit(id, { status: 'cancelled' })
  } else if (job.runner) {
    job.runner.cancel()
  }
})

handle('job:remove', (_e, id) => {
  const job = jobs.get(id)
  if (job && ['done', 'error', 'cancelled'].includes(job.data.status)) jobs.delete(id)
})

handle('job:reveal', (_e, id) => {
  const job = jobs.get(id)
  if (!job) return
  if (job.data.file && fs.existsSync(job.data.file)) shell.showItemInFolder(job.data.file)
  else shell.openPath(job.data.outDir)
})

handle('update:check', async () => {
  const tools = await getTools()
  try {
    return await checkUpdates({ ytdlpVersion: tools.ytdlp.version, appVersion: app.getVersion() })
  } catch {
    return { ytdlp: null, app: null }
  }
})

handle('update:ytdlp', async () => {
  if ([...jobs.values()].some((j) => ACTIVE.includes(j.data.status))) return { ok: false, error: 'ERR_BUSY' }
  try {
    await updateYtdlp()
    const tools = await getTools(true)
    return { ok: true, version: tools.ytdlp.version }
  } catch (err) {
    return { ok: false, error: err.message }
  }
})

handle('update:openRelease', (_e, url) => {
  if (isSafeReleaseUrl(url)) shell.openExternal(url)
})

handle('folder:open', () => {
  const dir = loadSettings().outDir || defaultOutDir()
  fs.mkdirSync(dir, { recursive: true })
  return shell.openPath(dir)
})

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (ev) => ev.preventDefault())
})

app.whenReady().then(() => {
  // Povolené sú len notifikácie, všetky ostatné oprávnenia (kamera, poloha, ...) zamietame.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'notifications'))
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'notifications')

  // Odstráň macOS quarantine z bundled bináriek — inak ich Gatekeeper zablokuje pri prvom spustení.
  if (process.platform === 'darwin' && process.resourcesPath) {
    const { execFile } = require('child_process')
    const binDir = path.join(process.resourcesPath, 'bin')
    if (fs.existsSync(binDir)) {
      execFile('xattr', ['-r', '-d', 'com.apple.quarantine', binDir], { timeout: 5000 }, () => {})
    }
  }

  // Ikona v Docku aj pri vývojovom spustení (v zabalenej appke ju dodá samotný balík).
  if (process.platform === 'darwin' && app.dock) {
    try {
      const icon = path.join(__dirname, '..', 'build', 'icon.png')
      if (fs.existsSync(icon)) app.dock.setIcon(icon)
    } catch {}
  }
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Cmd+Q / menu Quit: potvrdenie, ak beží sťahovanie.
app.on('before-quit', (e) => {
  if (quitConfirmed) return
  const anyActive = [...jobs.values()].some((j) => ACTIVE.includes(j.data.status))
  if (!anyActive) {
    for (const j of jobs.values()) if (j.runner) j.runner.cancel()
    quitConfirmed = true
    return
  }
  e.preventDefault()
  const s = quitDialogStrings()
  dialog.showMessageBox(win, {
    type: 'warning', title: s.title, message: s.message, detail: s.detail,
    buttons: s.buttons, defaultId: 1, cancelId: 1
  }).then(({ response }) => {
    if (response === 0) {
      for (const j of jobs.values()) if (j.runner) j.runner.cancel()
      quitConfirmed = true
      app.quit()
    }
  })
})

app.on('window-all-closed', () => app.quit())
