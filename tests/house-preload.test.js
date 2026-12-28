import test from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import config from '../vite.config.js'
import { getHomeAssetUrl } from '../src/modelPaths.js'

const versions = { 'assets/home-mobile.meshopt.glb': 'phone', 'assets/home.meshopt.glb': 'desktop' }
const plugin = config.plugins.find(p => p.name === 'preload-house')
plugin.configResolved({ define: { __MODEL_VERSIONS__: JSON.stringify(versions) } })
const [{ children }] = plugin.transformIndexHtml()

function preload(hash, width, touch, mounted = false) {
  let loaded
  const links = []
  runInNewContext(children, {
    location: { hash }, innerWidth: width,
    matchMedia: () => ({ matches: touch }),
    document: {
      getElementById: id => id === 'narrator-model'
        ? { addEventListener(event, fn) { assert.equal(event, 'load'); loaded = fn } }
        : { childElementCount: Number(mounted) },
      createElement: () => ({}), head: { appendChild: el => links.push(el) },
    },
  })
  assert.equal(links.length, 0)
  loaded()
  return links
}

test('the early house fetch matches the viewer URL, priority and credentials', () => {
  assert.deepEqual(preload('', 390, true, true), [])
  for (const hash of ['', '#home', '#house']) {
    for (const [width, touch, mobile] of [[390, true, true], [899, true, true], [900, true, false], [600, false, false]]) {
      assert.deepEqual(preload(hash, width, touch), [{
        rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', fetchPriority: 'low',
        href: getHomeAssetUrl(mobile, versions),
      }])
    }
  }
})

test('direct room, About and folder entries never preload the house', () => {
  for (const hash of ['#room-4', '#room-11', '#about', '#folder-press', '#folder-open-collective-archive']) {
    assert.deepEqual(preload(hash, 390, true), [])
    assert.deepEqual(preload(hash, 1280, false), [])
  }
})
