import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import { ROOM_FILES, getHomeAssetUrl, getRoomAssetUrl, encodedPath } from '../src/modelPaths.js'

const EXT = 'EXT_meshopt_compression'
const hash = data => createHash('sha256').update(data).digest('hex').slice(0, 16)
const pad = length => (4 - length % 4) % 4
const slice = (bin, { byteOffset = 0, byteLength }) => bin.subarray(byteOffset, byteOffset + byteLength)

function readGlb(data) {
  const end = 20 + data.readUInt32LE(12)
  if (data.toString('ascii', 0, 4) !== 'glTF' || data.readUInt32LE(4) !== 2 ||
      data.readUInt32LE(8) !== data.length || data.toString('ascii', 16, 20) !== 'JSON' ||
      data.toString('ascii', end + 4, end + 8) !== 'BIN\0' ||
      end + 8 + data.readUInt32LE(end) !== data.length) return null
  return { json: JSON.parse(data.toString('utf8', 20, end)), bin: data.subarray(end + 8) }
}

function writeGlb(json, bin) {
  const text = Buffer.from(JSON.stringify(json))
  const size = text.length + pad(text.length)
  const header = Buffer.alloc(20)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(28 + size + bin.length, 8)
  header.writeUInt32LE(size, 12)
  header.write('JSON', 16)
  const chunk = Buffer.alloc(8)
  chunk.writeUInt32LE(bin.length)
  chunk.write('BIN', 4)
  return Buffer.concat([header, text, Buffer.alloc(size - text.length, 0x20), chunk, bin])
}

// Compress only tightly packed attribute / index views. INDICES preserves the
// exact sequence, including which vertex comes first in each triangle.
function geometryViews(json) {
  const result = new Map()
  function add(index, mode) {
    const accessor = json.accessors[index]
    const view = json.bufferViews[accessor.bufferView]
    if (!view || accessor.byteOffset || accessor.sparse || view.byteStride || view.extensions) return
    const { count, type, componentType } = accessor
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type]
    const byteStride = width * ({ 5123: 2, 5125: 4, 5126: 4 }[componentType])
    if (count * byteStride !== view.byteLength) return
    if (mode === 'INDICES' ? ![2, 4].includes(byteStride) : byteStride % 4) return
    result.set(accessor.bufferView, { mode, count, byteStride })
  }
  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives) {
      if (primitive.indices != null) add(primitive.indices, 'INDICES')
      for (const index of Object.values(primitive.attributes)) add(index, 'ATTRIBUTES')
    }
  }
  return result
}

// Read the actual emitted file back. Verify every view, including every
// embedded texture, before the build can publish it.
function verifyViews(original, packed) {
  const { json, bin } = readGlb(packed)
  for (const [index, view] of json.bufferViews.entries()) {
    const ext = view.extensions?.[EXT]
    let bytes
    if (ext) {
      bytes = Buffer.alloc(view.byteLength)
      MeshoptDecoder.decodeGltfBuffer(bytes, ext.count, ext.byteStride, slice(bin, ext), ext.mode)
    } else bytes = slice(bin, view)
    if (!bytes.equals(slice(original.bin, original.json.bufferViews[index]))) {
      throw new Error(`Lossless GLB round trip failed for buffer view ${index}`)
    }
  }
}

export async function encodeModel(data) {
  const original = readGlb(data)
  if (!original) return null
  const json = structuredClone(original.json)
  if (json.buffers?.length !== 1 || json.buffers[0].uri || json.extensionsUsed?.length) return null
  const views = geometryViews(json)
  if (!views.size) return null
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])

  const chunks = []
  let offset = 0
  for (const [index, view] of json.bufferViews.entries()) {
    let bytes = slice(original.bin, view)
    const layout = views.get(index)
    if (layout) {
      bytes = MeshoptEncoder.encodeGltfBuffer(bytes, layout.count, layout.byteStride, layout.mode)
      view.buffer = 1
      view.extensions = { [EXT]: { ...layout, buffer: 0, byteOffset: offset, byteLength: bytes.length } }
    } else view.byteOffset = offset
    chunks.push(bytes, Buffer.alloc(pad(bytes.length)))
    offset += bytes.length + pad(bytes.length)
  }
  // The virtual fallback buffer describes decoded offsets and lengths only.
  json.buffers = [{ byteLength: offset }, { ...json.buffers[0], extensions: { [EXT]: { fallback: true } } }]
  json.extensionsUsed = json.extensionsRequired = [EXT]
  const packed = writeGlb(json, Buffer.concat(chunks))
  verifyViews(original, packed)
  return packed
}

export default function encodeModels() {
  const assets = []
  return {
    name: 'encode-models',
    apply: 'build',
    async config(config) {
      const versions = {}
      for (const mobile of [false, true]) {
        const files = [getHomeAssetUrl(mobile), ...ROOM_FILES.map((_, i) => getRoomAssetUrl(i, mobile))]
        for (const path of files) {
          const source = await readFile(join(config.root ?? process.cwd(), config.publicDir ?? 'public', path))
          versions[path] = hash(source)
          const packed = await encodeModel(source)
          if (!packed) continue
          const fileName = encodedPath(path)
          versions[fileName] = hash(packed)
          assets.push({ type: 'asset', fileName, source: packed })
        }
      }
      return { define: { __MODEL_VERSIONS__: JSON.stringify(versions) } }
    },
    buildStart() {
      for (const asset of assets) this.emitFile(asset)
    },
  }
}
