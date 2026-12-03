const { execFile } = require('child_process')
const fs = require('fs')
const { findBinary } = require('./tools')

// Repozitár appky. Zmeň, ak projekt zverejníš pod iným názvom.
const APP_REPO = 'peterfromslovakia/yt-downloader'
const YTDLP_REPO = 'yt-dlp/yt-dlp'

function parseVersion(v) {
  return String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((x) => parseInt(x, 10) || 0)
}

// 1 ak a je novšia než b, -1 ak staršia, 0 ak rovnaká. Funguje pre 0.1.0 aj 2026.11.23.
function compareVersions(a, b) {
  const A = parseVersion(a)
  const B = parseVersion(b)
  const n = Math.max(A.length, B.length)
  for (let i = 0; i < n; i++) {
    const d = (A[i] || 0) - (B[i] || 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}

async function latestRelease(repo) {
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'yt-downloader' },
    signal: AbortSignal.timeout(10000)
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  const text = await res.text()
  if (text.length > 100_000) throw new Error('GitHub response too large')
  const j = JSON.parse(text)
  return { tag: j.tag_name, url: j.html_url }
}

// Odkaz na vydanie otvárame v prehliadači len ak patrí repozitáru appky.
function isSafeReleaseUrl(url) {
  return typeof url === 'string' && url.startsWith(`https://github.com/${APP_REPO}/`)
}

async function checkUpdates({ ytdlpVersion, appVersion }) {
  const [y, a] = await Promise.allSettled([
    ytdlpVersion ? latestRelease(YTDLP_REPO) : Promise.resolve(null),
    latestRelease(APP_REPO)
  ])
  const out = { ytdlp: null, app: null }
  if (ytdlpVersion && y.status === 'fulfilled' && y.value) {
    out.ytdlp = {
      current: ytdlpVersion,
      latest: y.value.tag,
      available: compareVersions(y.value.tag, ytdlpVersion) > 0
    }
  }
  if (a.status === 'fulfilled') {
    if (!a.value) out.app = { current: appVersion, notFound: true, available: false }
    else if (isSafeReleaseUrl(a.value.url)) {
      out.app = {
        current: appVersion,
        latest: a.value.tag.replace(/^v/i, ''),
        url: a.value.url,
        available: compareVersions(a.value.tag, appVersion) > 0
      }
    }
  }
  return out
}

function exec(bin, args, env) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { env, timeout: 5 * 60 * 1000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (!err) return resolve(String(stdout))
      const last = String(stderr || err.message).split('\n').map((l) => l.trim()).filter(Boolean).pop()
      reject(new Error(last || 'update failed'))
    })
  })
}

// Homebrew inštaláciu aktualizuje brew (kontroluje integritu balíkov), inak yt-dlp -U.
async function updateYtdlp() {
  const bin = findBinary('yt-dlp')
  if (!bin) throw new Error('ERR_NO_YTDLP')
  let real = bin
  try {
    real = fs.realpathSync(bin)
  } catch {}
  const viaBrew = /\/Cellar\//.test(real) || /\/homebrew\//i.test(real)
  const env = {
    ...process.env,
    PATH: ['/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin', process.env.PATH || ''].join(':'),
    HOMEBREW_NO_ENV_HINTS: '1'
  }
  if (viaBrew) {
    const brew = findBinary('brew')
    if (!brew) throw new Error('ERR_NO_BREW')
    await exec(brew, ['upgrade', 'yt-dlp'], env)
  } else {
    await exec(bin, ['-U'], env)
  }
}

module.exports = { checkUpdates, updateYtdlp, compareVersions, isSafeReleaseUrl, APP_REPO }
