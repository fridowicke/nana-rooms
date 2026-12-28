import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import stripPhotoMetadata from './scripts/strip-photo-metadata.js'
import encodeModels from './scripts/encode-models.js'
import bakeHotspots from './scripts/bake-hotspots.js'
import { getHomeAssetUrl } from './src/modelPaths.js'
import { TOUCH_QUERY, TOUCH_MOBILE_VIEWPORT_WIDTH } from './src/mobileLayout.js'

// Give the greeting its full bandwidth. If the app is already mounted, the
// viewer owns the request and a late preload would risk a second download.
// Anonymous CORS matches the model loader's same-origin credentials mode.
function preloadHouse() {
  let versions
  return {
    name: 'preload-house',
    apply: 'build',
    configResolved(config) { versions = JSON.parse(config.define.__MODEL_VERSIONS__) },
    transformIndexHtml() {
      const desktop = getHomeAssetUrl(false, versions)
      const mobile = getHomeAssetUrl(true, versions)
      return [{ tag: 'script', injectTo: 'head', children: `
        document.getElementById('narrator-model').addEventListener('load', () => {
          if (!/^#?(home|house)?$/.test(location.hash) || typeof WebAssembly !== 'object') return
          if (document.getElementById('root')?.childElementCount) return
          const link = document.createElement('link')
          link.rel = 'preload'
          link.as = 'fetch'
          link.crossOrigin = 'anonymous'
          link.fetchPriority = 'low'
          link.href = matchMedia('${TOUCH_QUERY}').matches && innerWidth < ${TOUCH_MOBILE_VIEWPORT_WIDTH}
            ? '${mobile}' : '${desktop}'
          document.head.appendChild(link)
        }, { once: true })` }]
    },
  }
}

export default defineConfig({
  plugins: [react(), stripPhotoMetadata(), encodeModels(), preloadHouse(), bakeHotspots()],
  base: './',
})
