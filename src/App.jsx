import React, { useEffect, useMemo, useRef, useState } from 'react'
import { detectLang, saveLang, makeT, translateError } from './i18n.js'

const PRESET_HEIGHTS = [2160, 1440, 1080, 720, 480, 360]
const CONTAINERS = ['mp4', 'mov', 'mkv']
const AUDIO_FORMATS = ['mp3', 'm4a', 'wav']
const ACTIVE = ['downloading', 'processing', 'converting']
const FINISHED = ['done', 'error', 'cancelled']
const FILENAME_STYLES = ['default', 'title_only', 'uploader_title', 'date_title']

const DEFAULT_OPTS = {
  mode: 'video',
  height: 0,
  fps: 0,
  container: 'mkv',
  audioFormat: 'mp3',
  convert: 'none',
  convertQuality: 'standard',
  keepOriginal: true,
  cookies: 'none',
  subs: false,
  thumb: false,
  startTime: '',
  endTime: '',
  filenameStyle: 'default'
}

// Opts keys that are remembered between sessions (not startTime/endTime — those are video-specific)
const PERSISTENT_OPTS = ['mode', 'container', 'audioFormat', 'convert', 'convertQuality', 'keepOriginal', 'cookies', 'subs', 'thumb', 'filenameStyle']

function fmtDuration(sec) {
  if (!sec) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  const mm = String(m).padStart(h ? 2 : 1, '0')
  const ss = String(s).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

function fmtSize(bytes) {
  if (!bytes) return ''
  const gb = bytes / 1024 ** 3
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`
}

function heightTag(h) {
  return h >= 4320 ? ' (8K)' : h >= 2160 ? ' (4K)' : h >= 1440 ? ' (2K)' : h >= 1080 ? ' (Full HD)' : h >= 720 ? ' (HD)' : ''
}

function qualityLabel(t, q, isMax) {
  const fps = q.fps !== 30 ? q.fps : ''
  const parts = [`${q.height}p${fps}${heightTag(q.height)}`]
  if (q.codecs.length) parts.push(q.codecs.join('/'))
  if (q.size) parts.push(`~${fmtSize(q.size)}`)
  return (isMax ? t('quality.maxPrefix') : '') + parts.join(' · ')
}

function engineIsHw(tools, chipMode, codec) {
  if (!tools) return false
  const has = codec === 'hevc' ? tools.encoders.hevc_hw : tools.encoders.h264_hw
  if (!has) return false
  if (chipMode === 'intel') return false
  if (chipMode === 'apple') return true
  return !!tools.chip.isAppleSilicon
}

const STATUS_ICONS = {
  queued: '○',
  downloading: '↓',
  processing: '⚙',
  converting: '↻',
  done: '✓',
  error: '✕',
  cancelled: '–'
}

function Segmented({ value, options, onChange, labels }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o} type="button" className={o === value ? 'active' : ''} onClick={() => onChange(o)}>
          {labels ? labels[o] : o.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

const COOKIE_BROWSERS = ['chrome', 'firefox', 'safari', 'brave', 'edge', 'opera', 'chromium', 'vivaldi']

function installCmd(platform, missingNames) {
  const pkgs = missingNames.join(' ')
  if (platform === 'win32') {
    const winPkgs = missingNames.map((n) => (n === 'yt-dlp' ? 'yt-dlp.yt-dlp' : 'Gyan.FFmpeg')).join(' ')
    return `winget install ${winPkgs}`
  }
  if (platform === 'linux') return `sudo apt install ${pkgs}`
  return `brew install ${pkgs}`
}

function Options({ t, opts, setOpts, qualities, tools, chipMode }) {
  const set = (patch) => setOpts((o) => ({ ...o, ...patch }))
  const hasQ = qualities && qualities.length > 0
  const value = `${opts.height}x${opts.fps}`
  const topHeight = opts.height || (hasQ ? qualities[0].height : 0)
  const showAboveNote = topHeight > 1080 && opts.convert === 'none' && opts.container !== 'mkv'
  const converting = opts.mode === 'video' && opts.convert !== 'none'

  return (
    <div className="options">
      <div className="mode-tabs">
        <button type="button" className={opts.mode === 'video' ? 'active' : ''} onClick={() => set({ mode: 'video' })}>
          {t('mode.video')}
        </button>
        <button type="button" className={opts.mode === 'audio' ? 'active' : ''} onClick={() => set({ mode: 'audio' })}>
          {t('mode.audio')}
        </button>
      </div>

      {opts.mode === 'video' ? (
        <>
          <label className="field">
            <span>{t('quality')}</span>
            <select
              value={value}
              onChange={(e) => {
                const [h, f] = e.target.value.split('x').map(Number)
                set({ height: h, fps: f })
              }}
            >
              {hasQ
                ? qualities.map((q, i) => (
                    <option key={`${q.height}x${q.fps}`} value={`${q.height}x${q.fps}`}>
                      {qualityLabel(t, q, i === 0)}
                    </option>
                  ))
                : [
                    <option key="max" value="0x0">
                      {t('quality.max')}
                    </option>,
                    ...PRESET_HEIGHTS.map((h) => (
                      <option key={h} value={`${h}x0`}>
                        {`${h}p${heightTag(h)}`}
                      </option>
                    ))
                  ]}
            </select>
          </label>

          <div className="field">
            <span>{t('format')}</span>
            <Segmented value={opts.container} options={CONTAINERS} onChange={(container) => set({ container })} />
          </div>

          <label className="field">
            <span>{t('convert')}</span>
            <select value={opts.convert} onChange={(e) => set({ convert: e.target.value })}>
              <option value="none">{t('convert.none')}</option>
              <option value="hevc">{t('convert.hevc')}</option>
              <option value="h264">{t('convert.h264')}</option>
            </select>
          </label>

          {showAboveNote && <p className="muted note">{t('note.above1080')}</p>}

          {converting && (
            <>
              <div className="field">
                <span>{t('convertQuality')}</span>
                <Segmented
                  value={opts.convertQuality}
                  options={['low', 'standard', 'high']}
                  labels={{ low: t('cq.low'), standard: t('cq.standard'), high: t('cq.high') }}
                  onChange={(convertQuality) => set({ convertQuality })}
                />
              </div>
              <p className="muted note">
                {engineIsHw(tools, chipMode, opts.convert) ? t('engine.hw') : t('engine.sw')}
              </p>
              <label className="check">
                <input type="checkbox" checked={opts.keepOriginal} onChange={(e) => set({ keepOriginal: e.target.checked })} />
                {t('keepOriginal')}
              </label>
            </>
          )}
        </>
      ) : (
        <div className="field">
          <span>{t('audioFormat')}</span>
          <Segmented value={opts.audioFormat} options={AUDIO_FORMATS} onChange={(audioFormat) => set({ audioFormat })} />
        </div>
      )}

      <div className="field time-range-row">
        <span>{t('timeRange')}</span>
        <div className="time-range-inputs">
          <input
            type="text"
            className="time-input"
            placeholder={t('timeRange.from')}
            value={opts.startTime}
            onChange={(e) => set({ startTime: e.target.value })}
          />
          <span className="muted">–</span>
          <input
            type="text"
            className="time-input"
            placeholder={t('timeRange.to')}
            value={opts.endTime}
            onChange={(e) => set({ endTime: e.target.value })}
          />
        </div>
      </div>
      {(opts.startTime || opts.endTime) && (
        <p className="muted note">{t('timeRange.hint')}</p>
      )}

      <label className="field">
        <span>{t('filenameStyle')}</span>
        <select value={opts.filenameStyle} onChange={(e) => set({ filenameStyle: e.target.value })}>
          {FILENAME_STYLES.map((s) => (
            <option key={s} value={s}>{t(`filenameStyle.${s}`)}</option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>{t('cookies')}</span>
        <select value={opts.cookies || 'none'} onChange={(e) => set({ cookies: e.target.value })}>
          <option value="none">{t('cookies.none')}</option>
          {COOKIE_BROWSERS.map((b) => (
            <option key={b} value={b}>{b.charAt(0).toUpperCase() + b.slice(1)}</option>
          ))}
        </select>
      </label>
      {opts.cookies && opts.cookies !== 'none' && (
        <p className="muted note">{t('cookies.hint')}</p>
      )}

      <div className="checks">
        <label className="check">
          <input type="checkbox" checked={opts.subs} onChange={(e) => set({ subs: e.target.checked })} />
          {t('subs')}
        </label>
        <label className="check">
          <input type="checkbox" checked={opts.thumb} onChange={(e) => set({ thumb: e.target.checked })} />
          {t('thumb')}
        </label>
      </div>
    </div>
  )
}

function InfoCard({ t, info, opts, setOpts, onAdd, tools, chipMode }) {
  const [selected, setSelected] = useState(() => new Set())

  useEffect(() => {
    if (info.kind === 'playlist') setSelected(new Set(info.entries.map((e) => e.id)))
  }, [info])

  if (info.kind === 'video') {
    return (
      <section className="card">
        <div className="video-head">
          {info.thumbnail && <img src={info.thumbnail} alt="" />}
          <div>
            <h2>{info.title}</h2>
            <p className="muted">
              {info.uploader}
              {info.duration ? ` · ${fmtDuration(info.duration)}` : ''}
            </p>
          </div>
        </div>
        <Options t={t} opts={opts} setOpts={setOpts} qualities={info.qualities} tools={tools} chipMode={chipMode} />
        <button
          className="primary"
          onClick={() => onAdd([{ url: info.url, title: info.title, thumbnail: info.thumbnail }])}
        >
          {t('add')}
        </button>
      </section>
    )
  }

  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  const allOn = selected.size === info.entries.length

  return (
    <section className="card">
      <h2>{info.title}</h2>
      <p className="muted">
        {info.uploader ? `${info.uploader} · ` : ''}
        {t('videosCount', { n: info.entries.length })}
      </p>
      <div className="playlist-tools">
        <label className="check">
          <input
            type="checkbox"
            checked={allOn}
            onChange={() => setSelected(allOn ? new Set() : new Set(info.entries.map((e) => e.id)))}
          />
          {t('selectAll')}
        </label>
        <span className="muted">{t('selected', { n: selected.size })}</span>
      </div>
      <ul className="entries">
        {info.entries.map((e, i) => (
          <li key={e.id}>
            <label className="check">
              <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} />
              <span className="idx">{i + 1}.</span>
              <span className="etitle">{e.title}</span>
              <span className="muted">{fmtDuration(e.duration)}</span>
            </label>
          </li>
        ))}
      </ul>
      <Options t={t} opts={opts} setOpts={setOpts} qualities={null} tools={tools} chipMode={chipMode} />
      <button
        className="primary"
        disabled={!selected.size}
        onClick={() =>
          onAdd(
            info.entries
              .filter((e) => selected.has(e.id))
              .map((e) => ({ url: e.url, title: e.title, thumbnail: e.thumbnail }))
          )
        }
      >
        {t('addSelected', { n: selected.size })}
      </button>
    </section>
  )
}

function JobRow({ t, job, onRemove, onRetry }) {
  const active = ACTIVE.includes(job.status)
  const finished = FINISHED.includes(job.status)
  const q = job.height ? `${job.height}p${job.fps > 30 ? job.fps : ''}` : t('job.max')
  const convTag = job.convert === 'hevc' ? 'HEVC' : job.convert === 'h264' ? 'H.264' : ''
  const meta =
    job.mode === 'audio'
      ? t('job.audio', { fmt: job.audioFormat.toUpperCase() })
      : convTag
      ? `MKV · ${q} → ${convTag} ${job.container.toUpperCase()}`
      : `${job.container.toUpperCase()} · ${q}`

  const parts = [meta]
  if (job.startTime || job.endTime) {
    parts.push(t('job.timeRange', { from: job.startTime || '0:00', to: job.endTime || 'end' }))
  }
  if (job.status === 'downloading') {
    if (job.speed) parts.push(job.speed)
    if (job.eta) parts.push(t('job.eta', { eta: job.eta }))
  } else if (job.status === 'processing') {
    parts.push(t('job.processing'))
  } else if (job.status === 'converting') {
    parts.push(t('job.converting', { engine: job.hw ? t('job.hw') : t('job.sw') }))
    if (job.speed) parts.push(job.speed)
    if (job.eta) parts.push(t('job.eta', { eta: job.eta }))
  }

  return (
    <li className={`job ${job.status}`}>
      <div className="job-top">
        <div className="job-left">
          {job.thumbnail && <img className="job-thumb" src={job.thumbnail} alt="" />}
          <div className="job-title" title={job.title}>{job.title}</div>
        </div>
        <span className={`badge ${job.status}`}>
          {STATUS_ICONS[job.status]} {t(`status.${job.status}`)}
        </span>
      </div>
      <div className="job-meta muted">{parts.join(' · ')}</div>
      {(active || job.status === 'done') && (
        <div className="bar">
          <div
            className={`fill ${job.status === 'processing' ? 'indeterminate' : ''}`}
            style={{ width: job.status === 'processing' ? '100%' : `${Math.min(100, job.percent || 0)}%` }}
          />
        </div>
      )}
      {job.status === 'error' && <div className="error-text">{translateError(t, job.error)}</div>}
      <div className="job-actions">
        {(active || job.status === 'queued') && <button onClick={() => window.api.cancelJob(job.id)}>{t('cancel')}</button>}
        {job.status === 'done' && <button onClick={() => window.api.revealJob(job.id)}>{t('reveal')}</button>}
        {job.status === 'error' && <button onClick={() => onRetry(job)}>{t('retry')}</button>}
        {finished && <button onClick={() => onRemove(job.id)}>{t('remove')}</button>}
      </div>
    </li>
  )
}

function HistorySection({ t, history, onClear, onReveal }) {
  const [open, setOpen] = useState(false)
  if (!history || history.length === 0) return null

  return (
    <section className="history-section">
      <div className="history-head" onClick={() => setOpen((v) => !v)}>
        <h2>{t('history.title', { n: history.length })} <span className="toggle-icon">{open ? '▲' : '▼'}</span></h2>
        {open && (
          <button
            className="clear-btn"
            onClick={(e) => { e.stopPropagation(); onClear() }}
          >
            {t('history.clear')}
          </button>
        )}
      </div>
      {open && (
        <ul className="history-list">
          {history.map((h) => {
            const q = h.height ? `${h.height}p` : ''
            const fmt = h.mode === 'audio'
              ? (h.audioFormat || '').toUpperCase()
              : h.convert && h.convert !== 'none'
              ? `${(h.container || '').toUpperCase()} · ${q} → ${h.convert.toUpperCase()}`
              : `${(h.container || '').toUpperCase()}${q ? ' · ' + q : ''}`
            const dateStr = h.date ? new Date(h.date).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
            return (
              <li key={h.id} className="history-item">
                {h.thumbnail && <img className="history-thumb" src={h.thumbnail} alt="" />}
                <div className="history-info">
                  <div className="history-title" title={h.title}>{h.title}</div>
                  <div className="history-meta muted">{[fmt, dateStr].filter(Boolean).join(' · ')}</div>
                </div>
                <button
                  className="history-reveal"
                  onClick={() => onReveal(h.file)}
                  title={h.file || ''}
                >
                  {t('history.reveal')}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default function App() {
  const hasApi = typeof window !== 'undefined' && !!window.api
  const [lang, setLang] = useState(detectLang)
  const t = useMemo(() => makeT(lang), [lang])
  const [tools, setTools] = useState(null)
  const [outDir, setOutDir] = useState('')
  const [chipMode, setChipMode] = useState('auto')
  const [maxParallel, setMaxParallel] = useState(2)
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState(null)
  const [jobs, setJobs] = useState([])
  const [updates, setUpdates] = useState(null)
  const [autoCheck, setAutoCheck] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [updateMsg, setUpdateMsg] = useState('')
  const [history, setHistory] = useState([])
  const jobsRef = useRef([])
  const tRef = useRef(t)
  const optsInitialized = useRef(false)
  const [opts, setOpts] = useState(DEFAULT_OPTS)

  useEffect(() => { jobsRef.current = jobs }, [jobs])
  useEffect(() => {
    tRef.current = t
    document.documentElement.lang = lang
  }, [t, lang])

  // Persist saveable opts when they change (after initial load)
  useEffect(() => {
    if (!hasApi || !optsInitialized.current) return
    const toSave = {}
    for (const k of PERSISTENT_OPTS) toSave[k] = opts[k]
    const timer = setTimeout(() => window.api.setSettings({ opts: toSave }), 400)
    return () => clearTimeout(timer)
  }, [opts])

  useEffect(() => {
    if (!hasApi) return
    window.api.checkTools().then(setTools)
    window.api.getSettings().then((s) => {
      setOutDir(s.outDir)
      setChipMode(s.chipMode || 'auto')
      setAutoCheck(s.autoUpdateCheck !== false)
      setMaxParallel(s.maxParallel || 2)
      if (s.opts) {
        setOpts((o) => ({ ...o, ...s.opts }))
      }
      optsInitialized.current = true
      if (s.autoUpdateCheck !== false) runCheck(true)
    })
    window.api.getHistory().then(setHistory)
    return window.api.onJobUpdate(({ id, ...patch }) => {
      setJobs((list) => list.map((j) => (j.id === id ? { ...j, ...patch } : j)))
      if (patch.status === 'done') {
        window.api.getHistory().then(setHistory)
      }
      if (patch.status === 'done' || patch.status === 'error') {
        const job = jobsRef.current.find((j) => j.id === id)
        if (job && !document.hasFocus()) {
          try {
            new Notification(tRef.current(patch.status === 'done' ? 'notif.done' : 'notif.error'), { body: job.title })
          } catch {}
        }
      }
    })
  }, [hasApi])

  // Po načítaní videa predvyber najvyššiu kvalitu.
  useEffect(() => {
    if (info && info.kind === 'video' && info.qualities.length) {
      setOpts((o) => ({ ...o, height: info.qualities[0].height, fps: info.qualities[0].fps }))
    } else if (info && info.kind === 'playlist') {
      setOpts((o) => ({ ...o, height: 0, fps: 0 }))
    }
  }, [info])

  const missing = tools && (!tools.ytdlp.path || !tools.ffmpeg.path)

  async function load(e, override) {
    e && e.preventDefault && e.preventDefault()
    const target = (override !== undefined ? override : url).trim()
    if (!target || loading) return
    setLoading(true)
    setError('')
    setInfo(null)
    const res = await window.api.fetchInfo(target)
    setLoading(false)
    if (!res.ok) return setError(res.error)
    setInfo(res.info)
  }

  async function pasteAndLoad() {
    const text = ((await window.api.readClipboard()) || '').trim()
    if (!text) return
    setUrl(text)
    load(null, text)
  }

  function onDrop(e) {
    e.preventDefault()
    const text = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split('\n')[0].trim()
    if (text) {
      setUrl(text)
      load(null, text)
    }
  }

  async function addJobs(items) {
    const payload = items.map((it) => ({ ...it, ...opts }))
    const added = await window.api.addJobs(payload)
    setJobs((list) => [...list, ...added])
  }

  const removeJob = (id) => {
    window.api.removeJob(id)
    setJobs((list) => list.filter((j) => j.id !== id))
  }

  const clearFinished = () => {
    jobs.filter((j) => FINISHED.includes(j.status)).forEach((j) => window.api.removeJob(j.id))
    setJobs((list) => list.filter((j) => !FINISHED.includes(j.status)))
  }

  const changeLang = (l) => {
    setLang(l)
    saveLang(l)
    if (hasApi) window.api.setSettings({ lang: l })
  }

  async function retryJob(job) {
    const added = await window.api.addJobs([job])
    if (added && added.length) {
      window.api.removeJob(job.id)
      setJobs((list) => [...list.filter((j) => j.id !== job.id), ...added])
    }
  }

  const changeChip = async (mode) => {
    setChipMode(mode)
    await window.api.setSettings({ chipMode: mode })
  }

  const changeParallel = async (n) => {
    const val = Number(n)
    setMaxParallel(val)
    await window.api.setSettings({ maxParallel: val })
  }

  async function runCheck(silent) {
    if (!silent) setUpdateMsg(tRef.current('update.checking'))
    const res = await window.api.checkUpdates()
    setUpdates(res)
    if (!silent) {
      const any = (res.ytdlp && res.ytdlp.available) || (res.app && res.app.available)
      setUpdateMsg(any ? '' : tRef.current('update.upToDate'))
    }
  }

  async function doUpdateYtdlp() {
    setUpdating(true)
    setUpdateMsg('')
    const res = await window.api.updateYtdlp()
    setUpdating(false)
    if (!res.ok) return setUpdateMsg(t('update.failed', { error: translateError(t, res.error) }))
    setTools(await window.api.checkTools())
    const same = updates && updates.ytdlp && res.version === updates.ytdlp.current
    setUpdateMsg(same ? t('update.ytdlp.same', { version: res.version }) : t('update.ytdlp.done', { version: res.version }))
    if (!same) setUpdates((u) => (u && u.ytdlp ? { ...u, ytdlp: { ...u.ytdlp, available: false } } : u))
  }

  async function toggleAutoCheck(on) {
    setAutoCheck(on)
    await window.api.setSettings({ autoUpdateCheck: on })
  }

  const clearHistory = async () => {
    await window.api.clearHistory()
    setHistory([])
  }

  const revealHistory = (filePath) => {
    if (filePath) window.api.revealHistory(filePath)
  }

  if (!hasApi) {
    return (
      <div className="app">
        <p className="error-text">{t('onlyElectron')}</p>
      </div>
    )
  }

  const missingNames = tools ? [!tools.ytdlp.path && 'yt-dlp', !tools.ffmpeg.path && 'ffmpeg'].filter(Boolean) : []
  const busy = jobs.some((j) => ACTIVE.includes(j.status))
  const hwAvailable = tools && (tools.encoders.hevc_hw || tools.encoders.h264_hw)
  const platform = hasApi ? window.api.platform : 'darwin'
  const isMac = platform === 'darwin'

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <header>
        {isMac && <div className="drag" />}
        <h1>{t('app.title')}</h1>
        <div className="outdir">
          <span className="muted">{t('saveTo')}</span>
          <code title={outDir}>{outDir}</code>
          <button onClick={() => window.api.chooseDir().then((d) => d && setOutDir(d))}>{t('change')}</button>
          <button onClick={() => window.api.openFolder()}>{t('open')}</button>
        </div>
        <div className="settings">
          <div className="setting">
            <span className="muted">{t('settings.language')}</span>
            <Segmented value={lang} options={['sk', 'en']} onChange={changeLang} />
          </div>
          <label className="setting">
            <span className="muted">{t('settings.chip')}</span>
            <select value={chipMode} onChange={(e) => changeChip(e.target.value)}>
              <option value="auto">{t('chip.auto', { name: tools ? tools.chip.name : '...' })}</option>
              <option value="apple">{t('chip.apple')}</option>
              <option value="intel">{t('chip.intel')}</option>
            </select>
          </label>
          <label className="setting">
            <span className="muted">{t('settings.parallel')}</span>
            <select value={maxParallel} onChange={(e) => changeParallel(e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          {tools && <span className="muted hint">{hwAvailable ? t('chip.hint.hw') : t('chip.hint.sw')}</span>}
        </div>
        <div className="settings">
          <button onClick={() => runCheck(false)}>{t('update.check')}</button>
          <label className="check">
            <input type="checkbox" checked={autoCheck} onChange={(e) => toggleAutoCheck(e.target.checked)} />
            {t('update.auto')}
          </label>
          {updateMsg && <span className="muted hint">{updateMsg}</span>}
        </div>
      </header>

      {missing && (
        <div className="warn">
          <strong>{t('missing.title')}</strong> {missingNames.join(', ')}{' '}
          {t(platform === 'win32' ? 'missing.body.win' : platform === 'linux' ? 'missing.body.linux' : 'missing.body', {
            cmd: installCmd(platform, missingNames)
          })}
        </div>
      )}

      {updates && updates.ytdlp && updates.ytdlp.available && (
        <div className="notice">
          <span>{t('update.ytdlp', { latest: updates.ytdlp.latest, current: updates.ytdlp.current })}</span>
          <button className="primary" disabled={updating || busy} onClick={doUpdateYtdlp}>
            {updating ? t('update.updating') : t('update.ytdlp.btn')}
          </button>
          {busy && <span className="muted hint">{t('update.busy')}</span>}
        </div>
      )}
      {updates && updates.app && updates.app.available && (
        <div className="notice">
          <span>{t('update.app', { latest: updates.app.latest, current: updates.app.current })}</span>
          <button className="primary" onClick={() => window.api.openRelease(updates.app.url)}>
            {t('update.app.btn')}
          </button>
        </div>
      )}

      <form className="urlbar" onSubmit={load}>
        <input
          type="text"
          placeholder={t('url.placeholder')}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          autoFocus
        />
        <button type="button" onClick={pasteAndLoad} title={t('paste')}>
          {t('paste')}
        </button>
        <button className="primary" type="submit" disabled={loading || !url.trim()}>
          {loading ? t('loading') : t('load')}
        </button>
      </form>
      {error && <div className="error-text">{translateError(t, error)}</div>}

      {info && <InfoCard t={t} info={info} opts={opts} setOpts={setOpts} onAdd={addJobs} tools={tools} chipMode={chipMode} />}

      <section className="queue">
        <div className="queue-head">
          <h2>{t('queue', { n: jobs.length })}</h2>
          {jobs.some((j) => FINISHED.includes(j.status)) && <button onClick={clearFinished}>{t('clearDone')}</button>}
        </div>
        {jobs.length === 0 ? (
          <p className="muted">{t('queue.empty')}</p>
        ) : (
          <ul className="jobs">
            {jobs.map((j) => (
              <JobRow key={j.id} t={t} job={j} onRemove={removeJob} onRetry={retryJob} />
            ))}
          </ul>
        )}
      </section>

      <HistorySection t={t} history={history} onClear={clearHistory} onReveal={revealHistory} />

      <footer className="muted">
        <div className="created">{t('footer.created')}</div>
        <div>
          {tools && tools.ytdlp.version ? `yt-dlp ${tools.ytdlp.version}` : ''}
          {tools && tools.ffmpeg.version ? ` · ${tools.ffmpeg.version.split(' ').slice(0, 3).join(' ')}` : ''}
        </div>
        <div>{t('footer.disclaimer')}</div>
      </footer>
    </div>
  )
}
