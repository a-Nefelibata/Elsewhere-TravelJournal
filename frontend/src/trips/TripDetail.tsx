import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import AddIcon from '@mui/icons-material/Add'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { allPages, api } from '../api'
import { DeleteDialog, MaterialDialog } from '../components/Dialog'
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
  if (error) return <Alert severity="error" variant="outlined">
    {error}
    <div className={styles.inlineActions}>
      <Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>
      <Button component={Link} to="/trips">返回我的旅程</Button>
    </div>
  </Alert>
  if (!trip) return <p role="status">正在读取旅程…</p>
  return <>
    <Button component={Link} to="/trips" startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>我的旅程</Button>
    <header className={styles.pageHeader}><div><h1>{trip.name}</h1><p>{dateRange(trip.start_date, trip.end_date)}</p></div></header>
    {trip.memory && <p className={styles.tripMemory}>{trip.memory}</p>}
    <Tabs value={tab} onChange={(_, nextTab: string) => setParams({ tab: nextTab })}
      aria-label="旅程详情页签" sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
      <Tab value="overview" label="行程总览" id="trip-tab-overview" aria-controls="trip-panel-overview" sx={{ textTransform: 'none' }} />
      <Tab value="diaries" label="日记" id="trip-tab-diaries" aria-controls="trip-panel-diaries" sx={{ textTransform: 'none' }} />
    </Tabs>
    <div role="tabpanel" id="trip-panel-overview" aria-labelledby="trip-tab-overview" hidden={tab !== 'overview'}>
      {tab === 'overview' && <>
        <div className={styles.overviewActions}><Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditingStay('new')}>添加停留城市</Button></div>
        <StaySchedule key={trip.id} trip={trip} stays={stays} onSelect={setSelected} />
      </>}
    </div>
    <div role="tabpanel" id="trip-panel-diaries" aria-labelledby="trip-tab-diaries" hidden={tab !== 'diaries'}>
      {tab === 'diaries' && <DiaryList tripId={trip.id} />}
    </div>
    {selected && <MaterialDialog title={selected.city.name} onClose={() => setSelected(null)}>
      <div className={styles.stayDetails}>
        <p>{countryName(selected.city.country_code, selected.city.country_name)} · {selected.city.region || '未注明地区'}</p>
        <p>{dateRange(selected.start_date, selected.end_date)}</p>
        <div className={styles.inlineActions}>
          <Chip size="small" variant="outlined" label={selected.status === 'pending' ? '待到访' : '已到访'} />
          <Chip size="small" variant="outlined" color={selected.include_in_footprint ? 'primary' : 'default'} label={selected.include_in_footprint ? '计入足迹' : '不计入足迹'} />
        </div>
      </div>
      <footer className={styles.materialActions}>
        <Button variant="outlined" onClick={() => { setSelected(null); setEditingStay(selected) }}>编辑停留</Button>
        <Button variant="contained" color="error" onClick={() => { setSelected(null); setDeleting(selected) }}>删除停留</Button>
      </footer>
    </MaterialDialog>}
    {editingStay && <StayForm trip={trip} stay={editingStay === 'new' ? undefined : editingStay} today={today} onClose={() => setEditingStay(null)} onSaved={refreshed} />}
    {deleting && <DeleteDialog material title="删除这条停留？" description="会移除日记与此停留的关联，日记和城市目录保留。此操作无法撤销。" onClose={() => setDeleting(null)} onDelete={async () => { await api(`/stays/${deleting.id}`, { method: 'DELETE' }); refreshed() }} />}
  </>
}
