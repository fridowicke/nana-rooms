import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'
import encodeModels from '../scripts/encode-models.js'
import { getHomeAssetUrl, getRoomAssetUrl, ROOM_FILES } from '../src/modelPaths.js'

async function load(data) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  // Skip browser image decoding. The image bytes are checked with every other view.
  loader.register(() => ({ name: 'test', loadTexture: async () => new Texture() }))
  const { parser } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  const { buffers, bufferViews, extensionsUsed, extensionsRequired, ...metadata } = parser.json
  const bytes = await parser.getDependencies('bufferView')
  return { metadata, bufferViews, bytes }
}

test('every desktop and mobile GLB round trips through the production loader with exact bytes and order', async () => {
  const plugin = encodeModels()
  const { define } = await plugin.config({})
  const versions = JSON.parse(define.__MODEL_VERSIONS__)
  const files = new Map()
  plugin.buildStart.call({ emitFile: asset => files.set(asset.fileName, asset.source) })
  for (const mobile of [false, true]) {
    const urls = [
      wasm => getHomeAssetUrl(mobile, versions, wasm),
      ...ROOM_FILES.map((_, i) => wasm => getRoomAssetUrl(i, mobile, versions, wasm)),
    ]
    for (const url of urls) {
      const path = url(false).split('?')[0]
      const encoded = path.replace(/\.glb$/, '.meshopt.glb')
      const original = await readFile('public/' + path)
      const packed = files.get(encoded)
      assert.ok(packed && packed.length < original.length, path)
      const hash = data => createHash('sha256').update(data).digest('hex').slice(0, 16)
      assert.equal(url(false), path + '?v=' + hash(original))
      assert.equal(url(true), encoded + '?v=' + hash(packed))

      const before = await load(original)
      const after = await load(packed)
      assert.deepEqual(after.metadata, before.metadata, path)
      assert.equal(after.bytes.length, before.bytes.length, path)
      for (const [i, view] of after.bufferViews.entries()) {
        const ext = view.extensions?.EXT_meshopt_compression
        const image = after.metadata.images.some(image => image.bufferView === i)
        const index = after.metadata.meshes.some(mesh => mesh.primitives.some(primitive =>
          after.metadata.accessors[primitive.indices]?.bufferView === i))
        assert.equal(ext?.mode, image ? undefined : index ? 'INDICES' : 'ATTRIBUTES', path)
        assert.ok(Buffer.from(before.bytes[i]).equals(Buffer.from(after.bytes[i])), path + ' view ' + i)
      }
    }
  }
})

test('a replacement scan with no encoded copy still gets a versioned original', () => {
  const versions = { 'assets/home.glb': 'replaced' }
  assert.equal(getHomeAssetUrl(false, versions, true), 'assets/home.glb?v=replaced')
})
