import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import IconButton from '@mui/material/IconButton'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import useMediaQuery from '@mui/material/useMediaQuery'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import MoreHorizIcon from '@mui/icons-material/MoreHoriz'
import type { Trip } from './types'
import { dateRange } from './rules'
import { SWIPE_WIDTH, swipeOffset } from './schedule'
import styles from './Trips.module.css'

export function TripCard({ trip, onEdit, onDelete }: { trip: Trip; onEdit: () => void; onDelete: () => void }) {
  const [menu, setMenu] = useState(false)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const compact = useMediaQuery('(max-width: 640px)')
  const menuId = useId()
  const ref = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const gesture = useRef<{ x: number; y: number; initial: number; moved: boolean; vertical: boolean } | null>(null)
  const suppressClick = useRef(0)
  useEffect(() => { if (compact) setMenu(false) }, [compact])
  useEffect(() => {
    if (offset >= 0) return
    const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOffset(0) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOffset(0); if (ref.current?.contains(document.activeElement)) ref.current.focus() } }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape) }
  }, [offset])
  const act = (action: () => void) => {
    if (offset < 0) { ref.current?.focus(); setOffset(0) }
    setMenu(false)
    action()
  }
  return <div ref={ref} className={styles.cardShell} role="group" tabIndex={0}
    aria-label={`${trip.name}，窄屏左滑或按左方向键显示编辑和删除，右方向键收起`}
    onKeyDown={(event) => {
      if (!compact) return
      if (event.key === 'ArrowLeft' && event.target === event.currentTarget) { event.preventDefault(); setOffset(-SWIPE_WIDTH) }
      if (event.key === 'ArrowRight' && offset < 0) { event.preventDefault(); setOffset(0); ref.current?.focus() }
    }}>
    <div className={styles.swipeActions} aria-hidden={offset > -40}>
      <Button variant="contained" tabIndex={offset > -40 ? -1 : 0} onClick={() => act(onEdit)} aria-label={`编辑旅程 ${trip.name}`}>编辑</Button>
      <Button variant="contained" color="error" tabIndex={offset > -40 ? -1 : 0} onClick={() => act(onDelete)} aria-label={`删除旅程 ${trip.name}`}>删除</Button>
    </div>
    <Card component="article" variant="outlined" className={`${styles.tripCard} ${dragging ? styles.draggingCard : ''}`} style={{ transform: `translateX(${offset}px)` }}
      onPointerDown={(event) => {
        if (!compact || event.button !== 0) return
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
      <CardActionArea component={Link} className={styles.cardLink} to={`/trips/${trip.id}`} draggable={false}>
        {trip.cover_url && <img className={styles.cover} src={trip.cover_url} alt={`${trip.name}的封面`} draggable={false} />}
        <h2>{trip.name}</h2><p>{dateRange(trip.start_date, trip.end_date)}</p><p>{trip.city_names.length ? trip.city_names.join(' · ') : '尚未添加路线'}</p>{trip.memory && <p className={styles.memory}>{trip.memory}</p>}
      </CardActionArea>
      <div className={styles.desktopActions}>
        <IconButton ref={menuButton} type="button" aria-label={`${trip.name}的更多操作`} aria-haspopup="menu" aria-controls={menu ? menuId : undefined} aria-expanded={menu} onClick={() => setMenu(true)}>
          <MoreHorizIcon />
        </IconButton>
        <Menu open={menu && !compact} anchorEl={menuButton.current} onClose={() => setMenu(false)}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }} transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          slotProps={{ list: { id: menuId, 'aria-label': '旅程操作' } }}>
          <MenuItem onClick={() => act(onEdit)}><EditOutlinedIcon fontSize="small" sx={{ mr: 1 }} />编辑旅程</MenuItem>
          <MenuItem onClick={() => act(onDelete)} sx={{ color: 'error.main' }}><DeleteOutlinedIcon fontSize="small" sx={{ mr: 1 }} />删除旅程</MenuItem>
        </Menu>
      </div>
    </Card>
  </div>
}
