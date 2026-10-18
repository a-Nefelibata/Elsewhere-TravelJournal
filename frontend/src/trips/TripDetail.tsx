import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { allPages, api } from '../api'
import { DeleteDialog, Dialog } from '../components/Dialog'
import { StayForm } from './StayForm'
import { StaySchedule } from './StaySchedule'
import { DiaryList } from '../diaries/DiaryList'
import { countryName, dateRange } from './rules'
import type { Stay, Trip } from './types'
import styles from './Trips.module.css'

export function TripDetail() {
  const { tripId } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'diaries' ? 'diaries' : 'overview'
  const [trip, setTrip] = useState<Trip | null>(null)
  const [stays, setStays] = useState<Stay[]>([])
  const [today, setToday] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [editingStay, setEditingStay] = useState<Stay | 'new' | null>(null)
  const [selected, setSelected] = useState<Stay | null>(null)
  const [deleting, setDeleting] = useState<Stay | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setTrip((current) => current && String(current.id) === tripId ? current : null)
    Promise.all([api<Trip>(`/trips/${tripId}`, { signal: controller.signal }), allPages<Stay>(`/trips/${tripId}/stays`, controller.signal), api<{ today: string }>('/config', { signal: controller.signal })])
      .then(([journey, visits, config]) => { setTrip(journey); setStays(visits); setToday(config.today) })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [tripId, revision])
  const refreshed = () => { setEditingStay(null); setSelected(null); setRevision((value) => value + 1) }
  if (error) return <div className={styles.errorCard} role="alert"><p>{error}</p><button onClick={() => setRevision((value) => value + 1)}>重试</button><Link to="/trips">返回我的旅程</Link></div>
  if (!trip) return <p role="status">正在读取旅程…</p>
  return <>
    <Link to="/trips" className={styles.back}>← 我的旅程</Link>
    <header className={styles.pageHeader}><div><h1>{trip.name}</h1><p>{dateRange(trip.start_date, trip.end_date)}</p></div></header>
    {trip.memory && <p className={styles.tripMemory}>{trip.memory}</p>}
    <nav className={styles.tabs} aria-label="旅程详情页签"><button className={tab === 'overview' ? styles.currentTab : ''} onClick={() => setParams({ tab: 'overview' })}>行程总览</button><button className={tab === 'diaries' ? styles.currentTab : ''} onClick={() => setParams({ tab: 'diaries' })}>日记</button></nav>
    {tab === 'diaries' ? <DiaryList tripId={trip.id} /> : <>
      <div className={styles.overviewActions}><button className={styles.primary} onClick={() => setEditingStay('new')}>＋ 添加停留城市</button></div>
      <StaySchedule key={trip.id} trip={trip} stays={stays} onSelect={setSelected} />
    </>}
    {selected && <Dialog title={selected.city.name} onClose={() => setSelected(null)}>
      <div className={styles.stayDetails}><p>{countryName(selected.city.country_code, selected.city.country_name)} · {selected.city.region || '未注明地区'}</p><p>{dateRange(selected.start_date, selected.end_date)}</p><p>{selected.status === 'pending' ? '待到访' : '已到访'} · {selected.include_in_footprint ? '计入足迹' : '不计入足迹'}</p></div>
      <footer className={styles.formActions}><button onClick={() => { setSelected(null); setEditingStay(selected) }}>编辑停留</button><button className={styles.danger} onClick={() => { setSelected(null); setDeleting(selected) }}>删除停留</button></footer>
    </Dialog>}
    {editingStay && <StayForm trip={trip} stay={editingStay === 'new' ? undefined : editingStay} today={today} onClose={() => setEditingStay(null)} onSaved={refreshed} />}
    {deleting && <DeleteDialog title="删除这条停留？" description="会移除日记与此停留的关联，日记和城市目录保留。此操作无法撤销。" onClose={() => setDeleting(null)} onDelete={async () => { await api(`/stays/${deleting.id}`, { method: 'DELETE' }); refreshed() }} />}
  </>
}
