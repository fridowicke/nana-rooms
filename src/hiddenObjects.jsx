// Hidden-object game layered over the 3D room scans, plus the in-browser editor used to mark
// the objects. Every scan is a single ~200k-triangle mesh, so an "object" cannot be addressed
// by mesh name; a hotspot is a set of triangle ids collected by drawing lassos over the scan.
// The pick goes through a GPU id buffer rendered from the lasso's camera, so only surfaces that
// were actually visible inside the lasso are selected (nothing behind walls or furniture).
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ScanPicker, cameraStateFrom, triangleVertexIndex } from './scanPicker.js'
import { createHoverPicker } from './hoverPicking.js'
import { reactionImages, reactionAudio, hasReactionWindow } from './roomReactions.js'
import { createRoomAudio } from './roomAudio.js'
import { fetchPublishedRoom, peekPublishedRoom } from './publishedRooms.js'

const ROOM_DATA_VERSION = 2
const draftKey = (roomNumber) => `shelest-hotspots-v2-r${roomNumber}`
const foundKey = (roomNumber) => `shelest-found-r${roomNumber}`
const EDITOR_FLAG_KEY = 'shelest-editor'
const CLICK_SLOP_PX = 6

const HOVER_TYPES = [
  { value: '', label: 'ничего' },
  { value: 'text', label: 'подпись' },
  { value: 'image', label: 'картинка' },
  { value: 'gif', label: 'гифка' },
  { value: 'audio', label: 'звук' },
  { value: 'gallery', label: 'картинки + гифки' },
]

const REACTION_TYPES = [
  { value: '', label: 'нет' },
  { value: 'text', label: 'текст' },
  { value: 'image', label: 'картинка' },
  { value: 'video', label: 'видео' },
  { value: 'audio', label: 'музыка' },
  { value: 'link', label: 'ссылка' },
]

// ─── storage ─────────────────────────────────────────────────────────────────

function emptyRoom() {
  return { version: ROOM_DATA_VERSION, timerSeconds: null, hotspots: [] }
}

function normalizeRoom(raw) {
  if (!raw || typeof raw !== 'object') return null
  const hotspots = Array.isArray(raw.hotspots) ? raw.hotspots : []
  return {
    version: ROOM_DATA_VERSION,
    timerSeconds: Number.isFinite(raw.timerSeconds) && raw.timerSeconds > 0 ? Math.round(raw.timerSeconds) : null,
    hotspots: hotspots
      .filter((h) => h && Array.isArray(h.strokes) && h.strokes.length > 0)
      .map((h) => ({
        id: String(h.id),
        name: String(h.name ?? ''),
        strokes: h.strokes,
        reaction: h.reaction && h.reaction.type ? h.reaction : null,
        hover: h.hover && h.hover.type ? h.hover : null,
        // unlisted: clickable with its reaction, but not in the "find these objects" list or the count
        ...(h.unlisted ? { unlisted: true } : {}),
      })),
  }
}

async function loadPublishedRoom(roomNumber) {
  return normalizeRoom(await fetchPublishedRoom(roomNumber, { refresh: true }))
}

// A local draft (from editing) only counts while editing with ?edit=1; otherwise this browser shows the published
// room like every visitor does, so an old draft can never hide newer published reactions.
function loadDraftRoom(roomNumber) {
  if (!isEditorEnabled()) return null
  try {
    const raw = localStorage.getItem(draftKey(roomNumber))
    return raw ? normalizeRoom(JSON.parse(raw)) : null
  } catch {
    return null
  }
}
function saveDraftRoom(roomNumber, room) {
  try { localStorage.setItem(draftKey(roomNumber), JSON.stringify(room)) } catch { /* private mode */ }
}
function clearDraftRoom(roomNumber) {
  try { localStorage.removeItem(draftKey(roomNumber)) } catch { /* private mode */ }
}
function loadFound() {
  return []
}
function saveFound() {
  /* progress is per visit: reloading the page starts the game over */
}

// The editor stays invisible for visitors: it only appears after a room was opened once with
// ?edit=1, which sets a flag in that browser.
function isEditorEnabled() {
  if (typeof window === 'undefined') return false
  try {
    const params = new URLSearchParams(window.location.search)
    if (params.get('edit') === '1') return true
    try { localStorage.removeItem(EDITOR_FLAG_KEY) } catch { /* ignore */ }
    return false
  } catch {
    return false
  }
}

// ─── GPU face picking ────────────────────────────────────────────────────────

function findScanMesh(root) {
  let best = null
  let bestCount = 0
  root.traverse((object) => {
    if (!object.isMesh || !object.geometry || object.userData.isHotspotHighlight) return
    const count = object.geometry.index ? object.geometry.index.count : object.geometry.attributes.position?.count ?? 0
    if (count > bestCount) {
      bestCount = count
      best = object
    }
  })
  return bestCount >= 3000 ? best : null
}

// A translucent copy of the selected triangles, rendered as a child of the scan mesh so it
// follows the scan's transform. Position data is shared with the scan; only the index is new.
function createFaceHighlight(mesh, faces, color, opacity) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', mesh.geometry.attributes.position)
  const index = new Uint32Array(faces.length * 3)
  for (let i = 0; i < faces.length; i++) {
    index[i * 3] = triangleVertexIndex(mesh.geometry, faces[i], 0)
    index[i * 3 + 1] = triangleVertexIndex(mesh.geometry, faces[i], 1)
    index[i * 3 + 2] = triangleVertexIndex(mesh.geometry, faces[i], 2)
  }
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const highlight = new THREE.Mesh(geometry, material)
  highlight.userData.isHotspotHighlight = true
  highlight.raycast = () => {}
  highlight.frustumCulled = false
  highlight.renderOrder = 10
  mesh.add(highlight)
  return highlight
}

// Sparkles mark room objects on hover and hints, and carry custom click stickers.
const SPARKLE_GIFS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => new URL(`../target/cursor/sparkle_${k}.gif`, import.meta.url).href)
function createSparkles(engine, faces, options = {}) {
  if (!faces?.length) return null
  const sources = options.sources?.length ? options.sources : SPARKLE_GIFS
  const large = Boolean(options.large)
  const hint = Boolean(options.hint)
  const mesh = engine.mesh
  const canvas = engine.canvas
  const geometry = mesh.geometry
  const position = geometry.attributes.position
  const host = canvas.parentElement
  if (!host) return null
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:30'
  host.appendChild(layer)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const pickPoint = () => {
    const f = faces[Math.floor(Math.random() * faces.length)]
    a.fromBufferAttribute(position, triangleVertexIndex(geometry, f, 0))
    b.fromBufferAttribute(position, triangleVertexIndex(geometry, f, 1))
    c.fromBufferAttribute(position, triangleVertexIndex(geometry, f, 2))
    let u = Math.random(), v = Math.random()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const w = new THREE.Vector3(
      a.x + (b.x - a.x) * u + (c.x - a.x) * v,
      a.y + (b.y - a.y) * u + (c.y - a.y) * v,
      a.z + (b.z - a.z) * u + (c.z - a.z) * v,
    )
    return mesh.localToWorld(w)
  }
  const live = []
  let raf = 0
  let last = 0
  const spawn = () => {
    const world = pickPoint()
    const img = document.createElement('img')
    img.src = sources[Math.floor(Math.random() * sources.length)]
    img.alt = ''
    const size = large ? 96 + Math.random() * 48 : hint ? 56 + Math.random() * 28 : 40 + Math.random() * 36
    img.style.cssText = `position:absolute;width:${size}px;height:${size}px;transform:translate(-50%,-50%);opacity:0;object-fit:contain;filter:drop-shadow(0 0 3px rgba(255,255,255,0.95)) drop-shadow(0 1px 2px rgba(0,0,0,0.6));will-change:transform`
    layer.appendChild(img)
    live.push({ img, world, born: performance.now(), life: large ? 2000 : 1100 + Math.random() * 500, dx: large ? (Math.random() - 0.5) * 120 : 0, dy: large ? (Math.random() - 0.5) * 120 : 0 })
  }
  const tick = (now) => {
    raf = requestAnimationFrame(tick)
    if (now - last > (large ? 140 : 22) && live.length < (large ? 12 : 90)) { last = now; spawn() }
    const rect = canvas.getBoundingClientRect()
    const cam = engine.camera
    const v = new THREE.Vector3()
    for (let i = live.length - 1; i >= 0; i--) {
      const sp = live[i]
      const age = now - sp.born
      if (age > sp.life) { sp.img.remove(); live.splice(i, 1); continue }
      v.copy(sp.world).project(cam)
      const x = (v.x + 1) / 2 * rect.width + sp.dx
      const y = (1 - v.y) / 2 * rect.height + sp.dy
      const behind = v.z > 1
      sp.img.style.left = `${x}px`
      sp.img.style.top = `${y}px`
      sp.img.style.opacity = behind ? '0' : String(age < 60 ? age / 60 : age > sp.life - 200 ? (sp.life - age) / 200 : 1)
    }
  }
  for (let i = 0; i < (hint ? 10 : 14); i++) spawn()
  raf = requestAnimationFrame(tick)
  return { object: layer, dispose: () => { cancelAnimationFrame(raf); layer.remove() } }
}

function removeHighlight(highlight) {
  if (!highlight) return
  if (typeof highlight.dispose === 'function' && highlight.object) { highlight.dispose(); return }
  highlight.parent?.remove(highlight)
  highlight.geometry.dispose()
  highlight.material.dispose()
}

// ─── scene bridge (lives inside <Canvas>) ────────────────────────────────────

// Finds the scan mesh once it is loaded and hands renderer, camera and mesh to the game logic,
// which does everything else imperatively (picking, highlights, pointer handling).
export function HiddenObjectScene({ engineRef, onEngineReady, roomNumber, activeRoomRef }) {
  const { gl, camera, scene, invalidate } = useThree()
  const ownedEngine = useRef(null)

  useFrame(() => {
    if (activeRoomRef.current !== roomNumber) return
    const engine = engineRef.current
    if (engine?.roomNumber === roomNumber && engine.mesh?.parent) return
    const mesh = findScanMesh(scene)
    if (!mesh) return
    engineRef.current?.picker?.dispose()
    ownedEngine.current = { gl, camera, mesh, picker: null, canvas: gl.domElement, roomNumber, invalidate }
    engineRef.current = ownedEngine.current
    onEngineReady?.()
  })

  useLayoutEffect(() => () => {
    const engine = ownedEngine.current
    if (engine) {
      engine.picker?.dispose()
      if (engineRef.current === engine) engineRef.current = null
    }
  }, [engineRef])

  return null
}

function ensurePicker(engine) {
  if (!engine) return null
  if (!engine.picker) engine.picker = new ScanPicker(engine.gl, engine.mesh)
  return engine.picker
}

// ─── reactions ───────────────────────────────────────────────────────────────

// A picture laid over the clicked object inside the 3D scene (reaction.overlay, e.g. the pink clock over the
// real clock): a flat sprite that always faces the camera, centred on the object's triangles and a little bigger
// than them, so it stays on the object when the room is turned or zoomed. It fades out after overlaySeconds.
const overlayTextures = new Map()
function overlayTexture(src) {
  if (!overlayTextures.has(src)) {
    const waiting = []
    const texture = new THREE.TextureLoader().load(src, () => waiting.splice(0).forEach((f) => f()))
    texture.colorSpace = THREE.SRGBColorSpace
    texture.userData.whenLoaded = (f) => waiting.push(f)
    overlayTextures.set(src, texture)
  }
  return overlayTextures.get(src)
}
function createOverlay(engine, faces, src, seconds = 3) {
  if (!engine?.mesh || !faces?.length || !src) return null
  const { mesh } = engine
  const g = mesh.geometry, pos = g.attributes.position
  // centre and size from the middle 90% of the points, so a few stray triangles picked with the object
  // (wall around it, an edge behind it) cannot move or blow up the picture
  const xs = [], ys = [], zs = [], v = new THREE.Vector3()
  const step = Math.max(1, Math.floor(faces.length / 2000))
  for (let i = 0; i < faces.length; i += step) {
    for (let c = 0; c < 3; c++) {
      mesh.localToWorld(v.fromBufferAttribute(pos, triangleVertexIndex(g, faces[i], c)))
      xs.push(v.x); ys.push(v.y); zs.push(v.z)
    }
  }
  const range = (list) => {
    list.sort((a, b) => a - b)
    const at = (q) => list[Math.min(list.length - 1, Math.floor(q * list.length))]
    return [at(0.05), at(0.95)]
  }
  const [x0, x1] = range(xs), [y0, y1] = range(ys), [z0, z1] = range(zs)
  const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1))
  const size = box.getSize(new THREE.Vector3())
  const extent = [size.x, size.y, size.z].sort((a, b) => b - a)
  const texture = overlayTexture(src)
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  const sprite = new THREE.Sprite(material)
  sprite.renderOrder = 999
  sprite.position.copy(box.getCenter(new THREE.Vector3()))
  const fit = () => { // cover the object: the picture's narrow side is 1.15 × the object's largest face side
    const image = texture.image
    const aspect = image?.width && image?.height ? image.width / image.height : 1
    const side = extent[0] * 1.15
    if (aspect < 1) sprite.scale.set(side, side / aspect, 1); else sprite.scale.set(side * aspect, side, 1)
  }
  fit()
  if (!texture.image?.width) texture.userData.whenLoaded?.(() => { fit(); engine.invalidate?.() })
  let root = mesh
  while (root.parent) root = root.parent
  root.add(sprite)
  engine.invalidate?.()
  let raf = 0
  const remove = () => {
    cancelAnimationFrame(raf)
    window.clearTimeout(timer)
    sprite.parent?.remove(sprite)
    material.dispose()
    engine.invalidate?.()
  }
  const timer = window.setTimeout(() => {
    const t0 = performance.now()
    const fade = (now) => {
      const k = Math.min(1, (now - t0) / 300)
      material.opacity = 1 - k
      engine.invalidate?.()
      if (k < 1) raf = requestAnimationFrame(fade); else remove()
    }
    raf = requestAnimationFrame(fade)
  }, seconds * 1000)
  return { object: sprite, dispose: remove }
}

function toEmbedUrl(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') return `https://www.youtube.com/embed/${u.pathname.slice(1)}?autoplay=1`
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname.startsWith('/embed/')) return url
      if (u.pathname.startsWith('/shorts/')) return `https://www.youtube.com/embed/${u.pathname.split('/')[2]}?autoplay=1`
      const v = u.searchParams.get('v')
      if (v) return `https://www.youtube.com/embed/${v}?autoplay=1`
    }
    if (host === 'vimeo.com') return `https://player.vimeo.com/video/${u.pathname.split('/').filter(Boolean).pop()}?autoplay=1`
    if (host === 'player.vimeo.com') return url
  } catch { /* not a url */ }
  return null
}

function ReactionPopup({ reaction, onClose, isMobileLayout }) {
  const [pos, setPos] = useState(null)
  const dragRef = useRef(null)
  useEffect(() => { setPos(null) }, [reaction])
  useEffect(() => {
    if (!reaction) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reaction, onClose])
  if (!reaction) return null

  const body = (() => {
    if (reaction.type === 'text') {
      // Sticky-note text: padding keeps the words clear of the pin (top) and the curled corner (bottom left).
      return <div style={{ whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: 1.5, fontWeight: 300, color: '#2a2412', textAlign: 'center', minHeight: isMobileLayout ? '200px' : '230px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: isMobileLayout ? '54px 30px 50px 34px' : '62px 38px 56px 42px' }}><div>{reaction.value}</div></div>
    }
    if (reaction.type === 'image') {
      return <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: '12px', padding: '16px' }}>
        {reactionImages(reaction).map((src, index) => <img key={src} src={src} alt={index === 0 ? reaction.title || '' : ''} style={{ display: 'block', maxWidth: '100%', maxHeight: index === 0 ? '55vh' : '120px', objectFit: 'contain' }} />)}
      </div>
    }
    if (reaction.type === 'video') {
      const embed = toEmbedUrl(reaction.value)
      if (embed) {
        return (
          <div style={{ position: 'relative', width: '100%', paddingTop: '56.25%', background: '#000' }}>
            <iframe src={embed} title={reaction.title || 'video'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
          </div>
        )
      }
      return <video src={reaction.value} controls autoPlay playsInline style={{ display: 'block', width: '100%', maxHeight: '70vh', background: '#000' }} />
    }
    if (reaction.type === 'link') {
      return <div style={{ padding: '20px', fontSize: '14px', lineHeight: 1.5, fontWeight: 300 }}>
        <a href={reaction.value} target="_blank" rel="noopener noreferrer" style={{ color: '#111' }}>{reaction.label || reaction.title || 'open link'} ↗</a>
        <div style={{ marginTop: '8px', color: '#666', fontSize: '12px', overflowWrap: 'anywhere' }}>{reaction.value}</div>
      </div>
    }
    return null
  })()
  if (!body) return null

  const a = reaction.anchor
  const objW = a?.w ? Math.round(Math.max(220, Math.min(640, a.w * 1.15))) : null
  const winW = reaction.type === 'text' ? (isMobileLayout ? 'min(300px, calc(100vw - 48px))' : 'min(340px, calc(100vw - 80px))') : isMobileLayout ? 'calc(100vw - 48px)' : reaction.type === 'link' ? 'min(420px, calc(100vw - 80px))' : (objW ? `min(${objW}px, calc(100vw - 40px))` : 'min(560px, calc(100vw - 80px))')
  const startDrag = (e) => {
    if (isMobileLayout) return
    if (e.button != null && e.button !== 0) return
    const el = e.currentTarget.parentElement
    const rect = el.getBoundingClientRect()
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: rect.left, oy: rect.top }
    const move = (ev) => {
      const d = dragRef.current
      if (!d) return
      setPos({ x: d.ox + ev.clientX - d.sx, y: d.oy + ev.clientY - d.sy })
    }
    const up = () => { dragRef.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const vwp = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vhp = typeof window !== 'undefined' ? window.innerHeight : 800
  const winStyle = pos
    ? { position: 'fixed', left: pos.x, top: pos.y, transform: 'none' }
    : a && !isMobileLayout
      ? { position: 'fixed', left: Math.max(30, Math.min(vwp - 30, a.x)), top: Math.max(40, Math.min(vhp - 40, a.y)), transform: 'translate(-50%, -50%)' }
      : { position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }

  if (reaction.type === 'image') {
    // Image reactions are the PNG alone, centred over the room; any click or tap closes it.
    return (
      <div
        onPointerDown={(e) => { e.stopPropagation(); onClose() }}
        style={{ position: 'fixed', inset: 0, zIndex: 9500, background: 'transparent', cursor: 'pointer' }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={reaction.title || 'Object reaction'}
          style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: winW, maxHeight: isMobileLayout ? 'calc(100dvh - 96px - env(safe-area-inset-top) - env(safe-area-inset-bottom))' : 'calc(100dvh - 60px)', overflow: 'hidden' }}
        >
          {body}
        </div>
      </div>
    )
  }

  return (
    <div
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 9500, background: 'transparent' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={reaction.title || 'Object reaction'}
        onPointerDown={(e) => e.stopPropagation()}
        style={{ ...winStyle, width: winW, background: reaction.type === 'text' ? `url(${import.meta.env.BASE_URL}sticky-note.png) center / 100% 100% no-repeat` : 'transparent', color: '#111', borderRadius: reaction.type === 'text' ? 0 : '6px', boxShadow: reaction.type === 'text' ? 'none' : '0 30px 80px rgba(0,0,0,0.45)', filter: reaction.type === 'text' ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.18))' : undefined, overflow: 'visible', fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif' }}
      >
        <button
          type="button"
          onPointerDown={(e) => { e.stopPropagation(); e.preventDefault() }}
          onClick={(e) => { e.stopPropagation(); onClose() }}
          aria-label="close"
          title="закрыть"
          style={{ position: 'absolute', top: '-14px', right: '-14px', width: isMobileLayout ? '44px' : '30px', height: isMobileLayout ? '44px' : '30px', borderRadius: '50%', border: '1px solid rgba(0,0,0,0.25)', background: '#fff', cursor: 'pointer', padding: 0, fontSize: '18px', lineHeight: isMobileLayout ? '42px' : '28px', color: '#111', zIndex: 2, boxShadow: '0 2px 8px rgba(0,0,0,0.25)' }}
        >
          ×
        </button>
        <div
          onPointerDown={isMobileLayout ? undefined : startDrag}
          style={{ maxHeight: isMobileLayout ? 'calc(100dvh - 96px - env(safe-area-inset-top) - env(safe-area-inset-bottom))' : 'calc(100dvh - 60px)', overflowY: isMobileLayout ? 'auto' : 'hidden', overflowX: 'hidden', borderRadius: '6px', cursor: isMobileLayout ? 'default' : 'grab' }}
        >
          {body}
        </div>

      </div>
    </div>
  )
}

// ─── game panel (2000s hidden-object style) ──────────────────────────────────

function HiddenObjectPanel({ hotspots, found, onHint, hintUsed, timeLeft, timeUp, allFound, isMobileLayout }) {
  const [expanded, setExpanded] = useState(false)
  const remaining = hotspots.filter((s) => !found.includes(s.id))
  const foundList = hotspots.filter((s) => found.includes(s.id))
  const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'

  // Yellow sticky note (public/sticky-note.png, 619×700); padding keeps text clear of the pin and the curled corner.
  // Collapsed: a small note with just the counter, pinned top-left. Tapping opens the big note in the same corner.
  const noteWidth = expanded ? (isMobileLayout ? 200 : 216) : (isMobileLayout ? 76 : 84)
  const panelStyle = {
    position: 'absolute',
    // top-left, clear of the home icon (top right) and the back button (bottom left)
    top: isMobileLayout ? 'calc(44px + env(safe-area-inset-top))' : '48px',
    left: isMobileLayout ? '12px' : '20px',
    width: `${noteWidth}px`,
    minHeight: `${Math.round(noteWidth * 700 / 619)}px`,
    maxHeight: expanded ? (isMobileLayout ? '60dvh' : 'calc(100% - 140px)') : undefined,
    background: `url(${import.meta.env.BASE_URL}sticky-note.png) center / 100% 100% no-repeat`,
    zIndex: 50,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: expanded ? (isMobileLayout ? '42px 20px 38px' : '48px 24px 44px') : '14px 8px 10px',
    gap: isMobileLayout ? '4px' : '2px',
    overflowY: expanded ? 'auto' : 'hidden',
    overflowX: 'hidden',
    boxSizing: 'border-box',
    fontFamily: FONT,
    color: '#2b2416',
    cursor: expanded ? 'default' : 'pointer',
  }
  // While collapsed the full list stays in the DOM (the narrator in public/narrator/narrator.js reads it), just invisible.
  const hiddenStyle = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', clipPath: 'inset(50%)', whiteSpace: 'nowrap', pointerEvents: 'none' }
  const titleStyle = { fontSize: '13px', fontWeight: 400, marginBottom: '2px', whiteSpace: 'nowrap' }
  const counterStyle = { fontSize: '11px', fontWeight: 300, color: '#5a4a2a', marginBottom: '6px', whiteSpace: 'nowrap' }
  const itemStyle = (isFound) => ({
    padding: '2px 0', fontSize: isMobileLayout ? '12px' : '13px', fontWeight: 300,
    color: isFound ? '#8a7a55' : '#2b2416', textDecoration: isFound ? 'line-through' : 'none',
    whiteSpace: 'normal', overflowWrap: 'anywhere', flexShrink: 0,
  })
  const buttonStyle = (disabled) => ({
    background: 'transparent', border: '1px solid ' + (disabled ? '#b5a57a' : '#2b2416'), color: disabled ? '#8a7a55' : '#2b2416',
    minHeight: isMobileLayout ? '36px' : undefined, padding: '3px 12px', borderRadius: '999px', cursor: disabled ? 'default' : 'pointer',
    fontFamily: FONT, fontSize: '11px', fontWeight: 300, textAlign: 'center', whiteSpace: 'nowrap', flexShrink: 0, marginTop: '8px', alignSelf: 'center',
  })
  const timerLabel = timeLeft != null ? `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}` : null

  if (allFound || timeUp) return null

  return (
    <div style={panelStyle} onClick={() => setExpanded(value => !value)}>
      {expanded ? (
        <button type="button" aria-label="collapse objects list" onClick={(e) => { e.stopPropagation(); setExpanded(false) }} style={{ position: 'absolute', top: isMobileLayout ? 20 : 24, right: isMobileLayout ? 14 : 18, background: 'transparent', border: 0, padding: 4, minWidth: 28, minHeight: 28, fontFamily: FONT, fontSize: '14px', fontWeight: 300, color: '#5a4a2a', cursor: 'pointer' }}>×</button>
      ) : (
        <button type="button" aria-expanded={false} aria-label={`objects ${found.length} of ${hotspots.length}, open list`} style={{ background: 'transparent', border: 0, padding: 0, fontFamily: FONT, fontSize: '13px', fontWeight: 400, color: '#2b2416', cursor: 'pointer', whiteSpace: 'nowrap' }}>
          <span style={hiddenStyle}>objects · </span><span>{found.length}/{hotspots.length}</span>
          {timerLabel && <span style={{ display: 'block', fontSize: '10px', fontWeight: 300, color: timeLeft < 30 ? '#e5524e' : '#5a4a2a' }}>{timerLabel}</span>}
        </button>
      )}
      <div aria-hidden={!expanded} style={expanded ? { display: 'contents' } : hiddenStyle}>
        <div style={titleStyle}>find these objects:</div>
        <div style={counterStyle}>
          {found.length} / {hotspots.length}
          {timerLabel && <span style={{ color: timeLeft < 30 ? '#e5524e' : '#5a4a2a', marginLeft: '8px' }}>⏱ {timerLabel}</span>}
        </div>
        {remaining.map((s) => <div key={s.id} style={itemStyle(false)}>{s.name}</div>)}
        {foundList.length > 0 && (
          <div style={{ borderTop: '1px solid rgba(60,45,10,0.2)', paddingTop: '6px', marginTop: '4px', alignSelf: 'stretch' }}>
            {foundList.map((s) => <div key={s.id} style={itemStyle(true)}>{s.name}</div>)}
          </div>
        )}
        <button type="button" tabIndex={expanded ? 0 : -1} onClick={(e) => { e.stopPropagation(); onHint() }} disabled={hintUsed} style={buttonStyle(hintUsed)}>
          {hintUsed ? 'hint used' : 'hint'}
        </button>
      </div>
    </div>
  )
}


// ─── editor ──────────────────────────────────────────────────────────────────

const EDITOR_BUTTON = {
  border: 'none', borderRadius: '6px', padding: '6px 8px', fontFamily: 'monospace', fontSize: '11px', cursor: 'pointer', color: '#fff',
}

function HotspotEditorPanel({
  roomNumber, room, draft, draftFaceCount, tool, setTool, onNameChange, onReactionChange, onHoverReactionChange, onSaveDraft, onClearDraft, onUndoStroke,
  onEditHotspot, onDeleteHotspot, onHoverHotspot, onTimerChange, onCopyJson, onDownloadJson, onResetToPublished, onResetProgress,
  hasDraftOverride, faceCounts, isMobileLayout,
}) {
  const [copied, setCopied] = useState(false)
  const panelStyle = {
    position: 'absolute', top: isMobileLayout ? 'auto' : '40px', bottom: isMobileLayout ? '64px' : 'auto', right: '10px',
    zIndex: 9000, background: 'rgba(15,8,30,0.96)', color: '#fff', padding: '12px', borderRadius: '10px',
    width: isMobileLayout ? 'calc(100% - 20px)' : '270px', fontFamily: 'monospace', fontSize: '12px',
    boxShadow: '0 4px 24px rgba(0,0,0,0.6)', maxHeight: isMobileLayout ? '45vh' : 'calc(100vh - 90px)', overflowY: 'auto', boxSizing: 'border-box',
  }
  const inputStyle = {
    width: '100%', background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff',
    padding: '5px 8px', borderRadius: '4px', fontSize: '12px', fontFamily: 'monospace', boxSizing: 'border-box',
  }
  const toolButton = (id, label) => (
    <button
      type="button"
      onClick={() => setTool(id)}
      style={{ ...EDITOR_BUTTON, flex: 1, background: tool === id ? '#ff69b4' : 'rgba(255,255,255,0.12)' }}
    >
      {label}
    </button>
  )
  const canSave = draftFaceCount > 0 && draft.name.trim().length > 0

  return (
    <div style={panelStyle}>
      <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '8px', color: '#ff69b4' }}>✏️ edit mode — room {roomNumber}</div>
      <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
        {toolButton('lasso', '➕ лассо')}
        {toolButton('erase', '➖ убрать')}
        {toolButton('camera', '🎥 камера')}
      </div>
      <div style={{ opacity: 0.7, fontSize: '11px', marginBottom: '8px', lineHeight: 1.4 }}>
        {tool === 'camera'
          ? 'двигай камеру как обычно, потом вернись к лассо'
          : tool === 'erase'
            ? 'обведи лишнее — оно уберётся из выделения. зажми ПРОБЕЛ чтобы крутить камеру'
            : 'обведи объект мышкой — розовым подсветится что выбрано. зажми ПРОБЕЛ (или кнопка 🎥) чтобы двигать камеру, отпусти — снова лассо'}
      </div>

      <div style={{ background: 'rgba(255,105,180,0.12)', border: '1px solid rgba(255,105,180,0.3)', borderRadius: '6px', padding: '8px', marginBottom: '8px' }}>
        <div style={{ fontSize: '10px', opacity: 0.7, marginBottom: '6px' }}>
          {draft.id ? 'редактирую: ' : 'новый объект · '}
          выделено {draftFaceCount} треугольников · лассо: {draft.strokes.length}
        </div>
        <input value={draft.name} onChange={(e) => onNameChange(e.target.value)} placeholder="название, напр. зеркало" style={{ ...inputStyle, marginBottom: '6px' }} />
        <div style={{ fontSize: '10px', opacity: 0.7, margin: '2px 0 3px' }}>при клике</div>
        <div style={{ display: 'flex', gap: '4px', marginBottom: '6px' }}>
          <select value={draft.reaction?.type ?? ''} onChange={(e) => onReactionChange({ type: e.target.value })} style={{ ...inputStyle, width: '40%' }}>
            {REACTION_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          {draft.reaction?.type && (
            <input
              value={draft.reaction.value ?? ''}
              onChange={(e) => onReactionChange({ value: e.target.value })}
              placeholder={draft.reaction.type === 'text' ? 'текст' : 'reactions/имя-файла.mp3 или url'}
              style={{ ...inputStyle, width: '60%' }}
            />
          )}
        </div>
        <div style={{ fontSize: '10px', opacity: 0.7, margin: '2px 0 3px' }}>при наведении (подсветка всегда, плюс:)</div>
        <div style={{ display: 'flex', gap: '4px', marginBottom: '6px' }}>
          <select value={draft.hover?.type ?? ''} onChange={(e) => onHoverReactionChange({ type: e.target.value })} style={{ ...inputStyle, width: '40%' }}>
            {HOVER_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          {draft.hover?.type && (
            <input
              value={draft.hover.value ?? ''}
              onChange={(e) => onHoverReactionChange({ value: e.target.value })}
              placeholder={draft.hover.type === 'text' ? 'подпись' : 'reactions/имя-файла.gif'}
              style={{ ...inputStyle, width: '60%' }}
            />
          )}
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button type="button" onClick={onSaveDraft} disabled={!canSave} style={{ ...EDITOR_BUTTON, flex: 2, background: canSave ? '#ff69b4' : '#555', cursor: canSave ? 'pointer' : 'default' }}>
            {draft.id ? 'обновить' : 'добавить объект'}
          </button>
          <button type="button" onClick={onUndoStroke} disabled={draft.strokes.length === 0} style={{ ...EDITOR_BUTTON, background: 'rgba(255,255,255,0.12)' }} title="отменить последнее лассо">↶</button>
          <button type="button" onClick={onClearDraft} style={{ ...EDITOR_BUTTON, background: 'rgba(255,255,255,0.12)', color: '#f88' }} title="сбросить">✕</button>
        </div>
      </div>

      {room.hotspots.length > 0 && (
        <div style={{ marginBottom: '8px' }}>
          <div style={{ opacity: 0.7, marginBottom: '4px' }}>объекты ({room.hotspots.length})</div>
          {room.hotspots.map((s) => (
            <div
              key={s.id}
              onMouseEnter={() => onHoverHotspot(s.id)}
              onMouseLeave={() => onHoverHotspot(null)}
              style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '3px', background: draft.id === s.id ? 'rgba(255,105,180,0.2)' : 'rgba(255,255,255,0.06)', padding: '4px 6px', borderRadius: '4px' }}
            >
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {s.name}
                <span style={{ opacity: 0.45, fontSize: '10px' }}> · {faceCounts.get(s.id) ?? '…'}{s.reaction?.type ? ` · ${s.reaction.type}` : ''}</span>
              </span>
              <button type="button" onClick={() => onEditHotspot(s)} style={{ background: 'none', border: 'none', color: '#88f', cursor: 'pointer', padding: '0 2px', fontSize: '11px' }}>edit</button>
              <button type="button" onClick={() => onDeleteHotspot(s.id)} style={{ background: 'none', border: 'none', color: '#f88', cursor: 'pointer', padding: '0 2px', fontSize: '11px' }}>✕</button>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
        <span style={{ opacity: 0.7 }}>⏱ таймер</span>
        <input
          type="number" min="0" step="10" value={room.timerSeconds ?? 0}
          onChange={(e) => onTimerChange(Number(e.target.value))}
          style={{ ...inputStyle, width: '70px' }}
        />
        <span style={{ opacity: 0.5, fontSize: '10px' }}>сек (0 = выкл)</span>
      </div>

      <div style={{ borderTop: '1px solid rgba(255,255,255,0.15)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ opacity: 0.6, fontSize: '10px', lineHeight: 1.4 }}>
          всё сохраняется в этом браузере. чтобы объекты увидели все — скачай файл и отправь его боту (или скопируй текст и вставь боту)
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button type="button" onClick={onDownloadJson} style={{ ...EDITOR_BUTTON, flex: 1, background: 'rgba(255,255,255,0.12)' }}>⬇ скачать room-{roomNumber}.json</button>
          <button
            type="button"
            onClick={() => { onCopyJson(); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
            style={{ ...EDITOR_BUTTON, background: 'rgba(255,255,255,0.12)' }}
          >
            {copied ? '✓' : '📋'}
          </button>
        </div>
        {hasDraftOverride && (
          <button type="button" onClick={onResetToPublished} style={{ ...EDITOR_BUTTON, background: 'rgba(255,255,255,0.08)', color: '#f88' }}>
            ↺ вернуть опубликованную версию (удалить локальные правки)
          </button>
        )}
        <button type="button" onClick={onResetProgress} style={{ ...EDITOR_BUTTON, background: 'rgba(255,255,255,0.08)', color: '#ccc' }}>
          🧹 сбросить "найдено" в этом браузере
        </button>
      </div>
    </div>
  )
}

function LassoOverlay({ tool, onStroke, isMobileLayout, passThrough }) {
  // The stroke in progress lives in a ref: pointer moves arrive faster than React re-renders,
  // and the state copy only feeds the SVG preview.
  const pointsRef = useRef(null)
  const [points, setPoints] = useState(null)
  const ref = useRef(null)

  const toNormalized = (e) => {
    const rect = ref.current.getBoundingClientRect()
    return [
      Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    ]
  }

  const handleDown = (e) => {
    if (e.button != null && e.button !== 0) return
    try { ref.current.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
    pointsRef.current = [toNormalized(e)]
    setPoints(pointsRef.current)
  }
  const handleMove = (e) => {
    const current = pointsRef.current
    if (!current) return
    const point = toNormalized(e)
    const last = current[current.length - 1]
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < 0.003) return
    pointsRef.current = [...current, point]
    setPoints(pointsRef.current)
  }
  const handleUp = () => {
    const current = pointsRef.current
    pointsRef.current = null
    setPoints(null)
    if (current && current.length >= 3) onStroke(current, tool === 'erase' ? 'sub' : 'add')
  }
  const handleCancel = () => {
    pointsRef.current = null
    setPoints(null)
  }

  const color = tool === 'erase' ? '#f87171' : '#ff69b4'
  return (
    <div
      ref={ref}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      style={{ position: 'absolute', inset: 0, zIndex: 40, cursor: passThrough ? 'grab' : 'crosshair', touchAction: 'none', pointerEvents: passThrough ? 'none' : 'auto' }}
    >
      <svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {points && points.length > 1 && (
          <polygon
            points={points.map(([u, v]) => `${u * 1000},${v * 1000}`).join(' ')}
            fill={tool === 'erase' ? 'rgba(248,113,113,0.18)' : 'rgba(255,105,180,0.18)'}
            stroke={color}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeDasharray="6 4"
          />
        )}
      </svg>
      <div style={{ position: 'absolute', top: '36px', left: '50%', transform: 'translateX(-50%)', background: 'rgba(15,8,30,0.85)', color, padding: '4px 10px', borderRadius: '8px', fontFamily: 'monospace', fontSize: isMobileLayout ? '10px' : '11px', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
        {tool === 'erase' ? '➖ обведи, что убрать' : '➕ обведи объект'}
      </div>
    </div>
  )
}

// ─── game wrapper ────────────────────────────────────────────────────────────

function newDraft() {
  return { id: null, name: '', strokes: [], reaction: null, hover: null }
}

export function HiddenObjectGame({ roomNumber, children, isMobileLayout }) {
  const engineRef = useRef(null)
  const activeRoomRef = useRef(roomNumber)
  const [engineVersion, setEngineVersion] = useState(0)
  const [room, setRoom] = useState(() => loadDraftRoom(roomNumber) ?? normalizeRoom(peekPublishedRoom(roomNumber)) ?? emptyRoom())
  const [hasDraftOverride, setHasDraftOverride] = useState(false)
  const [found, setFound] = useState(() => loadFound(roomNumber))
  const [hintId, setHintId] = useState(null)
  const [hintUsed, setHintUsed] = useState(false)
  const [timeLeft, setTimeLeft] = useState(null)
  const [timeUp, setTimeUp] = useState(false)
  const [popup, setPopup] = useState(null)
  const roomAudio = useMemo(() => createRoomAudio(), [])
  const reactionAudioRef = useRef(null)
  const reactionEffectsRef = useRef(null)
  const overlayRef = useRef(null)
  const closeReaction = useCallback(() => {
    reactionAudioRef.current?.pause()
    reactionAudioRef.current = null
    removeHighlight(reactionEffectsRef.current)
    reactionEffectsRef.current = null
    removeHighlight(overlayRef.current)
    overlayRef.current = null
    setPopup(null)
  }, [])
  useEffect(() => {
    closeReaction()
    return closeReaction
  }, [roomNumber, closeReaction])
  const [editorEnabled] = useState(isEditorEnabled)
  useEffect(() => { try { localStorage.removeItem(EDITOR_FLAG_KEY) } catch { /* ignore */ } }, [])
  const [editMode, setEditMode] = useState(false)
  const [tool, setTool] = useState('lasso')
  const [draft, setDraft] = useState(newDraft)
  const [draftFaces, setDraftFaces] = useState(() => new Uint32Array(0))
  const [hoverId, setHoverId] = useState(null)
  const [faceCounts, setFaceCounts] = useState(() => new Map())
  const runtimeRef = useRef({ faceToHotspot: null, hotspotFaces: new Map(), hotspotIds: [] })
  const highlightsRef = useRef({ draft: null, hover: null, visitorHover: null, hint: null })
  const hotspotsSignature = JSON.stringify(room.hotspots)
  useEffect(() => {
    roomAudio.preload(room.hotspots)
    room.hotspots.forEach((h) => { if (h.reaction?.overlay) overlayTexture(h.reaction.overlay) })
    return () => roomAudio.dispose()
  }, [roomAudio, roomNumber, hotspotsSignature]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load hotspots: the published file is the default, a local draft (from editing) overrides it.
  useLayoutEffect(() => {
    let cancelled = false
    // The renderer persists between rooms; reset only the game/editor state before paint.
    activeRoomRef.current = roomNumber
    if (engineRef.current?.roomNumber !== roomNumber) {
      engineRef.current?.picker?.dispose()
      engineRef.current = null
    }
    setFound(loadFound(roomNumber))
    setEditMode(false)
    setTool('lasso')
    setHoverId(null)
    setHoverInfo(null)
    setFaceCounts(new Map())
    runtimeRef.current = { faceToHotspot: null, hotspotFaces: new Map(), hotspotIds: [] }
    setHintId(null)
    setHintUsed(false)
    setTimeUp(false)
    setDraft(newDraft())
    setDraftFaces(new Uint32Array(0))
    const draftRoom = loadDraftRoom(roomNumber)
    if (draftRoom) {
      setRoom(draftRoom)
      setHasDraftOverride(true)
    } else {
      setRoom(normalizeRoom(peekPublishedRoom(roomNumber)) ?? emptyRoom())
      setHasDraftOverride(false)
      loadPublishedRoom(roomNumber).then((published) => {
        if (cancelled || !published) return
        setRoom((current) => (loadDraftRoom(roomNumber) || JSON.stringify(current) === JSON.stringify(published) ? current : published))
      })
    }
    return () => { cancelled = true }
  }, [roomNumber])

  const persistRoom = useCallback((next) => {
    setRoom(next)
    saveDraftRoom(roomNumber, next)
    setHasDraftOverride(true)
  }, [roomNumber])

  useEffect(() => {
    if (!editorEnabled) return undefined
    const handler = (e) => {
      if (e.key !== 'e' && e.key !== 'E') return
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
      setEditMode((previous) => !previous)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [editorEnabled])

  // Replay every hotspot's lassos against the loaded scan and build the triangle → hotspot map.
  useEffect(() => {
    const engine = engineRef.current
    if (!engine?.mesh || engine.roomNumber !== roomNumber) return
    const picker = ensurePicker(engine)
    const faceToHotspot = new Int32Array(picker.triangles).fill(-1)
    const hotspotFaces = new Map()
    const counts = new Map()
    room.hotspots.forEach((hotspot, index) => {
      const faces = picker.facesForHotspot(hotspot)
      hotspotFaces.set(hotspot.id, faces)
      counts.set(hotspot.id, faces.length)
      for (const face of faces) faceToHotspot[face] = index
    })
    runtimeRef.current = { faceToHotspot, hotspotFaces, hotspotIds: room.hotspots.map((h) => h.id) }
    setFaceCounts(counts)
  }, [hotspotsSignature, engineVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  // Draft selection highlight (pink) while editing.
  useEffect(() => {
    const engine = engineRef.current
    removeHighlight(highlightsRef.current.draft)
    highlightsRef.current.draft = null
    if (!engine?.mesh || !editMode || draftFaces.length === 0) return
    highlightsRef.current.draft = createFaceHighlight(engine.mesh, draftFaces, 0xff69b4, 0.55)
    return () => { removeHighlight(highlightsRef.current.draft); highlightsRef.current.draft = null }
  }, [draftFaces, editMode, engineVersion])

  // Hover highlight (blue) for the hotspot list in the editor.
  useEffect(() => {
    const engine = engineRef.current
    removeHighlight(highlightsRef.current.hover)
    highlightsRef.current.hover = null
    if (!engine?.mesh || !hoverId) return
    const faces = runtimeRef.current.hotspotFaces.get(hoverId)
    if (!faces || faces.length === 0) return
    highlightsRef.current.hover = createFaceHighlight(engine.mesh, faces, 0x60a5fa, 0.5)
    return () => { removeHighlight(highlightsRef.current.hover); highlightsRef.current.hover = null }
  }, [hoverId, hotspotsSignature, engineVersion])

  // Hint: a conspicuous burst of sparkles over the object for four seconds.
  useEffect(() => {
    const engine = engineRef.current
    removeHighlight(highlightsRef.current.hint)
    highlightsRef.current.hint = null
    if (!engine?.mesh || !hintId) return undefined
    const faces = runtimeRef.current.hotspotFaces.get(hintId)
    if (!faces || faces.length === 0) return undefined
    const sparkles = createSparkles(engine, faces, { hint: true })
    highlightsRef.current.hint = sparkles
    const timer = window.setTimeout(() => {
      removeHighlight(sparkles)
      highlightsRef.current.hint = null
      setHintId(null)
    }, 4000)
    return () => {
      window.clearTimeout(timer)
      removeHighlight(sparkles)
      highlightsRef.current.hint = null
    }
  }, [hintId, engineVersion, roomNumber, hotspotsSignature])

  const handleFound = useCallback((hotspot) => {
    closeReaction()
    reactionAudioRef.current = roomAudio.play(reactionAudio(hotspot.reaction))
    setFound((previous) => {
      if (previous.includes(hotspot.id)) return previous
      const next = [...previous, hotspot.id]
      saveFound(roomNumber, next)
      return next
    })
    setHintId(null)
    const reaction = hotspot.reaction
    // Numuki does not allow embedded pages. Launch during the click gesture so
    // browsers permit the game tab, while shopping links stay in a room window.
    if (reaction?.type === 'link' && reaction.openInNewTab && reaction.value) {
      window.open(reaction.value, '_blank', 'noopener,noreferrer')
    }
    if (reaction?.overlay) {
      // the picture goes after overlaySeconds; the sound plays on to its end (closeReaction above restarts it)
      const faces = runtimeRef.current.hotspotFaces.get(hotspot.id)
      overlayRef.current = createOverlay(engineRef.current, faces, reaction.overlay, reaction.overlaySeconds ?? 3)
    }
    if (reaction?.surfaceGifs?.length) {
      const engine = engineRef.current
      const faces = runtimeRef.current.hotspotFaces.get(hotspot.id)
      if (engine && faces) reactionEffectsRef.current = createSparkles(engine, faces, { sources: reaction.surfaceGifs, large: true })
    }
    if (hasReactionWindow(reaction)) {
      // Anchor the window to the clicked object: screen-space bounding box of its selected triangles.
      let anchor = null
      try {
        const engine = engineRef.current
        const faces = runtimeRef.current.hotspotFaces.get(hotspot.id)
        if (engine?.mesh && faces?.length) {
          const g = engine.mesh.geometry, pos = g.attributes.position
          const step = Math.max(1, Math.floor(faces.length / 600))
          const rect = engine.canvas.getBoundingClientRect()
          const v = new THREE.Vector3()
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
          for (let i = 0; i < faces.length; i += step) {
            for (let c = 0; c < 3; c++) {
              v.fromBufferAttribute(pos, triangleVertexIndex(g, faces[i], c))
              engine.mesh.localToWorld(v).project(engine.camera)
              if (v.z > 1) continue
              const sx = rect.left + (v.x + 1) / 2 * rect.width, sy = rect.top + (1 - v.y) / 2 * rect.height
              if (sx < minX) minX = sx; if (sx > maxX) maxX = sx; if (sy < minY) minY = sy; if (sy > maxY) maxY = sy
            }
          }
          if (Number.isFinite(minX)) anchor = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY }
        }
      } catch { /* ignore */ }
      setPopup({ ...reaction, anchor })
    }
  }, [roomNumber, roomAudio, closeReaction])

  // Visitor hover: glow the hotspot under the pointer, run its hover reaction (no name label).
  const [hoverInfo, setHoverInfo] = useState(null)
  const hoverAudioRef = useRef(null)
  useEffect(() => {
    const engine = engineRef.current
    if (!engine?.canvas || editMode || isMobileLayout || !room.hotspots.length) { setHoverInfo(null); return undefined }
    const canvas = engine.canvas
    let last = null
    const apply = (hotspot, clientX, clientY) => {
      const id = hotspot?.id ?? null
      if (id !== last) {
        last = id
        removeHighlight(highlightsRef.current.visitorHover)
        highlightsRef.current.visitorHover = null
        if (hoverAudioRef.current) { hoverAudioRef.current.pause(); hoverAudioRef.current = null }
        if (hotspot) {
          const faces = runtimeRef.current.hotspotFaces.get(hotspot.id)
          if (faces) highlightsRef.current.visitorHover = createSparkles(engine, faces, { sources: hotspot.hover?.sparkles })
          if (hotspot.hover?.type === 'audio' && hotspot.hover.value) {
            hoverAudioRef.current = roomAudio.play(hotspot.hover.value, { loop: true, volume: 0.7 })
          }
        }
        canvas.style.cursor = hotspot ? 'var(--app-hover-cursor, pointer)' : ''
      }
      setHoverInfo(hotspot ? { hotspot, x: clientX, y: clientY } : null)
    }
    const hoverPicker = createHoverPicker({
      pick: ([cx, cy]) => {
        if (engineRef.current !== engine) return -1
        const rect = canvas.getBoundingClientRect()
        const picker = ensurePicker(engine)
        return picker.pickPointAsync(engine.camera, (cx - rect.left) / rect.width, (cy - rect.top) / rect.height)
      },
      apply: (face, [cx, cy]) => {
        const { faceToHotspot, hotspotIds } = runtimeRef.current
        let hotspot = null
        if (face >= 0 && faceToHotspot && face < faceToHotspot.length) {
          const index = faceToHotspot[face]
          if (index >= 0) hotspot = room.hotspots.find((h) => h.id === hotspotIds[index]) ?? null
        }
        apply(hotspot, cx, cy)
      },
    })
    const onMove = (e) => { if (e.pointerType === 'touch' || e.buttons) { hoverPicker.leave(); return } hoverPicker.move([e.clientX, e.clientY]) }
    const onLeave = () => hoverPicker.leave()
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerleave', onLeave)
    return () => {
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      hoverPicker.dispose()
      apply(null, 0, 0)
    }
  }, [editMode, room, hotspotsSignature, engineVersion, roomAudio, isMobileLayout])

  // Game clicks: a press without drag picks the triangle under the pointer through the id buffer.
  useEffect(() => {
    const engine = engineRef.current
    if (!engine?.canvas) return undefined
    const canvas = engine.canvas
    let pressed = null
    const onDown = (e) => { pressed = [e.clientX, e.clientY] }
    const onUp = (e) => {
      if (engineRef.current !== engine) { pressed = null; return }
      if (!pressed) return
      const [x, y] = pressed
      pressed = null
      if (Math.hypot(e.clientX - x, e.clientY - y) > CLICK_SLOP_PX) return
      if (editMode || timeUp) return
      const rect = canvas.getBoundingClientRect()
      const picker = ensurePicker(engine)
      const face = picker.pickPoint(engine.camera, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
      if (face < 0) return
      const { faceToHotspot, hotspotIds } = runtimeRef.current
      if (!faceToHotspot || face >= faceToHotspot.length) return
      const index = faceToHotspot[face]
      if (index < 0) return
      const hotspot = room.hotspots.find((h) => h.id === hotspotIds[index])
      if (hotspot) handleFound(hotspot)
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp)
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
    }
  }, [editMode, timeUp, room.hotspots, handleFound, engineVersion])

  const gameMode = room.hotspots.length > 0 && !editMode
  const listed = room.hotspots.filter((s) => !s.unlisted)
  const allFound = listed.length > 0 && listed.every((s) => found.includes(s.id))

  // Optional per-room countdown; runs only while the game is on screen and unfinished.
  useEffect(() => {
    if (!gameMode || !room.timerSeconds || allFound) { setTimeLeft(null); return undefined }
    setTimeLeft(room.timerSeconds)
    setTimeUp(false)
    const started = Date.now()
    const interval = setInterval(() => {
      const left = room.timerSeconds - Math.floor((Date.now() - started) / 1000)
      if (left <= 0) { setTimeLeft(0); setTimeUp(true); clearInterval(interval) } else setTimeLeft(left)
    }, 500)
    return () => clearInterval(interval)
  }, [gameMode, room.timerSeconds, allFound, roomNumber])

  const handleHint = () => {
    if (hintUsed) return
    const unfound = listed.filter((s) => !found.includes(s.id))
    if (unfound.length === 0) return
    setHintId(unfound[Math.floor(Math.random() * unfound.length)].id)
    setHintUsed(true)
  }

  // ── editor actions ──
  const applyStroke = useCallback((polygon, op) => {
    const engine = engineRef.current
    if (!engine?.mesh) return
    const picker = ensurePicker(engine)
    const cam = cameraStateFrom(engine.camera)
    const poly = polygon.map(([u, v]) => [+u.toFixed(4), +v.toFixed(4)])
    const picked = picker.pickPolygon(cam, poly)
    const faces = new Set(draftFaces)
    if (op === 'sub') for (const face of picked) faces.delete(face)
    else for (const face of picked) faces.add(face)
    setDraftFaces(Uint32Array.from(faces).sort())
    setDraft((current) => ({ ...current, strokes: [...current.strokes, { op, cam, poly }] }))
  }, [draftFaces])

  const recomputeDraftFaces = useCallback((strokes) => {
    const engine = engineRef.current
    if (!engine?.mesh) return new Uint32Array(0)
    return ensurePicker(engine).facesForHotspot({ strokes })
  }, [])

  const handleUndoStroke = () => {
    const strokes = draft.strokes.slice(0, -1)
    setDraft({ ...draft, strokes })
    setDraftFaces(recomputeDraftFaces(strokes))
  }
  const handleClearDraft = () => { setDraft(newDraft()); setDraftFaces(new Uint32Array(0)) }
  const handleSaveDraft = () => {
    if (draftFaces.length === 0 || !draft.name.trim()) return
    const hotspot = {
      id: draft.id ?? `${roomNumber}-${Date.now().toString(36)}`,
      name: draft.name.trim(),
      strokes: draft.strokes,
      reaction: draft.reaction?.type && draft.reaction?.value ? draft.reaction : null,
      hover: draft.hover?.type && draft.hover?.value ? draft.hover : null,
      ...(draft.id && room.hotspots.find((s) => s.id === draft.id)?.unlisted ? { unlisted: true } : {}),
    }
    const hotspots = draft.id ? room.hotspots.map((s) => (s.id === draft.id ? hotspot : s)) : [...room.hotspots, hotspot]
    persistRoom({ ...room, hotspots })
    handleClearDraft()
  }
  const handleEditHotspot = (hotspot) => {
    setDraft({ id: hotspot.id, name: hotspot.name, strokes: hotspot.strokes, reaction: hotspot.reaction, hover: hotspot.hover ?? null })
    setDraftFaces(recomputeDraftFaces(hotspot.strokes))
  }
  const handleDeleteHotspot = (id) => {
    persistRoom({ ...room, hotspots: room.hotspots.filter((s) => s.id !== id) })
    if (draft.id === id) handleClearDraft()
  }
  const handleTimerChange = (seconds) => persistRoom({ ...room, timerSeconds: seconds > 0 ? Math.round(seconds) : null })
  const roomJson = () => JSON.stringify({ version: ROOM_DATA_VERSION, room: roomNumber, timerSeconds: room.timerSeconds, hotspots: room.hotspots }, null, 2)
  const handleCopyJson = () => { navigator.clipboard?.writeText(roomJson()).catch(() => {}) }
  const handleDownloadJson = () => {
    const blob = new Blob([roomJson()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `room-${roomNumber}.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const handleResetToPublished = () => {
    clearDraftRoom(roomNumber)
    setHasDraftOverride(false)
    handleClearDraft()
    loadPublishedRoom(roomNumber).then((published) => setRoom(published ?? emptyRoom()))
  }
  const handleResetProgress = () => { setFound([]); saveFound(roomNumber, []); setHintUsed(false); setTimeUp(false) }

  const sceneProps = useMemo(() => ({
    engineRef,
    activeRoomRef,
    onEngineReady: () => setEngineVersion((v) => v + 1),
  }), [])

  const [spaceHeld, setSpaceHeld] = useState(false)
  useEffect(() => {
    if (!editMode) { setSpaceHeld(false); return undefined }
    const down = (e) => { if (e.code === 'Space' && !(e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) { e.preventDefault(); setSpaceHeld(true) } }
    const up = (e) => { if (e.code === 'Space') setSpaceHeld(false) }
    const blur = () => setSpaceHeld(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [editMode])
  const lassoActive = editMode && tool !== 'camera'
  const cameraFree = !lassoActive || spaceHeld

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex' }}>
      <div style={{ flex: 1, position: 'relative' }}>
        {children({ sceneProps, editMode, cameraLocked: !cameraFree })}
        {lassoActive && <LassoOverlay tool={tool} onStroke={applyStroke} isMobileLayout={isMobileLayout} passThrough={spaceHeld} />}
      </div>

      {gameMode && (
        <HiddenObjectPanel
          hotspots={listed}
          found={found}
          onHint={handleHint}
          hintUsed={hintUsed}
          timeLeft={timeLeft}
          timeUp={timeUp}
          allFound={allFound}
          isMobileLayout={isMobileLayout}
        />
      )}

      {editorEnabled && (
        <button
          type="button"
          onClick={() => setEditMode((p) => !p)}
          title={editMode ? 'exit edit mode (E)' : 'edit hidden objects (E)'}
          style={{
            position: 'absolute', bottom: isMobileLayout ? '72px' : '12px', left: '50%', transform: 'translateX(-50%)', zIndex: 9999,
            background: editMode ? '#ff69b4' : 'rgba(0,0,0,0.18)', border: 'none', color: editMode ? '#fff' : 'rgba(255,255,255,0.7)',
            fontSize: '10px', padding: '3px 8px', borderRadius: '8px', cursor: 'pointer', fontFamily: 'monospace', letterSpacing: '0.05em',
          }}
        >
          {editMode ? '✏️ editing — выйти' : '✏️'}
        </button>
      )}

      {editMode && (
        <HotspotEditorPanel
          roomNumber={roomNumber}
          room={room}
          draft={draft}
          draftFaceCount={draftFaces.length}
          tool={tool}
          setTool={setTool}
          onNameChange={(name) => setDraft({ ...draft, name })}
          onReactionChange={(patch) => setDraft({ ...draft, reaction: patch.type === '' ? null : { ...(draft.reaction ?? {}), ...patch } })}
          onHoverReactionChange={(patch) => setDraft({ ...draft, hover: patch.type === '' ? null : { ...(draft.hover ?? {}), ...patch } })}
          onSaveDraft={handleSaveDraft}
          onClearDraft={handleClearDraft}
          onUndoStroke={handleUndoStroke}
          onEditHotspot={handleEditHotspot}
          onDeleteHotspot={handleDeleteHotspot}
          onHoverHotspot={setHoverId}
          onTimerChange={handleTimerChange}
          onCopyJson={handleCopyJson}
          onDownloadJson={handleDownloadJson}
          onResetToPublished={handleResetToPublished}
          onResetProgress={handleResetProgress}
          hasDraftOverride={hasDraftOverride}
          faceCounts={faceCounts}
          isMobileLayout={isMobileLayout}
        />
      )}

      {hoverInfo && !editMode && (() => {
        const { hotspot, x, y } = hoverInfo
        const hv = hotspot.hover
        const media = hv?.type === 'image' || hv?.type === 'gif' || hv?.type === 'gallery' ? hv.value : null
        const text = hv?.type === 'text' ? hv.value : null
        if (!media && !text) return null
        const W = media ? 220 : 'auto'
        const left = Math.min(x + 16, (typeof window !== 'undefined' ? window.innerWidth : 9999) - (media ? 240 : 200))
        const top = Math.max(8, y - (media ? 210 : 60))
        // Small yellow sticky note (public/sticky-note.png); padding keeps content clear of the pin and the curl.
        return (
          <div style={{ position: 'fixed', left, top, width: W, minWidth: media ? undefined : '110px', maxWidth: media ? undefined : '180px', minHeight: media ? undefined : '78px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', zIndex: 9400, pointerEvents: 'none', background: `url(${import.meta.env.BASE_URL}sticky-note.png) center / 100% 100% no-repeat`, padding: media ? '30px 18px 26px 20px' : '24px 18px 20px 20px', fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif', fontSize: '12px', lineHeight: 1.35, fontWeight: 300, color: '#2a2412', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.15))' }}>
            {media && <div style={{ display: 'flex', gap: '4px', alignItems: 'center', justifyContent: 'center', marginBottom: text ? '5px' : 0 }}>
              {[media, ...(hv.images ?? [])].map((src) => <img key={src} src={src} alt="" style={{ display: 'block', maxWidth: hv.images?.length ? '48%' : '100%', maxHeight: '150px', objectFit: 'contain' }} />)}
            </div>}
            {text && <div>{text}</div>}
          </div>
        )
      })()}

      <ReactionPopup reaction={popup} onClose={closeReaction} isMobileLayout={isMobileLayout} />
    </div>
  )
}
