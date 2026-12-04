#!/usr/bin/env node
// Generuje build/icon.ico z build/icon.png bez externych balikov.
// Pouziva sips (macOS) na resize a sklada ICO (PNG-compressed) podla Windows ICO formatu.
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const os = require('os')

const SRC = process.argv[2] || path.join(__dirname, '../build/icon.png')
const OUT = process.argv[3] || path.join(__dirname, '../build/icon.ico')

const SIZES = [16, 32, 48, 64, 128, 256]
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ico-'))

try {
  const pngs = []
  for (const size of SIZES) {
    const out = path.join(tmpDir, `${size}.png`)
    execFileSync('sips', ['-Z', String(size), '-s', 'format', 'png', SRC, '--out', out])
    pngs.push(fs.readFileSync(out))
  }

  const count = pngs.length
  const headerSize = 6 + count * 16

  const offsets = []
  let offset = headerSize
  for (const p of pngs) {
    offsets.push(offset)
    offset += p.length
  }

  const buf = Buffer.alloc(offset)
  let pos = 0

  buf.writeUInt16LE(0, pos); pos += 2
  buf.writeUInt16LE(1, pos); pos += 2
  buf.writeUInt16LE(count, pos); pos += 2

  for (let i = 0; i < count; i++) {
    const size = SIZES[i]
    const imgSize = pngs[i].length
    buf.writeUInt8(size === 256 ? 0 : size, pos); pos++
    buf.writeUInt8(size === 256 ? 0 : size, pos); pos++
    buf.writeUInt8(0, pos); pos++
    buf.writeUInt8(0, pos); pos++
    buf.writeUInt16LE(1, pos); pos += 2
    buf.writeUInt16LE(32, pos); pos += 2
    buf.writeUInt32LE(imgSize, pos); pos += 4
    buf.writeUInt32LE(offsets[i], pos); pos += 4
  }

  for (const p of pngs) {
    p.copy(buf, pos)
    pos += p.length
  }

  fs.writeFileSync(OUT, buf)
  console.log(`OK: ${OUT} (${(buf.length / 1024).toFixed(0)} KB, ${count} veľkostí: ${SIZES.join(', ')}px)`)
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true })
}
