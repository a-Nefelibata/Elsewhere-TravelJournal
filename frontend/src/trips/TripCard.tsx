import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Trip } from './types'
import { dateRange } from './rules'
import { SWIPE_WIDTH, swipeOffset } from './schedule'
import styles from './Trips.module.css'

export function TripCard({ trip, onEdit, onDelete }: { trip: Trip; onEdit: () => void; onDelete: () => void }) {
  const [menu, setMenu] = useState(false)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const gesture = useRef<{ x: number; y: number; initial: number; moved: boolean; vertical: boolean } | null>(null)
  const suppressClick = useRef(0)
  useEffect(() => {
    const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) { setMenu(false); setOffset(0) } }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenu(false); setOffset(0); if (menu) menuButton.current?.focus(); else if (offset < 0 && ref.current?.contains(document.activeElement)) ref.current.focus() } }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [menu, offset])
  const act = (action: () => void) => { if (offset < 0) ref.current?.focus(); setMenu(false); setOffset(0); action() }
  return <div ref={ref} className={`${styles.cardShell} ${menu ? styles.menuOpen : ''}`} role="group" tabIndex={0}
    aria-label={`${trip.name}，窄屏左滑或按左方向键显示编辑和删除，右方向键收起`}
    onKeyDown={(event) => {
      if (!window.matchMedia('(max-width: 640px)').matches) return
      if (event.key === 'ArrowLeft' && event.target === event.currentTarget) { event.preventDefault(); setOffset(-SWIPE_WIDTH) }
      if (event.key === 'ArrowRight' && offset < 0) { event.preventDefault(); setOffset(0); ref.current?.focus() }
    }}>
    <div className={styles.swipeActions} aria-hidden={offset > -40}>
      <button tabIndex={offset > -40 ? -1 : 0} onClick={() => act(onEdit)} aria-label={`编辑旅程 ${trip.name}`}>编辑</button>
      <button tabIndex={offset > -40 ? -1 : 0} className={styles.swipeDelete} onClick={() => act(onDelete)} aria-label={`删除旅程 ${trip.name}`}>删除</button>
    </div>
    <article className={`${styles.tripCard} ${dragging ? styles.draggingCard : ''}`} style={{ transform: `translateX(${offset}px)` }}
      onPointerDown={(event) => {
        if (!window.matchMedia('(max-width: 640px)').matches || event.button !== 0) return
        gesture.current = { x: event.clientX, y: event.clientY, initial: offset, moved: false, vertical: false }
      }}
      onPointerMove={(event) => {
        const start = gesture.current
        if (!start || start.vertical) return
        const dx = event.clientX - start.x, dy = event.clientY - start.y
        if (!start.moved && Math.max(Math.abs(dx), Math.abs(dy)) < 10) return
        const next = swipeOffset(start.initial, dx, dy)
        if (next === null && !start.moved) { start.vertical = true; return }
        if (next !== null) { start.moved = true; setDragging(true); event.currentTarget.setPointerCapture(event.pointerId); setOffset(next) }
      }}
      onPointerUp={(event) => {
        const start = gesture.current; gesture.current = null; setDragging(false)
        if (start?.moved || start?.vertical) {
          suppressClick.current = Date.now() + 350
          if (start.moved) setOffset(offset < -SWIPE_WIDTH / 3 ? -SWIPE_WIDTH : 0)
          event.preventDefault()
        }
      }}
      onPointerCancel={() => { const start = gesture.current; gesture.current = null; setDragging(false); setOffset(start?.initial ?? 0) }}
      onClickCapture={(event) => {
        if (Date.now() < suppressClick.current || offset < 0) { event.preventDefault(); event.stopPropagation(); if (Date.now() >= suppressClick.current) setOffset(0) }
      }}>
      <Link className={styles.cardLink} to={`/trips/${trip.id}`} draggable={false}>
        {trip.cover_url && <img className={styles.cover} src={trip.cover_url} alt={`${trip.name}的封面`} draggable={false} />}
        <h2>{trip.name}</h2><p>{dateRange(trip.start_date, trip.end_date)}</p><p>{trip.city_names.length ? trip.city_names.join(' · ') : '尚未添加路线'}</p>{trip.memory && <p className={styles.memory}>{trip.memory}</p>}
      </Link>
      <div className={styles.desktopActions}>
        <button ref={menuButton} type="button" aria-label={`${trip.name}的更多操作`} aria-expanded={menu} onClick={() => setMenu(!menu)}>···</button>
        {menu && <div className={styles.cardMenu} aria-label="旅程操作"><button onClick={() => act(onEdit)}>编辑旅程</button><button className={styles.dangerText} onClick={() => act(onDelete)}>删除旅程</button></div>}
      </div>
    </article>
  </div>
}
