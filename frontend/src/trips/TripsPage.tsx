import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import AddIcon from '@mui/icons-material/Add'
import { api } from '../api'
import { TripForm } from './TripForm'
import { TripCard } from './TripCard'
import { DeleteDialog } from '../components/Dialog'
import type { Page, Trip } from './types'
import styles from './Trips.module.css'

export function TripsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const creating = params.get('new') === '1'
  const [listing, setListing] = useState<Page<Trip> | null>(null)
  const [error, setError] = useState('')
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)
  const [today, setToday] = useState('')
  const [editing, setEditing] = useState<Trip | null>(null)
  const [deleting, setDeleting] = useState<Trip | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setListing(null)
    Promise.all([api<Page<Trip>>(`/trips?offset=${offset}&limit=12`, { signal: controller.signal }), api<{ today: string }>('/config', { signal: controller.signal })])
      .then(([result, config]) => { setListing(result); setToday(config.today) })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [offset, revision])
  return <>
    <header className={styles.pageHeader}><div><h1>我的旅程</h1><p>一段旅程，一册属于自己的回忆。</p></div><Button variant="contained" startIcon={<AddIcon />} disabled={!today} onClick={() => setParams({ new: '1' })}>新建旅程</Button></header>
    {error ? <Alert severity="error" variant="outlined" action={<Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>}>{error}</Alert> : !listing ? <p role="status">正在读取旅程…</p> : listing.total === 0 ? <Card component="section" variant="outlined" className={styles.empty}><h2>为第一段旅程，留一页位置</h2><p>填写名称和日期，即可开始记录。路线可以慢慢补充。</p><Button variant="contained" startIcon={<AddIcon />} onClick={() => setParams({ new: '1' })}>创建第一段旅程</Button></Card> : <>
      <p className={styles.swipeHint}>左滑旅程卡片可编辑或删除</p>
      <div className={styles.tripGrid}>{listing.items.map((trip) => <TripCard key={trip.id} trip={trip} onEdit={() => setEditing(trip)} onDelete={() => setDeleting(trip)} />)}</div>
      <div className={styles.pagination}><Button variant="outlined" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 12))}>上一页</Button><span>{offset + 1}–{Math.min(offset + 12, listing.total)} / {listing.total} 段旅程</span><Button variant="outlined" disabled={offset + 12 >= listing.total} onClick={() => setOffset(offset + 12)}>下一页</Button></div>
    </>}
    {creating && today && <TripForm today={today} onClose={() => setParams({})} onNavigateAway={() => {}} onSaved={(trip) => navigate(`/trips/${trip.id}`, { replace: true })} />}
    {editing && <TripForm trip={editing} today={today} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRevision((value) => value + 1) }} />}
    {deleting && <DeleteDialog material title="删除这段旅程？" description={`会删除“${deleting.name}”及所属停留记录、日记，城市目录保留。此操作无法撤销。`} onClose={() => setDeleting(null)} onDelete={async () => {
      await api(`/trips/${deleting.id}`, { method: 'DELETE' })
      if (listing?.items.length === 1 && offset > 0) setOffset(Math.max(0, offset - 12))
      setRevision((value) => value + 1)
    }} />}
  </>
}
