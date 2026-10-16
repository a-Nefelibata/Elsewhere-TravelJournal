import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { allPages, api } from '../api'
import { DeleteDialog } from '../components/Dialog'
import { TripForm } from './TripForm'
import { StayForm } from './StayForm'
import { RouteMap } from './RouteMap'
import { countryName, dateRange, daysBetween } from './rules'
import type { Stay, Trip } from './types'
import styles from './Trips.module.css'

function addDays(date: string, count: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + count)
  return value.toISOString().slice(0, 10)
}

export function TripDetail() {
  const { tripId } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'diaries' ? 'diaries' : 'overview'
  const [trip, setTrip] = useState<Trip | null>(null)
  const [stays, setStays] = useState<Stay[]>([])
  const [today, setToday] = useState('')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [editingTrip, setEditingTrip] = useState(false)
  const [editingStay, setEditingStay] = useState<Stay | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Stay | 'trip' | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [dayOffset, setDayOffset] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    setTrip(null); setDayOffset(0); setSelected(null)
    Promise.all([api<Trip>(`/trips/${tripId}`, { signal: controller.signal }), allPages<Stay>(`/trips/${tripId}/stays`, controller.signal), api<{ today: string }>('/config', { signal: controller.signal })])
      .then(([journey, visits, config]) => { setTrip(journey); setStays(visits); setToday(config.today) })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [tripId, revision])
  const bounds = useMemo(() => trip ? {
    first: [trip.start_date, ...stays.map((stay) => stay.start_date)].sort()[0],
    last: [trip.end_date, ...stays.map((stay) => stay.end_date)].sort().at(-1)!,
  } : null, [trip, stays])
  const days = useMemo(() => {
    if (!bounds) return []
    const start = addDays(bounds.first, dayOffset)
    const end = [bounds.last, addDays(start, 29)].sort()[0]
    return daysBetween(start, end)
  }, [bounds, dayOffset])
  useEffect(() => {
    if (selected !== null) document.getElementById(`stay-${selected}`)?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
  }, [selected, dayOffset])
  const refreshed = () => { setEditingStay(null); setEditingTrip(false); setRevision((value) => value + 1) }
  const selectStay = (stay: Stay) => {
    setSelected(stay.id)
    if (bounds) setDayOffset(Math.floor((Date.parse(stay.start_date) - Date.parse(bounds.first)) / 86400000 / 30) * 30)
  }
  if (error) return <div className={styles.errorCard} role="alert"><p>{error}</p><button onClick={() => setRevision((value) => value + 1)}>重试</button><Link to="/trips">返回我的旅程</Link></div>
  if (!trip || !bounds) return <p role="status">正在读取旅程…</p>
  return <>
    <Link to="/trips" className={styles.back}>← 我的旅程</Link>
    <header className={styles.pageHeader}><div><h1>{trip.name}</h1><p>{dateRange(trip.start_date, trip.end_date)}</p></div><div className={styles.actions}><button onClick={() => setEditingTrip(true)}>编辑旅程</button><button className={styles.dangerText} onClick={() => setDeleting('trip')}>删除旅程</button></div></header>
    {trip.memory && <p className={styles.tripMemory}>{trip.memory}</p>}
    <nav className={styles.tabs} aria-label="旅程详情页签"><button className={tab === 'overview' ? styles.currentTab : ''} onClick={() => setParams({ tab: 'overview' })}>行程总览</button><button className={tab === 'diaries' ? styles.currentTab : ''} onClick={() => setParams({ tab: 'diaries' })}>日记</button></nav>
    {tab === 'diaries' ? <section className={styles.empty}><h2>这段旅程的日记</h2><p>日记编辑将在第 3 阶段开放；没有路线也可以写日记。</p></section> : <>
      <RouteMap stays={stays} selected={selected} onSelect={selectStay} />
      <section className={styles.timeline}><div className={styles.sectionTitle}><div><h2>停留时间轴</h2><p className={styles.muted}>{stays.length} 条停留 · 可重复到访同一城市</p></div><button className={styles.primary} onClick={() => setEditingStay('new')}>＋ 添加停留</button></div>
        {!stays.length && <p className={styles.notice}>还没有停留记录。可以先补路线，也可以等旅行后再整理。</p>}
        {days.map((day) => {
          const visits = stays.filter((stay) => stay.start_date <= day && stay.end_date >= day)
          return <div className={styles.day} key={day}><time dateTime={day}>{day}</time><div>{visits.length ? visits.map((stay) => <article key={stay.id} id={day === stay.start_date ? `stay-${stay.id}` : undefined} className={`${styles.stayCard} ${selected === stay.id ? styles.selectedStay : ''}`}>
            <div className={styles.stayHeader}><button className={styles.cityLink} onClick={() => selectStay(stay)}>{stay.city.name}</button><span className={stay.footprint_active ? styles.badge : styles.quietBadge}>{stay.status === 'pending' ? '待到访' : stay.footprint_active ? '已到访 · 计入足迹' : '已到访 · 不计入足迹'}</span></div>
            <p>{countryName(stay.city.country_code, stay.city.country_name)} · {stay.city.region || '未注明地区'}</p><p>{dateRange(stay.start_date, stay.end_date)}</p>
            <div className={styles.actions}><button onClick={() => setEditingStay(stay)}>编辑停留</button><button className={styles.dangerText} onClick={() => setDeleting(stay)}>删除停留</button></div>
          </article>) : <p className={styles.blankDay}>这天没有停留记录</p>}</div></div>
        })}
        <div className={styles.pagination}><button disabled={!dayOffset} onClick={() => setDayOffset(Math.max(0, dayOffset - 30))}>前 30 天</button><span>{dateRange(days[0], days.at(-1)!)}</span><button disabled={days.at(-1)! >= bounds.last} onClick={() => setDayOffset(dayOffset + 30)}>后 30 天</button></div>
      </section>
    </>}
    {editingTrip && <TripForm trip={trip} today={today} onClose={() => setEditingTrip(false)} onSaved={refreshed} />}
    {editingStay && <StayForm trip={trip} stay={editingStay === 'new' ? undefined : editingStay} today={today} onClose={() => setEditingStay(null)} onSaved={refreshed} />}
    {deleting && <DeleteDialog title={deleting === 'trip' ? '删除这段旅程？' : '删除这条停留？'} description={deleting === 'trip' ? '会删除所属停留记录及日记，城市目录不会删除。此操作无法撤销。' : '会移除日记与此停留的关联，日记和城市目录保留。此操作无法撤销。'} onClose={() => setDeleting(null)} onDelete={async () => {
      await api(deleting === 'trip' ? `/trips/${trip.id}` : `/stays/${deleting.id}`, { method: 'DELETE' })
      if (deleting === 'trip') navigate('/trips', { replace: true }); else refreshed()
    }} />}
  </>
}
