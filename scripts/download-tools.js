#!/usr/bin/env node
// Downloads yt-dlp and copies ffmpeg/ffprobe into resources/bin/
// Run before building: node scripts/download-tools.js

const https = require('https')
const http = require('http')
const fs = require('fs')
const path = require('path')

const platform = process.platform
const binDir = path.join(__dirname, '..', 'resources', 'bin')
fs.mkdirSync(binDir, { recursive: true })

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http
    const file = fs.createWriteStream(dest)
    const req = proto.get(url, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303) {
        file.close()
        fs.rmSync(dest, { force: true })
        return download(res.headers.location, dest).then(resolve).catch(reject)
      }
      if (res.statusCode !== 200) {
        file.close()
        fs.rmSync(dest, { force: true })
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`))
      }
      let downloaded = 0
      const total = parseInt(res.headers['content-length'] || '0', 10)
      res.on('data', (chunk) => {
        downloaded += chunk.length
        if (total > 0) {
          const pct = Math.round((downloaded / total) * 100)
          process.stdout.write(`\r  ${pct}% (${Math.round(downloaded / 1024 / 1024)} MB)   `)
        }
      })
      res.pipe(file)
      file.on('finish', () => { file.close(); process.stdout.write('\n'); resolve() })
    })
    req.on('error', (e) => { file.close(); fs.rmSync(dest, { force: true }); reject(e) })
    req.setTimeout(60000, () => { req.destroy(); reject(new Error('Download timeout')) })
  })
}

function copyBin(src, dest) {
  fs.copyFileSync(src, dest)
  if (platform !== 'win32') fs.chmodSync(dest, 0o755)
  console.log(`  Copied from npm: ${path.basename(dest)}`)
}

async function main() {
  // ---- yt-dlp ----
  const ytdlpUrls = {
    darwin: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos',
    win32:  'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
    linux:  'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp'
  }
  const ytdlpName = platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  const ytdlpDest = path.join(binDir, ytdlpName)
  const ytdlpUrl = ytdlpUrls[platform] || ytdlpUrls.linux

  console.log(`Downloading yt-dlp (${platform})...`)
  await download(ytdlpUrl, ytdlpDest)
  if (platform !== 'win32') fs.chmodSync(ytdlpDest, 0o755)
  console.log(`  OK: ${ytdlpDest}`)

  // ---- ffmpeg ----
  const ffmpegName = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  const ffmpegDest = path.join(binDir, ffmpegName)
  console.log('Copying ffmpeg from npm package...')
  try {
    const ffmpegSrc = require('ffmpeg-static')
    copyBin(ffmpegSrc, ffmpegDest)
    console.log(`  OK: ${ffmpegDest}`)
  } catch (e) {
    console.error('  ERROR: ffmpeg-static not found. Run: npm install ffmpeg-static --save-dev')
    process.exit(1)
  }

  // ---- ffprobe ----
  const ffprobeName = platform === 'win32' ? 'ffprobe.exe' : 'ffprobe'
  const ffprobeDest = path.join(binDir, ffprobeName)
  console.log('Copying ffprobe from npm package...')
  try {
    const ffprobeSrc = require('@ffprobe-installer/ffprobe').path
    copyBin(ffprobeSrc, ffprobeDest)
    console.log(`  OK: ${ffprobeDest}`)
  } catch (e) {
    console.warn('  WARNING: @ffprobe-installer/ffprobe not found — conversion progress will show 0%.')
  }

  console.log('\nAll tools ready in resources/bin/')
}

main().catch((e) => { console.error(e.message); process.exit(1) })
