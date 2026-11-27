import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import type { Trip } from './types'
import styles from './Bookshelf.module.css'

// 灰粉（rose / mauve）占比略高。
const CLOTHS = ['rose', 'moss', 'slate', 'mauve', 'wine', 'moss', 'rose'] as const
const EMBLEMS = ['moon', 'compass', 'wreath', 'star'] as const
type EmblemKind = typeof EMBLEMS[number]
const VISIBLE = 7
const OPEN_MS = 640

export const bookLook = (id: number) => ({ cloth: CLOTHS[(id - 1) % CLOTHS.length], emblem: EMBLEMS[Math.floor(id / CLOTHS.length) % EMBLEMS.length] })

export function Bookshelf({ trips, withBlank, active, onActive, onCreate }: { trips: Trip[]; withBlank: boolean; active: number; onActive: (index: number) => void; onCreate: () => void }) {
  const navigate = useNavigate()
  const compact = useMediaQuery('(max-width: 640px)')
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [opening, setOpening] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null)
  const suppressClick = useRef(0)
  const timer = useRef(0)
  const count = trips.length + (withBlank ? 1 : 0)
  const dims = compact ? { w: 168, h: 240, t: 30, gap: 16 } : { w: 232, h: 330, t: 42, gap: 30 }
  const go = (index: number) => onActive(Math.max(0, Math.min(count - 1, index)))
  const goRef = useRef(go); goRef.current = go
  const activeRef = useRef(active); activeRef.current = active

  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    const node = stage.current
    if (!node) return
    let sum = 0, last = 0
    const wheel = (event: WheelEvent) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (!delta) return
      event.preventDefault()
      const now = Date.now()
      if (now - last > 250) sum = 0
      sum += delta
      if (Math.abs(sum) >= 50 && now - last > 110) { goRef.current(activeRef.current + Math.sign(sum)); sum = 0; last = now }
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [])

  const open = (trip: Trip) => {
    if (opening !== null) return
    if (reduceMotion) { navigate(`/trips/${trip.id}`); return }
    setOpening(trip.id)
    timer.current = window.setTimeout(() => navigate(`/trips/${trip.id}`), OPEN_MS)
  }
  // 两侧的书转到侧面露出书脊；中间那册被“抽出”并转向读者。
  const place = (offset: number) => {
    if (offset === 0) return 'translate3d(-6px, 0, 70px) rotateY(16deg)'
    const k = Math.abs(offset) - 1, step = dims.t + 6
    const x = offset < 0 ? -dims.gap - dims.t - k * step : dims.w + dims.gap + k * step
    return `translate3d(${x}px, 0, -30px) rotateY(75deg)`
  }
  const layer = (offset: number) => offset === 0 ? 100 : offset < 0 ? 50 + offset : 10 + offset

  const slots = Array.from({ length: count }, (_, index) => index).filter((index) => Math.abs(index - active) <= VISIBLE)
  return <div className={styles.shelf}>
    <div ref={stage} className={`${styles.stage} ${dragging ? styles.dragging : ''}`} tabIndex={0}
      role="group" aria-roledescription="书架" aria-label="旅程书架。左右方向键翻书，回车翻开中间那册。"
      style={{ '--w': `${dims.w}px`, '--h': `${dims.h}px`, '--t': `${dims.t}px` } as CSSProperties}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) { if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return }
        const keys: Record<string, number> = { ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: count - 1 }
        if (event.key in keys) { event.preventDefault(); go(keys[event.key]) }
        if (event.key === 'Enter' && event.target === event.currentTarget) { event.preventDefault(); const trip = trips[active]; if (trip) open(trip); else onCreate() }
      }}
      onPointerDown={(event) => { if (event.button === 0) drag.current = { x: event.clientX, start: active, moved: false } }}
      onPointerMove={(event) => {
        const start = drag.current
        if (!start) return
        const dx = event.clientX - start.x
        if (!start.moved && Math.abs(dx) < 8) return
        if (!start.moved) { start.moved = true; setDragging(true); event.currentTarget.setPointerCapture(event.pointerId) }
        go(start.start - Math.trunc(dx / (compact ? 44 : 64)))
      }}
      onPointerUp={() => { if (drag.current?.moved) suppressClick.current = Date.now() + 300; drag.current = null; setDragging(false) }}
      onPointerCancel={() => { drag.current = null; setDragging(false) }}
      onClickCapture={(event) => { if (Date.now() < suppressClick.current) { event.preventDefault(); event.stopPropagation() } }}>
      <div className={styles.niche} aria-hidden="true">
        <img className={styles.moons} src="/art/trips/moons-waxing.webp" alt="" draggable={false} />
        <img className={styles.arch} src="/art/trips/niche.webp" alt="" draggable={false} />
        <img className={styles.moons} src="/art/trips/moons-waning.webp" alt="" draggable={false} />
      </div>
      <div className={styles.ledge} aria-hidden="true" />
      {slots.map((index) => {
        const offset = index - active, trip = trips[index], center = offset === 0
        const look = trip ? bookLook(trip.id) : null
        const classes = [styles.book, look ? styles[look.cloth] : styles.blank, center ? styles.center : '', trip && opening === trip.id ? styles.opening : ''].join(' ')
        return <div key={trip ? trip.id : 'blank'} className={classes} aria-hidden={!center}
          style={{ '--tf': place(offset), zIndex: layer(offset) } as CSSProperties}
          onClick={center ? undefined : () => go(index)}>
          <div className={styles.back} />
          <div className={styles.pages} />
          <div className={styles.spine}>
            <span className={styles.spineTitle}>{trip ? trip.name : '空白新册'}</span>
            <span className={styles.spineYear}>{trip ? trip.start_date.slice(0, 4) : '✦'}</span>
          </div>
          {trip && <div className={styles.flyleaf}><small>Ex Libris</small><strong>{trip.name}</strong><span>时空旅迹</span></div>}
          <span className={styles.ribbon} />
          <div className={styles.coverPivot}>
            <div className={styles.coverFront}>
              {trip ? <CoverArt trip={trip} emblem={look!.emblem} /> : <BlankArt />}
              {center && (trip
                ? <Link className={styles.hit} to={`/trips/${trip.id}`} draggable={false} aria-label={`翻开《${trip.name}》`} onClick={(event) => { event.preventDefault(); open(trip) }} />
                : <button type="button" className={styles.hit} aria-label="新建旅程" onClick={onCreate} />)}
            </div>
            <div className={styles.coverInside} />
          </div>
        </div>
      })}
    </div>
    {count > 1 && <>
      <IconButton className={`${styles.arrow} ${styles.prev}`} aria-label="上一册" disabled={active === 0} onClick={() => go(active - 1)}><ChevronLeftIcon /></IconButton>
      <IconButton className={`${styles.arrow} ${styles.next}`} aria-label="下一册" disabled={active >= count - 1} onClick={() => go(active + 1)}><ChevronRightIcon /></IconButton>
    </>}
  </div>
}

function CoverArt({ trip, emblem }: { trip: Trip; emblem: EmblemKind }) {
  const year = trip.start_date.slice(0, 4)
  if (trip.cover_url) return <div className={`${styles.art} ${styles.photoArt}`}>
    <div className={styles.window}><img src={trip.cover_url} alt="" draggable={false} /></div>
    <h3 className={styles.title}>{trip.name}</h3>
    <span className={styles.year}>{year}</span>
  </div>
  return <div className={styles.art}>
    <Emblem kind={emblem} />
    <h3 className={styles.title}>{trip.name}</h3>
    <span className={styles.year}>{year}</span>
  </div>
}

function BlankArt() {
  return <div className={`${styles.art} ${styles.blankArt}`}>
    <svg viewBox="0 0 100 100" className={styles.emblem} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
      <circle cx="50" cy="50" r="44" strokeDasharray="2 4" />
      <path d="M72 16C52 22 38 42 33 70L31 84" />
      <path d="M72 16C70 38 56 58 34 68" />
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${66 - i * 5.5} ${24 + i * 7.5}l${-7 + i * .4} ${-2 + i * .6}`} />)}
      <path d="M50 46l-3 9 3 3 3-3z" fill="currentColor" stroke="none" opacity=".5" />
    </svg>
    <h3 className={styles.title}>空白新册</h3>
    <span className={styles.year}>写下新的旅程</span>
  </div>
}

const starPath = (cx: number, cy: number, outer: number, inner: number, points = 4) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 ? inner : outer, angle = Math.PI * i / points - Math.PI / 2
    return `${i ? 'L' : 'M'}${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`
  }).join('') + 'Z'

const leaves = Array.from({ length: 7 }, (_, i) => {
  const angle = (118 + i * 21) * Math.PI / 180
  return { x: 50 + 31 * Math.cos(angle), y: 50 + 31 * Math.sin(angle), rotate: 118 + i * 21 + 60 }
})

// 烫金纹章占位：以后可替换为生成的插画。
function Emblem({ kind }: { kind: EmblemKind }) {
  return <svg viewBox="0 0 100 100" className={styles.emblem} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3">
    <circle cx="50" cy="50" r="45" /><circle cx="50" cy="50" r="41" strokeDasharray="1 3" />
    {kind === 'moon' && <>
      <path d="M58 24A27 27 0 1 0 58 76A30 30 0 0 1 58 24Z" fill="currentColor" fillOpacity=".2" />
      <path d={starPath(67, 42, 8, 2)} fill="currentColor" stroke="none" />
      <path d={starPath(72, 62, 4, 1)} fill="currentColor" stroke="none" />
      <circle cx="62" cy="30" r="1.2" fill="currentColor" />
    </>}
    {kind === 'compass' && <>
      <circle cx="50" cy="50" r="30" strokeDasharray="0.6 2.4" />
      <path d={starPath(50, 50, 22, 5)} transform="rotate(45 50 50)" />
      <path d={starPath(50, 50, 36, 6)} fill="currentColor" fillOpacity=".22" />
      <circle cx="50" cy="50" r="3" fill="currentColor" />
    </>}
    {kind === 'wreath' && <>
      {[false, true].map((mirror) => <g key={String(mirror)} transform={mirror ? 'translate(100 0) scale(-1 1)' : undefined}>
        <path d="M44 80C26 72 18 52 26 30" />
        {leaves.map((leaf, i) => <ellipse key={i} cx={leaf.x} cy={leaf.y} rx="6" ry="2.4" transform={`rotate(${leaf.rotate} ${leaf.x} ${leaf.y})`} fill="currentColor" fillOpacity=".3" />)}
      </g>)}
      <path d={starPath(50, 46, 11, 3)} fill="currentColor" stroke="none" />
    </>}
    {kind === 'star' && <>
      {Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; const r1 = i % 2 ? 30 : 26; return <line key={i} x1={50 + r1 * Math.cos(a)} y1={50 + r1 * Math.sin(a)} x2={50 + 37 * Math.cos(a)} y2={50 + 37 * Math.sin(a)} /> })}
      <path d={starPath(50, 50, 24, 9, 8)} fill="currentColor" fillOpacity=".22" />
      <circle cx="50" cy="50" r="5" />
    </>}
  </svg>
}
