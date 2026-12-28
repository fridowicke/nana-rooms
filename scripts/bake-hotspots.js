import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { REVISION } from 'three'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ROOM_FILES, getRoomAssetUrl } from '../src/modelPaths.js'

// Run the site's picker on the source scans. Playwright serves only local files,
// without starting a server, mounting the UI or loading any third-party content.
async function openPicker(browser, root, publicDir) {
  const page = await browser.newPage()
  const files = new Map([
    ['/three.js', 'node_modules/three/build/three.module.js'],
    ['/loaders/GLTFLoader.js', 'node_modules/three/examples/jsm/loaders/GLTFLoader.js'],
    ['/utils/BufferGeometryUtils.js', 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'],
    ['/scanPicker.js', 'src/scanPicker.js'],
  ].map(([url, file]) => [url, join(root, file)]))
  for (const mobile of [false, true]) {
    ROOM_FILES.forEach((_, i) => {
      const file = getRoomAssetUrl(i, mobile)
      files.set('/' + file, join(publicDir, file))
    })
  }
  await page.route('**/*', route => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname)
    if (path === '/') return route.fulfill({ contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/three.js"}}</script>' })
    return files.has(path) ? route.fulfill({ path: files.get(path) }) : route.abort()
  })
  await page.goto('http://localhost/')
  return page
}

async function bakeRoom({ urls, hotspots }) {
  const load = path => import(path)
  const THREE = await load('three')
  const { GLTFLoader } = await load('/loaders/GLTFLoader.js')
  const { ScanPicker, findScanMesh, ROOM_DOUBLE_SIDED } = await load('/scanPicker.js')
  const gl = new THREE.WebGLRenderer()
  const entries = []
  try {
    for (const url of urls) {
      const { scene } = await new GLTFLoader().loadAsync(url)
      // Match drei Stage's precise Center and the material override in RoomPage.
      const parent = new THREE.Group()
      parent.position.copy(new THREE.Box3().setFromObject(scene, true).getCenter(new THREE.Vector3())).negate()
      parent.add(scene)
      const mesh = findScanMesh(scene)
      if (!mesh) continue
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      material.side = ROOM_DOUBLE_SIDED ? THREE.DoubleSide : THREE.FrontSide
      const picker = new ScanPicker(gl, mesh)
      // Mobile and desktop usually differ only in texture. Reuse an exact match.
      if (!picker.readMemberships(hotspots, entries)) {
        const faces = hotspots.map(h => [...picker.facesForHotspot(h)])
        if (gl.getContext().isContextLost()) throw new Error('WebGL context lost while selecting triangles')
        entries.push({ key: picker.membershipKey(hotspots, faces), faces })
      }
      picker.dispose()
    }
    return entries
  } finally {
    gl.dispose()
    gl.forceContextLoss()
  }
}

// Pin verified selections across publishing machines. Only changed inputs need
// a renderer. This cache is optional and is never part of the editor's JSON.
export function bakeKey(source, versions, urls, hotspots) {
  return createHash('sha256').update(source).update(JSON.stringify([
    REVISION, urls.map(url => versions[url]), hotspots.map(h => [h.id, h.strokes]),
  ])).digest('hex')
}

async function readOptional(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

async function launch() {
  // GitHub's Ubuntu runners have Chrome. Also support Playwright Chromium locally.
  const options = { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }
  return chromium.launch(options).catch(() => chromium.launch({ ...options, channel: 'chrome' }))
}

export default function bakeHotspots() {
  let config
  return {
    name: 'bake-hotspots',
    apply: 'build',
    configResolved(value) { config = value },
    async writeBundle({ dir }) {
      const versions = JSON.parse(config.define.__MODEL_VERSIONS__)
      const source = await readFile(join(config.root, 'src/scanPicker.js'))
      const cacheFile = join(config.root, 'scripts/hotspot-memberships.json')
      const refresh = config.mode === 'bake-hotspots'
      const cache = refresh ? {} : await readOptional(cacheFile) ?? {}
      let browser, page
      try {
        for (const i of ROOM_FILES.keys()) {
          const file = join(dir, 'hotspots', `room-${i + 1}.json`)
          const room = await readOptional(file)
          const hotspots = room?.hotspots?.filter(h => Array.isArray(h?.strokes) && h.strokes.length)
          if (!hotspots?.length) continue
          const urls = [getRoomAssetUrl(i), getRoomAssetUrl(i, true)]
          const key = bakeKey(source, versions, urls, hotspots)
          if (!cache[key]) {
            try {
              browser ??= await launch()
              page ??= await openPicker(browser, config.root, config.publicDir)
              cache[key] = await page.evaluate(bakeRoom, { urls, hotspots })
            } catch (error) {
              if (refresh) throw error
              this.warn(`Using live replay for room ${i + 1}: ${error.message.split('\n')[0]}`)
              continue
            }
          }
          await writeFile(file, JSON.stringify({ ...room, memberships: cache[key] }))
        }
        if (refresh) await writeFile(cacheFile, JSON.stringify(cache) + '\n')
      } finally {
        await browser?.close()
      }
    },
  }
}
