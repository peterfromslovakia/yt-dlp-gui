const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

const isWindows = process.platform === 'win32'

// GUI apps on macOS don't inherit PATH from the terminal; search known locations explicitly.
// Bundled binaries (resources/bin) are listed last — system installations take priority,
// bundled serve as a fallback for users who have nothing installed.
const SEARCH_DIRS = [
  // macOS: Homebrew (Apple Silicon and Intel)
  '/opt/homebrew/bin',
  '/usr/local/bin',
  // macOS/Linux: system paths
  '/usr/bin',
  '/opt/local/bin',
  // Linux: Homebrew on Linux
  '/home/linuxbrew/.linuxbrew/bin',
  '/opt/linuxbrew/bin',
  // Windows: common install locations
  ...(isWindows ? [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'yt-dlp'),
    path.join(process.env.USERPROFILE || '', 'bin'),
    path.join(process.env.USERPROFILE || '', 'scoop', 'shims'),
    'C:\\tools\\ffmpeg\\bin',
    'C:\\ffmpeg\\bin',
  ] : []),
  ...(process.env.PATH || '').split(path.delimiter),
  // Bundled binaries (fallback — only in packaged app via extraResources)
  ...(process.resourcesPath ? [path.join(process.resourcesPath, 'bin')] : [])
]

function findBinary(name) {
  // On Windows, try both name.exe and plain name.
  const candidates = isWindows ? [`${name}.exe`, name] : [name]
  for (const dir of SEARCH_DIRS) {
    if (!dir) continue
    for (const candidate of candidates) {
      const full = path.join(dir, candidate)
      try {
        fs.accessSync(full, fs.constants.X_OK)
        return full
      } catch {}
    }
  }
  return null
}

function run(bin, args, timeout = 10000) {
  return new Promise((resolve) => {
    if (!bin) return resolve(null)
    execFile(bin, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve(null)
      resolve(String(stdout))
    })
  })
}

// Zistí čip. Na Apple Silicon vracia os.cpus() model typu "Apple M5".
function detectChip() {
  const model = ((os.cpus()[0] || {}).model || '').trim()
  const isMac = process.platform === 'darwin'
  const isAppleSilicon = isMac && (process.arch === 'arm64' || /^Apple /i.test(model))
  return {
    name: model || process.arch,
    arch: process.arch,
    isMac,
    isAppleSilicon
  }
}

async function checkTools() {
  const ytdlp = findBinary('yt-dlp')
  const ffmpeg = findBinary('ffmpeg')
  const ytdlpOut = await run(ytdlp, ['--version'])
  const ffmpegOut = await run(ffmpeg, ['-version'])
  const encOut = (await run(ffmpeg, ['-hide_banner', '-encoders'], 15000)) || ''
  return {
    ytdlp: { path: ytdlp, version: ytdlpOut ? ytdlpOut.split('\n')[0].trim() : null },
    ffmpeg: { path: ffmpeg, version: ffmpegOut ? ffmpegOut.split('\n')[0].trim() : null },
    chip: detectChip(),
    encoders: {
      hevc_hw: encOut.includes('hevc_videotoolbox'),
      h264_hw: encOut.includes('h264_videotoolbox')
    },
    platform: process.platform
  }
}

module.exports = { findBinary, checkTools, detectChip }
