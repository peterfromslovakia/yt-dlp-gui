const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

// GUI aplikácie na macOS nededia PATH z terminálu, preto hľadáme na známych miestach.
const SEARCH_DIRS = [
  '/opt/homebrew/bin',
  '/usr/local/bin',
  '/usr/bin',
  '/opt/local/bin',
  ...(process.env.PATH || '').split(path.delimiter)
]

function findBinary(name) {
  for (const dir of SEARCH_DIRS) {
    if (!dir) continue
    const full = path.join(dir, name)
    try {
      fs.accessSync(full, fs.constants.X_OK)
      return full
    } catch {}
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
    }
  }
}

module.exports = { findBinary, checkTools, detectChip }
