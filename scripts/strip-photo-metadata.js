// Vite plugin: the girls' bedroom photos go out without their metadata (GPS position of the room, dates, phone
// model). Pixels are untouched; of the EXIF data only the orientation is kept, so nothing turns sideways.
const FOLDER = 'target/open collective archive'

function orientationOf(tiff) { // the body of an EXIF segment after "Exif\0\0"
  const le = tiff.toString('latin1', 0, 2) === 'II'
  const u16 = (o) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o))
  const ifd = le ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4)
  for (let i = 0, n = u16(ifd); i < n; i++) if (u16(ifd + 2 + i * 12) === 0x0112) return u16(ifd + 2 + i * 12 + 8)
  return 1
}
const orientationSegment = (value) => Buffer.from([
  0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, // APP1, length, "Exif\0\0"
  0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, // big-endian TIFF, one entry
  1, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0,
])

export function stripJpeg(buf) {
  const out = [buf.subarray(0, 2)]
  const body = []
  let orientation = 1
  let p = 2
  while (p < buf.length - 1) {
    if (buf[p] !== 0xff) throw new Error('unexpected JPEG structure')
    const marker = buf[p + 1]
    if (marker === 0xff) { p++; continue } // fill byte
    if (marker === 0xd9) { body.push(buf.subarray(p, p + 2)); break } // whatever follows the picture is dropped too
    const len = buf.readUInt16BE(p + 2)
    const seg = buf.subarray(p, p + 2 + len)
    const name = seg.toString('latin1', 4, 16)
    p += 2 + len
    if (marker === 0xe1 && name.startsWith('Exif\0')) {
      try { orientation = orientationOf(seg.subarray(10)) } catch { /* damaged EXIF */ }
    }
    const isApp = marker >= 0xe0 && marker <= 0xef
    const keep = marker === 0xe0 || marker === 0xee || (marker === 0xe2 && name.startsWith('ICC_PROFILE'))
    if ((!isApp && marker !== 0xfe) || keep) body.push(seg)
    if (marker === 0xda) { // compressed data up to the next real marker
      const start = p
      while (p < buf.length - 1 && !(buf[p] === 0xff && buf[p + 1] !== 0 && !(buf[p + 1] >= 0xd0 && buf[p + 1] <= 0xd7))) p++
      body.push(buf.subarray(start, p))
    }
  }
  if (orientation > 1 && orientation <= 8) out.push(orientationSegment(orientation))
  return Buffer.concat([...out, ...body])
}

export function stripPng(buf) {
  const out = [buf.subarray(0, 8)]
  for (let p = 8; p < buf.length;) {
    const end = p + 12 + buf.readUInt32BE(p)
    const type = buf.toString('latin1', p + 4, p + 8)
    if (!['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type)) out.push(buf.subarray(p, end))
    p = end
    if (type === 'IEND') break
  }
  return Buffer.concat(out)
}

export default function stripPhotoMetadata() {
  return {
    name: 'strip-photo-metadata',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.originalFileNames?.some((f) => f.includes(FOLDER))) continue
        const buf = Buffer.from(file.source)
        // by content: some photos are saved under the wrong extension
        if (buf[0] === 0xff && buf[1] === 0xd8) file.source = stripJpeg(buf)
        else if (buf[0] === 0x89 && buf[1] === 0x50) file.source = stripPng(buf)
        else this.error(`cannot strip metadata from ${file.originalFileNames.join(', ')}`)
      }
    },
  }
}
