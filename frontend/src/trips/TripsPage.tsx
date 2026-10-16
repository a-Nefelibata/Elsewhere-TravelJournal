import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { TripForm } from './TripForm'
import { dateRange } from './rules'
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
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setListing(null)
    Promise.all([api<Page<Trip>>(`/trips?offset=${offset}&limit=12`, { signal: controller.signal }), api<{ today: string }>('/config', { signal: controller.signal })])
      .then(([result, config]) => { setListing(result); setToday(config.today) })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [offset, revision])
  return <>
    <header className={styles.pageHeader}><div><h1>我的旅程</h1><p>一段旅程，一册属于自己的回忆。</p></div><button className={styles.primary} disabled={!today} onClick={() => setParams({ new: '1' })}>＋ 新建旅程</button></header>
    {error ? <div className={styles.errorCard} role="alert"><p>{error}</p><button onClick={() => setRevision((value) => value + 1)}>重试</button></div> : !listing ? <p role="status">正在读取旅程…</p> : listing.total === 0 ? <section className={styles.empty}><h2>为第一段旅程，留一页位置</h2><p>填写名称和日期，即可开始记录。路线可以慢慢补充。</p><button className={styles.primary} onClick={() => setParams({ new: '1' })}>创建第一段旅程</button></section> : <>
      <div className={styles.tripGrid}>{listing.items.map((trip, index) => <Link className={styles.tripCard} key={trip.id} to={`/trips/${trip.id}`}>
        <div className={styles.cover} style={{ background: ['#b5bdab', '#d8b6b8', '#d9cbb5'][index % 3] }} />
        <h2>{trip.name}</h2><p>{dateRange(trip.start_date, trip.end_date)}</p><p>{trip.city_names.length ? trip.city_names.join(' · ') : '尚未添加路线'}</p>{trip.memory && <p className={styles.memory}>{trip.memory}</p>}
      </Link>)}</div>
      <div className={styles.pagination}><button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 12))}>上一页</button><span>{offset + 1}–{Math.min(offset + 12, listing.total)} / {listing.total} 段旅程</span><button disabled={offset + 12 >= listing.total} onClick={() => setOffset(offset + 12)}>下一页</button></div>
    </>}
    {creating && today && <TripForm today={today} onClose={() => setParams({})} onNavigateAway={() => {}} onSaved={(trip) => navigate(`/trips/${trip.id}`, { replace: true })} />}
  </>
}
