import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import AddIcon from '@mui/icons-material/Add'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { allPages, api } from '../api'
import { StayForm } from './StayForm'
import { StaySchedule } from './StaySchedule'
import { DiaryList } from '../diaries/DiaryList'
import { dateRange } from './rules'
import type { Stay, Trip } from './types'
import journal from '../components/JournalHeader.module.css'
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
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setTrip((current) => current && String(current.id) === tripId ? current : null)
    Promise.all([api<Trip>(`/trips/${tripId}`, { signal: controller.signal }), allPages<Stay>(`/trips/${tripId}/stays`, controller.signal), api<{ today: string }>('/config', { signal: controller.signal })])
      .then(([journey, visits, config]) => { setTrip(journey); setStays(visits); setToday(config.today) })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [tripId, revision])
  const refreshed = () => { setEditingStay(null); setRevision((value) => value + 1) }
  if (error) return <Alert severity="error" variant="outlined">
    {error}
    <div className={styles.inlineActions}>
      <Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>
      <Button component={Link} to="/trips">返回我的旅程</Button>
    </div>
  </Alert>
  if (!trip) return <p role="status">正在读取旅程…</p>
  return <>
    <header className={`${journal.header} ${styles.detailHeader}`}>
      <div className={styles.detailTitle}>
        <Link className={styles.backLink} to={`/trips?trip=${trip.id}`}><ArrowBackIcon />返回藏书阁</Link>
        <h1>{trip.name}</h1>
      </div>
      <p className={styles.detailDates}>{dateRange(trip.start_date, trip.end_date)}</p>
    </header>
    <div className={styles.detailBody}>
      <div className={styles.detailMemory}>
        <p className={styles.detailCities}>{trip.city_names.length ? trip.city_names.join(' · ') : '尚未添加路线'}</p>
        {trip.memory && <p>{trip.memory}</p>}
      </div>
      <Tabs className={styles.detailTabs} value={tab} onChange={(_, nextTab: string) => setParams({ tab: nextTab })}
        aria-label="旅程详情页签">
        <Tab value="overview" label="行程总览" id="trip-tab-overview" aria-controls="trip-panel-overview" sx={{ textTransform: 'none' }} />
        <Tab value="diaries" label="日记" id="trip-tab-diaries" aria-controls="trip-panel-diaries" sx={{ textTransform: 'none' }} />
      </Tabs>
      <div role="tabpanel" id="trip-panel-overview" aria-labelledby="trip-tab-overview" hidden={tab !== 'overview'}>
        {tab === 'overview' && <>
          <div className={styles.overviewActions}><Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditingStay('new')}>添加停留城市</Button></div>
          <StaySchedule key={trip.id} trip={trip} stays={stays} onSelect={setEditingStay} />
        </>}
      </div>
      <div role="tabpanel" id="trip-panel-diaries" aria-labelledby="trip-tab-diaries" hidden={tab !== 'diaries'}>
        {tab === 'diaries' && <DiaryList tripId={trip.id} />}
      </div>
      {editingStay && <StayForm trip={trip} stay={editingStay === 'new' ? undefined : editingStay} today={today} onClose={() => setEditingStay(null)} onSaved={refreshed} onDelete={editingStay === 'new' ? undefined : async () => { await api(`/stays/${editingStay.id}`, { method: 'DELETE' }); refreshed() }} />}
    </div>
  </>
}
