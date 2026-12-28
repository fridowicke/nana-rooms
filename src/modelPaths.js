export const ROOM_FILES = [
  'YUNA WEB.glb', 'SUZUNE WEB.glb', 'AIKO WEB.glb', 'MOENE WEB.glb', 'PARDIS WEB.glb',
  'KAORI WEB.glb', 'REI WEB.glb', 'YURIA WEB.glb', 'MOMOCO WEB.glb', 'KUMO&MUKI WEB.glb', 'MIMI WEB.glb',
]

// Vite supplies a content hash for each output. Dev, older browsers and scans with
// unsupported layouts use the unmodified public files.
const built = typeof __MODEL_VERSIONS__ === 'undefined' ? {} : __MODEL_VERSIONS__
const hasWasm = typeof WebAssembly === 'object'
export const encodedPath = path => path.replace(/\.glb$/, '.meshopt.glb')

function modelUrl(path, versions = built, supportsWasm = hasWasm) {
  const encoded = encodedPath(path)
  const file = supportsWasm && versions[encoded] ? encoded : path
  return versions[file] ? `${file}?v=${versions[file]}` : file
}

export function getHomeAssetUrl(isMobile = false, versions, supportsWasm) {
  return modelUrl(isMobile ? 'assets/home-mobile.glb' : 'assets/home.glb', versions, supportsWasm)
}

export function getRoomAssetUrl(index, isMobile = false, versions, supportsWasm) {
  const file = ROOM_FILES[index]
  return file ? modelUrl(isMobile ? `rooms/mobile/${file}` : `rooms/${file}`, versions, supportsWasm) : null
}
