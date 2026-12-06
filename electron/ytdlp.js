const { spawn, execFile } = require('child_process')
const fs = require('fs')
const path = require('path')
const { findBinary } = require('./tools')

function isHttpUrl(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

// Chybové kódy (ERR_*) prekladá rozhranie do zvoleného jazyka.
function fetchInfo(url) {
  return new Promise((resolve, reject) => {
    if (!isHttpUrl(url)) return reject(new Error('ERR_BAD_URL'))
    const bin = findBinary('yt-dlp')
    if (!bin) return reject(new Error('ERR_NO_YTDLP'))

    const args = ['-J', '--flat-playlist', '--no-warnings', '--', url]
    const child = spawn(bin, args)
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('error', (e) => reject(e))
    child.on('close', (code) => {
      if (code !== 0) {
        const line = err.split('\n').filter(Boolean).pop() || 'yt-dlp failed'
        return reject(new Error(line.replace(/^ERROR:\s*/, '')))
      }
      try {
        resolve(normalizeInfo(JSON.parse(out)))
      } catch (e) {
        reject(new Error('ERR_PARSE'))
      }
    })
  })
}

function codecFamily(v) {
  const c = String(v).toLowerCase()
  if (c.startsWith('avc')) return 'H.264'
  if (c.startsWith('vp9') || c.startsWith('vp09')) return 'VP9'
  if (c.startsWith('av01')) return 'AV1'
  if (c.startsWith('hev') || c.startsWith('hvc')) return 'HEVC'
  return c.split('.')[0]
}

function normalizeInfo(info) {
  if (info._type === 'playlist') {
    return {
      kind: 'playlist',
      title: info.title || 'Playlist',
      uploader: info.uploader || info.channel || '',
      entries: (info.entries || [])
        .filter((e) => e && e.id)
        .map((e) => ({
          id: e.id,
          title: e.title || e.id,
          url: e.url && /^https?:/.test(e.url) ? e.url : `https://www.youtube.com/watch?v=${e.id}`,
          duration: e.duration || null,
          thumbnail: (e.thumbnails && e.thumbnails.length && e.thumbnails[e.thumbnails.length - 1].url) || null
        }))
    }
  }
  const qmap = new Map()
  let audioSize = 0
  for (const f of info.formats || []) {
    const size = f.filesize || f.filesize_approx || 0
    if (f.vcodec && f.vcodec !== 'none' && f.height) {
      const fps = Math.round(f.fps || 30)
      const key = `${f.height}x${fps}`
      const q = qmap.get(key) || { height: f.height, fps, codecs: new Set(), size: 0 }
      q.codecs.add(codecFamily(f.vcodec))
      q.size = Math.max(q.size, size)
      qmap.set(key, q)
    } else if (f.acodec && f.acodec !== 'none') {
      audioSize = Math.max(audioSize, size)
    }
  }
  const qualities = [...qmap.values()]
    .sort((a, b) => b.height - a.height || b.fps - a.fps)
    .map((q) => ({
      height: q.height,
      fps: q.fps,
      codecs: [...q.codecs],
      size: q.size ? q.size + audioSize : 0
    }))
  return {
    kind: 'video',
    id: info.id,
    title: info.title,
    uploader: info.uploader || info.channel || '',
    duration: info.duration || null,
    thumbnail: info.thumbnail || null,
    url: info.webpage_url || info.original_url,
    qualities
  }
}

// ---------- fáza 1: sťahovanie cez yt-dlp ----------

function buildArgs(job, outDir, ffmpegPath) {
  const convert = job.mode === 'video' && job.convert && job.convert !== 'none'
  const args = ['--newline', '--no-quiet', '--progress', '--no-playlist', '--no-warnings', '--no-mtime']
  args.push('--progress-template', 'download:PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s')
  // Presná cesta k výslednému súboru (po spojení a presune).
  args.push('--print', 'after_move:DONE|%(filepath)s')
  if (ffmpegPath) args.push('--ffmpeg-location', path.dirname(ffmpegPath))

  if (job.mode === 'audio') {
    args.push('-f', 'bestaudio/best', '-x', '--audio-format', job.audioFormat, '--audio-quality', '0')
    args.push('-o', path.join(outDir, '%(title).150B.%(ext)s'))
  } else {
    const h = Number(job.height)
    const fps = Number(job.fps)
    const filter = (h ? `[height<=${h}]` : '') + (h && fps ? `[fps<=${fps}]` : '')
    args.push('-f', `bv*${filter}+ba/b${filter}/b`)
    // Ak sa bude prekódovávať, originál uložíme bez straty do MKV (znesie ľubovoľný kodek).
    args.push('--merge-output-format', convert ? 'mkv' : job.container)
    if (!convert && job.container !== 'mkv') {
      // Uprednostni H.264 a AAC (kompatibilné s QuickTime), ak existuje v danom rozlíšení.
      args.push('-S', 'res,vcodec:h264,acodec:aac')
    }
    const qualitySuffix = (job.filenameStyle !== 'title_only') && h ? ` [${h}p${fps > 30 ? fps : ''}]` : ''
    let nameTemplate
    if (job.filenameStyle === 'uploader_title') nameTemplate = `%(uploader).60B - %(title).120B${qualitySuffix}`
    else if (job.filenameStyle === 'date_title') nameTemplate = `%(upload_date)s - %(title).120B${qualitySuffix}`
    else nameTemplate = `%(title).150B${qualitySuffix}`
    args.push('-o', path.join(outDir, `${nameTemplate}.%(ext)s`))
  }

  if (job.startTime || job.endTime) {
    const start = job.startTime || '0'
    const end = job.endTime || 'inf'
    args.push('--download-sections', `*${start}-${end}`)
    args.push('--force-keyframes-at-cuts')
  }

  if (job.cookies && job.cookies !== 'none') {
    args.push('--cookies-from-browser', job.cookies)
  }
  if (job.subs) {
    args.push('--write-subs', '--write-auto-subs', '--sub-langs', 'sk,cs,en', '--convert-subs', 'srt', '--ignore-errors')
  }
  if (job.thumb) {
    args.push('--write-thumbnail', '--convert-thumbnails', 'jpg')
  }
  args.push('--', job.url)
  return args
}

// ---------- fáza 2: prekódovanie cez ffmpeg ----------

function probeFile(file) {
  return new Promise((resolve) => {
    const bin = findBinary('ffprobe')
    if (!bin) return resolve({ height: 0, duration: 0 })
    const args = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=height:format=duration', '-of', 'json', file]
    execFile(bin, args, { timeout: 20000 }, (err, stdout) => {
      if (err) return resolve({ height: 0, duration: 0 })
      try {
        const j = JSON.parse(stdout)
        resolve({
          height: Number(j.streams && j.streams[0] && j.streams[0].height) || 0,
          duration: Number(j.format && j.format.duration) || 0
        })
      } catch {
        resolve({ height: 0, duration: 0 })
      }
    })
  })
}

// Bitrate v Mb/s podľa kodeku a výšky. Zdroj z YouTube v 4K má približne 23 Mb/s,
// vyššie hodnoty kvalitu nezlepšia, len zväčšia súbor.
const BITRATES = {
  hevc: [[2160, 35], [1440, 20], [1080, 12], [720, 7], [0, 4]],
  h264: [[2160, 50], [1440, 30], [1080, 18], [720, 10], [0, 6]]
}
const QUALITY_MULT = { low: 0.7, standard: 1, high: 1.5 }
const CRF = {
  hevc: { low: 26, standard: 22, high: 19 },
  h264: { low: 23, standard: 19, high: 16 }
}

function bitrateFor(codec, height, quality) {
  const base = BITRATES[codec].find(([h]) => height >= h)[1]
  return Math.round(base * (QUALITY_MULT[quality] || 1))
}

function buildConvertArgs(job, input, output, height) {
  const codec = job.convert === 'hevc' ? 'hevc' : 'h264'
  const quality = job.convertQuality in QUALITY_MULT ? job.convertQuality : 'standard'
  const hvcTag = codec === 'hevc' && job.container !== 'mkv' ? ['-tag:v', 'hvc1'] : []
  let video
  if (job.hw) {
    const br = bitrateFor(codec, height, quality)
    video = [
      '-c:v', codec === 'hevc' ? 'hevc_videotoolbox' : 'h264_videotoolbox',
      '-b:v', `${br}M`,
      ...(codec === 'h264' ? ['-pix_fmt', 'yuv420p'] : []),
      ...hvcTag
    ]
  } else if (codec === 'hevc') {
    video = ['-c:v', 'libx265', '-preset', 'fast', '-crf', String(CRF.hevc[quality]), '-pix_fmt', 'yuv420p', '-x265-params', 'log-level=error', ...hvcTag]
  } else {
    video = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(CRF.h264[quality]), '-pix_fmt', 'yuv420p']
  }
  return [
    '-hide_banner', '-nostdin', '-y',
    '-i', input,
    '-map', '0:v:0', '-map', '0:a:0?',
    ...video,
    '-c:a', 'aac', '-b:a', '256k',
    ...(job.container !== 'mkv' ? ['-movflags', '+faststart'] : []),
    '-progress', 'pipe:1', '-nostats',
    output
  ]
}

function fmtEta(sec) {
  if (!Number.isFinite(sec) || sec < 0) return ''
  const s = Math.round(sec)
  const m = Math.floor(s / 60)
  const h = Math.floor(m / 60)
  const pad = (n) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m % 60)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

// Vráti { promise, cancel, output }. promise sa vyrieši na { ok, output } | { cancelled } | { ok:false, error }.
function convertFile(job, input, onUpdate) {
  const ffmpeg = findBinary('ffmpeg')
  const parsed = path.parse(input)
  const tag = job.convert === 'hevc' ? 'HEVC' : 'H.264'
  const output = path.join(parsed.dir, `${parsed.name} [${tag}].${job.container}`)
  let child = null
  let cancelled = false

  const cleanup = () => {
    try {
      fs.rmSync(output, { force: true })
    } catch {}
  }

  const promise = (async () => {
    if (!ffmpeg) return { ok: false, error: 'ERR_NO_FFMPEG' }
    const info = await probeFile(input)
    if (cancelled) return { cancelled: true }
    const height = info.height || Number(job.height) || 1080
    const duration = info.duration || 0
    const args = buildConvertArgs(job, input, output, height)

    return new Promise((resolve) => {
      child = spawn(ffmpeg, args)
      let buf = ''
      let errTail = ''
      let outTimeSec = 0
      let speed = 0

      const handle = (line) => {
        const i = line.indexOf('=')
        if (i < 0) return
        const key = line.slice(0, i)
        const val = line.slice(i + 1).trim()
        if (key === 'out_time_us') {
          const us = Number(val)
          if (Number.isFinite(us)) outTimeSec = us / 1e6
        } else if (key === 'speed') {
          const sp = parseFloat(val)
          speed = Number.isFinite(sp) ? sp : 0
        } else if (key === 'progress') {
          const percent = duration > 0 ? Math.min(100, (outTimeSec / duration) * 100) : 0
          const eta = duration > 0 && speed > 0 ? fmtEta((duration - outTimeSec) / speed) : ''
          onUpdate({ status: 'converting', percent, speed: speed ? `${speed.toFixed(2)}x` : '', eta })
        }
      }

      child.stdout.on('data', (chunk) => {
        buf += chunk.toString()
        const lines = buf.split(/\r?\n/)
        buf = lines.pop()
        lines.forEach(handle)
      })
      child.stderr.on('data', (d) => {
        errTail = (errTail + d.toString()).slice(-2000)
      })
      child.on('error', (e) => {
        cleanup()
        resolve({ ok: false, error: e.message })
      })
      child.on('close', (code) => {
        if (cancelled) {
          cleanup()
          return resolve({ cancelled: true })
        }
        if (code === 0) return resolve({ ok: true, output })
        cleanup()
        const last = errTail.split('\n').map((l) => l.trim()).filter(Boolean).pop()
        resolve({ ok: false, error: last || `ffmpeg exit ${code}` })
      })
    })
  })()

  return {
    promise,
    output,
    cancel() {
      cancelled = true
      if (child) child.kill('SIGTERM')
    }
  }
}

// ---------- celý job ----------

function runJob(job, outDir, onUpdate) {
  const bin = findBinary('yt-dlp')
  if (!bin) {
    onUpdate({ status: 'error', error: 'ERR_NO_YTDLP' })
    return { cancel() {} }
  }
  const ffmpegPath = findBinary('ffmpeg')
  if (!ffmpegPath) {
    onUpdate({ status: 'error', error: 'ERR_NO_FFMPEG' })
    return { cancel() {} }
  }

  const convert = job.mode === 'video' && job.convert && job.convert !== 'none'
  const args = buildArgs(job, outDir, ffmpegPath)
  const child = spawn(bin, args)
  let cancelled = false
  let lastError = ''
  let finalFile = null
  let fallbackFile = null
  let buffer = ''
  let conv = null

  onUpdate({ status: 'downloading', percent: 0, speed: '', eta: '', error: null })

  const handleLine = (line) => {
    if (line.startsWith('PROG|')) {
      const [, pct, speed, eta] = line.split('|')
      const percent = parseFloat(String(pct).replace('%', '').trim())
      onUpdate({
        status: 'downloading',
        percent: Number.isFinite(percent) ? percent : 0,
        speed: String(speed).trim(),
        eta: String(eta).trim()
      })
      return
    }
    if (line.startsWith('DONE|')) {
      finalFile = line.slice(5).trim()
      return
    }
    if (/^\[(Merger|ExtractAudio|VideoConvertor|FixupM3u8|FixupM4a|Metadata|SubtitlesConvertor|ThumbnailsConvertor)\]/.test(line)) {
      onUpdate({ status: 'processing', speed: '', eta: '' })
    }
    const dest = line.match(/^\[(?:Merger|ExtractAudio)\] (?:Merging formats into|Destination:) "?(.+?)"?$/)
    if (dest) fallbackFile = dest[1]
    const dl = line.match(/^\[download\] Destination: (.+)$/)
    if (dl && !fallbackFile) fallbackFile = dl[1]
    const already = line.match(/^\[download\] (.+) has already been downloaded/)
    if (already) fallbackFile = already[1]
  }

  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString()
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop()
    lines.forEach(handleLine)
  })
  child.stderr.on('data', (d) => {
    const errLine = d.toString().split('\n').filter((l) => l.startsWith('ERROR')).pop()
    if (errLine) lastError = errLine.replace(/^ERROR:\s*/, '')
  })

  child.on('error', (e) => onUpdate({ status: 'error', error: e.message }))
  child.on('close', async (code) => {
    if (buffer) handleLine(buffer)
    if (cancelled) return onUpdate({ status: 'cancelled', speed: '', eta: '' })
    if (code !== 0) return onUpdate({ status: 'error', error: lastError || `yt-dlp exit ${code}` })

    const file = finalFile || fallbackFile
    if (!convert) return onUpdate({ status: 'done', percent: 100, speed: '', eta: '', file })

    if (!file || !fs.existsSync(file)) return onUpdate({ status: 'error', error: 'ERR_NO_OUTPUT' })
    onUpdate({ status: 'converting', percent: 0, speed: '', eta: '' })
    conv = convertFile(job, file, onUpdate)
    const res = await conv.promise
    if (cancelled || res.cancelled) return onUpdate({ status: 'cancelled', speed: '', eta: '' })
    if (!res.ok) return onUpdate({ status: 'error', error: res.error, file })
    if (job.keepOriginal === false) {
      try {
        fs.rmSync(file, { force: true })
      } catch {}
    }
    onUpdate({ status: 'done', percent: 100, speed: '', eta: '', file: res.output })
  })

  return {
    cancel() {
      cancelled = true
      child.kill('SIGTERM')
      if (conv) conv.cancel()
    }
  }
}

module.exports = { fetchInfo, runJob, convertFile, buildArgs, buildConvertArgs, isHttpUrl }
