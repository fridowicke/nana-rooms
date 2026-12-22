import React, { useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph from './ForceGraph.jsx'

const COLOR_HEX = {
  pink: '#ff2fd6',
  toys: '#f5ff2e',
  cluttered: '#8fd3ff',
  tidy: '#7ff5e0',
  screenshot: '#39ff14',
}
const CAT_LABEL = { pink: 'pink / girly', toys: 'toys & makeup', cluttered: 'super cluttered', tidy: 'not so messy', screenshot: 'screen time' }
const COLOR_ORDER = Object.keys(COLOR_HEX)
const hours = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`
// a screen-time dot grows with her daily screen time (3 h ≈ small, 13 h ≈ bigger than a room)
const shotR = (n) => 5 + (n.minutes / 60) * 1.25
const SCREENSHOT_TAG = 'screen time screenshot'
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const NODE_R = 16

const scatter = (n, i) => {
  n.x = Math.cos(i * 2.399) * 420 + (i % 4) * 25
  n.y = Math.sin(i * 2.399) * 330 + (i % 5) * 18
  n.vx = 0; n.vy = 0
}
const drawNode = (ctx, n, st) => {
  const rr = Math.max(NODE_R, 9 / st.scale) * (n.isShot ? shotR(n) / NODE_R : 1)
  ctx.globalAlpha = st.dim ? 0.15 : 1
  ctx.beginPath(); ctx.arc(n.x, n.y, rr, 0, Math.PI * 2)
  ctx.fillStyle = st.grey ? '#e6e6e6' : COLOR_HEX[n.color]; ctx.fill()
  ctx.lineWidth = 1 / st.scale; ctx.strokeStyle = st.grey ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.35)'; ctx.stroke()
  if (st.selected || st.hovered) {
    ctx.lineWidth = (st.selected ? 3.5 : 2) / st.scale
    ctx.strokeStyle = '#111'
    ctx.beginPath(); ctx.arc(n.x, n.y, rr + 1, 0, Math.PI * 2); ctx.stroke()
  }
  if (n.isShot && !st.grey) {
    ctx.font = `300 ${11 / Math.max(st.scale, 0.6)}px ${FONT}`
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#111'
    ctx.fillText(hours(n.minutes), n.x + rr + 3 / st.scale, n.y)
  }
  ctx.globalAlpha = 1
}
// dots are small: hit them in screen space with a generous minimum radius
const hitNode = (n, w, sp, view) => {
  const r = Math.max(Math.max(NODE_R * view.scale, 9) + 4, 22)
  const dx = sp.x - (view.x + n.x * view.scale), dy = sp.y - (view.y + n.y * view.scale)
  const d2 = dx * dx + dy * dy
  return d2 <= r * r ? d2 : null
}
const extent = () => ({ w: NODE_R, h: NODE_R })
const padding = () => ({ l: 56, r: 56, t: 56, b: 56 })
const PHYSICS = { repulsion: 14000, cutoff: 360000, centering: 0.0005, linkLength: (l) => (l.screen ? 55 : 120), linkStrength: (l) => (l.screen ? 0.006 : 0.0018 * Math.min(2, l.weight)) }

function buildLinks(nodes, k = 3) {
  const links = []
  const seen = new Set()
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]
    const scored = []
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue
      const b = nodes[j]
      let s = 0
      for (const t of a.tags) if (b.tagSet.has(t)) s += (t === SCREENSHOT_TAG ? 4 : 1)
      if (a.isShot !== b.isShot) s -= 3
      if (a.color === b.color) s += 0.5
      if (s > 0) scored.push([s, j])
    }
    scored.sort((x, y) => y[0] - x[0])
    for (const [s, j] of scored.slice(0, k)) {
      const key = i < j ? `${i}-${j}` : `${j}-${i}`
      if (seen.has(key)) continue
      seen.add(key)
      links.push({ a: i, b: j, weight: s })
    }
  }
  return links
}

function Preload({ srcs }) {
  useEffect(() => {
    const list = srcs.filter(Boolean)
    let i = 0
    const next = () => { if (i < list.length) { const im = new Image(); im.onload = im.onerror = next; im.src = list[i++] } }
    const t = setTimeout(() => { next(); next(); next() }, 800)
    return () => { clearTimeout(t); i = list.length }
  }, [srcs.join('|')])
  return null
}

export default function ArchiveMap({ images, tags, isMobileLayout = false }) {
  const graphRef = useRef(null)
  const [selected, setSelected] = useState(null)
  const [hovered, setHovered] = useState(null)
  const [activeColors, setActiveColors] = useState(() => new Set(COLOR_ORDER))
  const [activeTags, setActiveTags] = useState(() => new Set())
  const [query, setQuery] = useState('')
  const [panelOpen, setPanelOpen] = useState(!isMobileLayout)

  // one node per girl, holding all the photos of her room (screen-time screenshots are not shown)
  const rooms = useMemo(() => {
    const byGirl = new Map()
    images.forEach((img) => {
      const t = tags?.[`${img.page}/${img.filename}`] ?? {}
      const objects = Array.isArray(t.objects) ? t.objects : []
      if (t.girl == null || objects.includes(SCREENSHOT_TAG) || t.cat === 'screenshot') return
      if (!byGirl.has(t.girl)) byGirl.set(t.girl, [])
      byGirl.get(t.girl).push({ src: img.src, thumbSrc: img.thumbSrc, popupSrc: img.popupSrc, caption: t.caption ?? '', date: t.date ?? null, cat: t.cat, objects, t })
    })
    return [...byGirl.values()].map((photos, index) => {
      const t = photos[0].t
      const objects = [...new Set(photos.flatMap((p) => p.objects))]
      const cats = new Map()
      photos.forEach((p) => { if (COLOR_HEX[p.cat]) cats.set(p.cat, (cats.get(p.cat) ?? 0) + 1) })
      const color = [...cats.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'cluttered'
      return {
        index, photos, src: photos[0].src, thumbSrc: photos[0].thumbSrc, name: t.name, girl: t.girl,
        color, isShot: false, caption: photos.map((p) => p.caption).join(', '),
        who: [t.country, t.age].filter(Boolean).join(', '),
        tags: objects, tagSet: new Set(objects),
        x: 0, y: 0, vx: 0, vy: 0, fixed: false,
      }
    })
  }, [images, tags])
  // plus one green dot per girl for her screen time (only the hours, never the screenshot), tied to her room
  const shots = useMemo(() => {
    const girlIndex = new Map(rooms.map((n) => [n.girl, n.index]))
    const seen = new Set()
    const list = []
    images.forEach((img) => {
      const t = tags?.[`${img.page}/${img.filename}`] ?? {}
      if (t.minutes == null || !girlIndex.has(t.girl) || seen.has(t.girl)) return
      seen.add(t.girl)
      const room = rooms[girlIndex.get(t.girl)]
      list.push({
        index: rooms.length + list.length, isShot: true, color: 'screenshot', minutes: t.minutes, room: room.index,
        name: room.name, who: room.who, caption: '', tags: [], tagSet: new Set(),
        x: 0, y: 0, vx: 0, vy: 0, fixed: false,
      })
      room.shot = rooms.length + list.length - 1
    })
    return list
  }, [rooms, images, tags])
  const nodes = useMemo(() => [...rooms, ...shots], [rooms, shots])
  const [photoAt, setPhotoAt] = useState(0)
  useEffect(() => setPhotoAt(0), [selected])

  const links = useMemo(() => [
    ...buildLinks(rooms),
    ...shots.map((s) => ({ a: s.room, b: s.index, weight: 2, screen: true })),
  ], [rooms, shots])
  const neighbors = useMemo(() => {
    const m = new Map()
    links.forEach((l) => {
      if (!m.has(l.a)) m.set(l.a, new Set())
      if (!m.has(l.b)) m.set(l.b, new Set())
      m.get(l.a).add(l.b); m.get(l.b).add(l.a)
    })
    return m
  }, [links])
  const allTags = useMemo(() => {
    const count = new Map()
    nodes.forEach((n) => n.tags.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)))
    return [...count.entries()].sort((a, b) => b[1] - a[1])
  }, [nodes])

  const q = query.trim().toLowerCase()
  const visibleList = useMemo(() => nodes.filter((n) => {
    if (!activeColors.has(n.color)) return false
    if (activeTags.size > 0) for (const t of activeTags) if (!n.tagSet.has(t)) return false
    if (q && !(n.caption.toLowerCase().includes(q) || n.name.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)) || CAT_LABEL[n.color].includes(q))) return false
    return true
  }).map((n) => n.index), [nodes, activeColors, activeTags, q])
  const visible = useMemo(() => new Set(visibleList), [visibleList])

  // ---------- controls ----------
  const focusNode = (index) => {
    setSelected(index)
    graphRef.current?.focus(index, 1.2)
  }
  const goRelative = (delta) => {
    if (visibleList.length === 0) return
    const cur = selected != null ? visibleList.indexOf(selected) : -1
    const next = ((cur + delta) % visibleList.length + visibleList.length) % visibleList.length
    focusNode(visibleList[next])
  }
  const goRandom = () => { if (visibleList.length) focusNode(visibleList[Math.floor(Math.random() * visibleList.length)]) }
  const reset = () => {
    setActiveColors(new Set(COLOR_ORDER)); setActiveTags(new Set()); setQuery(''); setSelected(null)
    graphRef.current?.reset()
  }
  const sharedTags = (a, b) => nodes[a].tags.filter((t) => nodes[b].tagSet.has(t))
  const toggleColor = (c) => setActiveColors((prev) => {
    const next = new Set(prev)
    if (next.has(c) && next.size === COLOR_ORDER.length) return new Set([c])
    if (next.has(c)) next.delete(c); else next.add(c)
    return next.size === 0 ? new Set(COLOR_ORDER) : next
  })
  const toggleTag = (t) => setActiveTags((prev) => { const next = new Set(prev); if (next.has(t)) next.delete(t); else next.add(t); return next })

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return
      if (e.key === 'ArrowRight') goRelative(1)
      if (e.key === 'ArrowLeft') goRelative(-1)
      if (e.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const sel = selected != null ? nodes[selected] : null
  const hov = hovered != null ? nodes[hovered] : null
  const markNode = hov ?? sel
  const anyFilter = activeTags.size > 0 || q || activeColors.size !== COLOR_ORDER.length

  const chip = (label, active, onClick, colorDot, marked = false) => (
    <button key={label} type="button" onClick={onClick}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', border: '1px solid ' + (active ? '#000' : marked ? '#ff69b4' : '#ddd'), background: active ? '#000' : marked ? '#ffe4f3' : '#fff', color: active ? '#fff' : '#000', borderRadius: '999px', padding: '2px 8px', margin: '0 4px 4px 0', fontFamily: FONT, fontSize: '11px', fontWeight: 300, cursor: 'pointer', lineHeight: 1.5 }}>
      {colorDot && <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: colorDot, border: '1px solid rgba(0,0,0,0.15)', display: 'inline-block' }} />}
      {label}
    </button>
  )
  const navBtn = (label, onClick, disabled) => (
    <button type="button" onClick={onClick} disabled={disabled} style={{ border: '1px solid #000', background: '#fff', color: '#000', padding: '3px 9px', fontFamily: FONT, fontSize: '12px', fontWeight: 300, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, borderRadius: '3px' }}>{label}</button>
  )

  const cardW = isMobileLayout ? 'calc(100% - 18px)' : '320px'

  return (
    <div className="archive-map" onContextMenu={(e) => { if (e.target.closest('section, img')) e.preventDefault() }} onDragStart={(e) => e.preventDefault()} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#fff', fontFamily: FONT, display: 'flex', flexDirection: isMobileLayout ? 'column' : 'row' }}>
      {/* the girls' photos cannot be saved with a long press, right click or drag (screenshots stay possible) */}
      <style>{'.archive-map img { pointer-events: none; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; -webkit-user-drag: none; }'}</style>
      {/* Left panel */}
      <div style={{ flex: isMobileLayout ? '0 0 auto' : '0 0 220px', width: isMobileLayout ? '100%' : '220px', borderRight: isMobileLayout ? 'none' : '1px solid #eee', borderBottom: isMobileLayout ? '1px solid #eee' : 'none', padding: '14px 14px 10px', boxSizing: 'border-box', overflowY: 'auto', maxHeight: isMobileLayout ? (panelOpen ? '45%' : '44px') : '100%', transition: 'max-height 200ms', fontSize: '12px', fontWeight: 300, lineHeight: 1.4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 400 }}>global collective bedrooms archive</span>
          {isMobileLayout && <button type="button" onClick={() => setPanelOpen((p) => !p)} style={{ border: 'none', background: 'none', fontSize: '14px', cursor: 'pointer' }}>{panelOpen ? '−' : '+'}</button>}
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="search tags…" style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #ddd', padding: '5px 8px', fontFamily: FONT, fontSize: '12px', fontWeight: 300, marginBottom: '10px', outline: 'none' }} />
        <div style={{ color: '#666', marginBottom: '4px' }}>{visibleList.filter((i) => !nodes[i].isShot).length} / {rooms.length} rooms · {visibleList.filter((i) => nodes[i].isShot).length} screen times · {links.filter((l) => visibleList.includes(l.a) && visibleList.includes(l.b)).length} links</div>
        <div style={{ color: '#666', marginBottom: '10px' }}>a line joins two rooms that have many of the same objects in them; each room has its green screen-time dot, bigger = more hours a day on the phone</div>
        <div style={{ display: 'flex', gap: '4px', marginBottom: '12px', flexWrap: 'wrap' }}>
          {navBtn('← prev', () => goRelative(-1), visibleList.length === 0)}
          {navBtn('next →', () => goRelative(1), visibleList.length === 0)}
          {navBtn('random', goRandom, visibleList.length === 0)}
          {anyFilter && navBtn('reset', reset, false)}
        </div>
        <div style={{ color: '#666', marginBottom: '4px' }}>category</div>
        <div style={{ marginBottom: '10px' }}>
          {COLOR_ORDER.map((c) => chip(CAT_LABEL[c], activeColors.has(c) && activeColors.size !== COLOR_ORDER.length, () => toggleColor(c), COLOR_HEX[c], markNode?.color === c))}
        </div>
        <div style={{ color: '#666', marginBottom: '4px' }}>tags</div>
        <div>{allTags.map(([t, n]) => chip(`${t} ${n}`, activeTags.has(t), () => toggleTag(t), null, Boolean(markNode?.tagSet.has(t))))}</div>
      </div>

      {/* Stage */}
      <ForceGraph
        ref={graphRef}
        style={{ flex: 1 }}
        nodes={nodes} links={links} visible={visible} selected={selected}
        onSelect={setSelected} onHover={setHovered}
        drawNode={drawNode} hitNode={hitNode} extent={extent} scatter={scatter} physics={PHYSICS} padding={padding}
      >

        {/* the grey dots are the girls hidden by a filter: say which one, and how to get them all back */}
        {anyFilter && visibleList.length > 0 && (
          <div style={{ position: 'absolute', left: '12px', top: '12px', right: '140px', zIndex: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 300 }}>
            <span style={{ background: 'rgba(255,255,255,0.92)', padding: '3px 6px', borderRadius: '3px' }}>
              {visibleList.length} of {nodes.length} · {[...(activeColors.size !== COLOR_ORDER.length ? [...activeColors].map((c) => CAT_LABEL[c]) : []), ...activeTags, ...(q ? [`“${query.trim()}”`] : [])].join(' + ')}
            </span>
            {navBtn('show all', reset, false)}
          </div>
        )}

        {/* hover on a room: her photo opens big right away in the white space beside the dot (computer only) */}
        {hov && !sel && !isMobileLayout && !hov.isShot && (() => {
          const at = graphRef.current?.screenOf(hov.index)
          if (!at) return null
          const w = Math.round(Math.min(340, Math.max(220, at.W * 0.3)))
          const h = Math.round(w * 1.25)
          const gap = Math.max(NODE_R * at.scale, 9) + 12
          // try the spots around the dot and take the one, inside the view, that covers the fewest other dots
          const dots = nodes.map((n) => graphRef.current.screenOf(n.index))
          const fit = (l, t) => [Math.min(Math.max(8, l), at.W - w - 8), Math.min(Math.max(8, t), Math.max(8, at.H - h - 30))]
          const spots = [
            [at.x + gap, at.y - h / 2], [at.x - gap - w, at.y - h / 2], [at.x - w / 2, at.y - gap - h], [at.x - w / 2, at.y + gap],
            [at.x + gap, at.y - h - gap / 2], [at.x - gap - w, at.y - h - gap / 2], [at.x + gap, at.y + gap / 2], [at.x - gap - w, at.y + gap / 2],
          ].map(([l, t]) => fit(l, t))
          const cost = ([l, t]) => {
            if (at.x > l - 4 && at.x < l + w + 4 && at.y > t - 4 && at.y < t + h + 30) return 1e6 // never over her own dot
            if (l + w > at.W - 140 && t < 56) return 1e5 // keep the zoom buttons free
            return dots.reduce((c, d) => c + (d && d.x > l && d.x < l + w && d.y > t && d.y < t + h + 24 ? 1 : 0), 0)
          }
          const [left, top] = spots.reduce((best, p) => (cost(p) < cost(best) ? p : best))
          const photo = hov.photos[0]
          return (
            <div style={{ position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${w}px`, boxSizing: 'border-box', background: '#fff', border: '1px solid #111', padding: '5px', zIndex: 8, pointerEvents: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.15)' }}>
              <img src={photo.popupSrc ?? photo.src} alt="" style={{ width: '100%', maxHeight: `${h}px`, objectFit: 'contain', background: '#f4f4f4', display: 'block' }} />
              <div style={{ fontSize: '11px', fontWeight: 300, marginTop: '5px', lineHeight: 1.3 }}>{hov.name}{hov.who && ` · ${hov.who}`} · {hov.photos.length} photos · click to open</div>
            </div>
          )
        })()}
        {hov && !sel && !isMobileLayout && hov.isShot && (
          <div style={{ position: 'absolute', left: '12px', bottom: '12px', width: '200px', background: '#fff', border: '1px solid #111', padding: '6px', zIndex: 8, pointerEvents: 'none' }}>
            <div style={{ fontSize: '22px', fontWeight: 300 }}>{hours(hov.minutes)} <span style={{ fontSize: '11px' }}>a day</span></div>
            <div style={{ fontSize: '11px', fontWeight: 300, marginTop: '5px', lineHeight: 1.3 }}>{hov.name}’s screen time{hov.who && ` · ${hov.who}`}</div>
          </div>
        )}
        {/* load the hover photos in the background so they open at once */}
        {!isMobileLayout && <Preload srcs={nodes.flatMap((n) => (n.isShot ? [] : [n.photos[0].popupSrc]))} />}

        {/* pinned detail card, docked bottom-right like patchy studies */}
        {sel && sel.isShot && (
          <section style={{ position: 'absolute', right: isMobileLayout ? '9px' : '12px', bottom: isMobileLayout ? '9px' : '12px', width: cardW, boxSizing: 'border-box', background: 'rgba(255,255,255,0.98)', border: '1px solid rgba(0,0,0,0.18)', borderRadius: '14px', padding: '14px', zIndex: 9, boxShadow: '0 12px 40px rgba(0,0,0,0.15)' }}>
            <button type="button" onClick={() => setSelected(null)} aria-label="close" style={{ position: 'absolute', right: '10px', top: '8px', border: 0, background: 'none', fontSize: '20px', cursor: 'pointer', lineHeight: 1 }}>×</button>
            <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: '8px' }}>
              <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '50%', background: COLOR_HEX.screenshot, marginRight: '6px', verticalAlign: '-1px' }} />
              {sel.name}{sel.who && ` · ${sel.who}`} · screen time
            </div>
            <div style={{ fontSize: '32px', fontWeight: 300, lineHeight: 1.1 }}>{hours(sel.minutes)}</div>
            <div style={{ fontSize: '12px', fontWeight: 300, color: '#666', marginBottom: '12px' }}>a day on her phone</div>
            <button type="button" onClick={() => focusNode(sel.room)} style={{ display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid #eee', background: 'none', padding: '4px', cursor: 'pointer', borderRadius: '6px', fontFamily: FONT, fontSize: '12px', fontWeight: 300 }}>
              <img src={nodes[sel.room].thumbSrc} alt="" style={{ width: '52px', height: '52px', objectFit: 'cover', display: 'block', borderRadius: '4px' }} />
              her room →
            </button>
          </section>
        )}
        {sel && !sel.isShot && (
          <section style={{ position: 'absolute', right: isMobileLayout ? '9px' : '12px', bottom: isMobileLayout ? '9px' : '12px', width: cardW, maxHeight: isMobileLayout ? '46%' : '62%', overflowY: 'auto', boxSizing: 'border-box', background: 'rgba(255,255,255,0.98)', border: '1px solid rgba(0,0,0,0.18)', borderRadius: '14px', padding: '14px', zIndex: 9, boxShadow: '0 12px 40px rgba(0,0,0,0.15)' }}>
            <button type="button" onClick={() => setSelected(null)} aria-label="close" style={{ position: 'absolute', right: '10px', top: '8px', border: 0, background: 'none', fontSize: '20px', cursor: 'pointer', lineHeight: 1 }}>×</button>
            <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: '8px' }}>
              <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '50%', background: COLOR_HEX[sel.color], marginRight: '6px', verticalAlign: '-1px' }} />
              {sel.name}{sel.who && ` · ${sel.who}`} · {CAT_LABEL[sel.color]} · {sel.photos[photoAt]?.date ?? 'date unknown'}
            </div>
            <div style={{ position: 'relative' }}>
            <img src={sel.photos[photoAt].src} alt="" style={{ width: '100%', height: isMobileLayout ? '150px' : 'auto', maxHeight: isMobileLayout ? '150px' : '48vh', objectFit: 'contain', background: '#f4f4f4', display: 'block', borderRadius: '8px', marginBottom: '10px' }} />
            {sel.photos.length > 1 && (
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: '18px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}>
                {navBtn('←', () => setPhotoAt((photoAt - 1 + sel.photos.length) % sel.photos.length), false)}
                <span style={{ background: 'rgba(255,255,255,0.9)', borderRadius: '3px', padding: '2px 6px', fontSize: '11px', fontWeight: 300 }}>{photoAt + 1} / {sel.photos.length}</span>
                {navBtn('→', () => setPhotoAt((photoAt + 1) % sel.photos.length), false)}
              </div>
            )}
            </div>
            <p style={{ margin: '0 0 10px', fontSize: '12px', fontWeight: 300, lineHeight: 1.4 }}>{sel.photos[photoAt].caption || sel.tags.join(', ')}</p>
            {sel.shot != null && (
              <button type="button" onClick={() => focusNode(sel.shot)} style={{ display: 'block', border: 0, background: 'none', padding: 0, margin: '0 0 10px', cursor: 'pointer', fontFamily: FONT, fontSize: '12px', fontWeight: 300, textAlign: 'left' }}>
                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '50%', background: COLOR_HEX.screenshot, marginRight: '6px', verticalAlign: '-1px' }} />
                screen time {hours(nodes[sel.shot].minutes)} a day
              </button>
            )}
            <div style={{ marginBottom: '10px' }}>
              {chip(CAT_LABEL[sel.color], activeColors.size === 1 && activeColors.has(sel.color), () => toggleColor(sel.color), COLOR_HEX[sel.color])}
              {sel.tags.map((t) => chip(t, activeTags.has(t), () => toggleTag(t)))}
            </div>
            {neighbors.get(sel.index)?.size > 0 && (
              <div style={{ borderTop: '1px solid rgba(0,0,0,0.16)', paddingTop: '9px', fontSize: '11px' }}>
                <div style={{ marginBottom: '6px' }}>rooms with the most objects in common</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {[...neighbors.get(sel.index)].filter((ni) => !nodes[ni].isShot).map((ni) => (

                    <button key={ni} type="button" onClick={() => focusNode(ni)} title={`${nodes[ni].name} · both have:
 ${sharedTags(sel.index, ni).join(', ') || 'similar mood'}`} style={{ border: '1px solid #eee', background: 'none', padding: 0, cursor: 'pointer', lineHeight: 0, borderRadius: '4px', overflow: 'hidden' }}>
                      <img src={nodes[ni].thumbSrc} alt="" style={{ width: '52px', height: '52px', objectFit: 'cover', display: 'block' }} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: '4px', marginTop: '10px' }}>
              {navBtn('← prev', () => goRelative(-1), false)}
              {navBtn('next →', () => goRelative(1), false)}
              {navBtn('random', goRandom, false)}
            </div>
          </section>
        )}

        {visibleList.length === 0 && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 7 }}>
            <div style={{ background: 'rgba(255,255,255,0.94)', border: '1px solid rgba(0,0,0,0.12)', borderRadius: '12px', padding: '12px 16px', textAlign: 'center', fontSize: '13px', fontWeight: 300, pointerEvents: 'auto' }}>
              <div style={{ marginBottom: '8px' }}>no rooms match {q ? `“${query.trim()}”` : 'these filters'}</div>
              {navBtn('show all rooms', reset, false)}
            </div>
          </div>
        )}

        <div style={{ position: 'absolute', left: '50%', bottom: '10px', transform: 'translateX(-50%)', fontSize: '10px', color: '#777', fontWeight: 300, pointerEvents: 'none', background: 'rgba(255,255,255,0.85)', padding: '3px 8px', borderRadius: '8px', display: hov || sel || visibleList.length === 0 ? 'none' : 'block' }}>
          drag to move · scroll to zoom · click a room to open it
        </div>
      </ForceGraph>
    </div>
  )
}
