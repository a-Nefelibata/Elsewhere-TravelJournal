import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import Paper from '@mui/material/Paper'
import AddIcon from '@mui/icons-material/Add'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { api } from '../api'
import type { Page, Trip } from '../trips/types'
import { dateRange } from '../trips/rules'
import { WorldMap } from './WorldMap'
import { FootprintDetails } from './FootprintDetails'
import { selectedParams, selectionFromParams } from './rules'
import type { Footprints, Selection } from './types'
import journal from '../components/JournalHeader.module.css'
import styles from './Footprints.module.css'

export function HomePage() {
  const [params, setParams] = useSearchParams()
  const selection = selectionFromParams(params)
  const [data, setData] = useState<Footprints | null>(null)
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [error, setError] = useState('')
  const [tripError, setTripError] = useState('')
  const [retry, setRetry] = useState(0)
  const mapContainer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setTripError(''); setData(null); setTrips(null)
    api<Footprints>('/footprints', { signal: controller.signal }).then(setData).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    api<Page<Trip>>('/trips?limit=3', { signal: controller.signal }).then((page) => setTrips(page.items)).catch((failure) => { if (!controller.signal.aborted) setTripError(failure.message) })
    return () => controller.abort()
  }, [retry])
  const select = (value: Selection) => {
    const country = value.kind === 'city' ? data?.cities.find((city) => city.id === Number(value.id))?.country_code : value.id
    setParams(selectedParams(country ? { kind: 'country', id: country } : value))
  }
  const selectedCountry = selection?.kind === 'city' ? data?.cities.find((city) => city.id === Number(selection.id))?.country_code : selection?.id
  const countrySelection: Selection | null = selectedCountry ? { kind: 'country', id: selectedCountry } : null
  const close = () => setParams({})
  return <>
    <header className={journal.header}><h1>我的足迹</h1>
    <section className={styles.summary} aria-label="旅行足迹摘要">
      <div><strong>{data?.summary.country_count ?? '—'}</strong><span>去过的国家／地区</span></div><div><strong>{data?.summary.city_count ?? '—'}</strong><span>到访城市</span></div><div><strong>{data?.summary.trip_count ?? '—'}</strong><span>段旅程</span></div>
    </section></header>
    {error && <Alert severity="error" sx={{ mb: 2 }}>
      足迹读取失败：{error}
      <div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重新读取足迹</Button></div>
    </Alert>}
    {!data && !error && <p role="status" className={styles.loading}>正在整理你的真实足迹…</p>}
    <div ref={mapContainer} className={styles.mapLayout}>
      <Paper component="section" variant="outlined" className={styles.mapCard} aria-label="世界足迹">
        <WorldMap countries={data?.countries || []} cities={data?.cities || []} selection={countrySelection} onSelect={select} />
        {data && data.summary.trip_count > 0 && !data.cities.length && <div className={styles.mapEmpty}>
          <p>世界很大，第一段回忆从这里开始。</p><span className={styles.mapEmptyNote}>只有已到访且计入足迹的停留，才会点亮地图。</span>
          <Button component={Link} endIcon={<ArrowForwardIcon />} to="/trips">为已有旅程补充停留</Button>
        </div>}
      </Paper>
      {selection && <FootprintDetails selection={countrySelection ?? selection} container={mapContainer} onClose={close} />}
    </div>
    <section className={styles.recent} aria-label="最近旅程">
      <header><h2>最近旅程</h2><Button component={Link} endIcon={<ArrowForwardIcon />} to="/trips">查看全部</Button></header>
      {tripError ? <Alert severity="error">{tripError}<div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重试最近旅程</Button></div></Alert>
        : trips === null ? <p role="status">正在翻看最近旅程…</p>
        : trips.length ? <div className={styles.recentGrid}>{trips.map((trip) => <Card className={styles.recentCard} variant="outlined" key={trip.id}>
          <CardActionArea component={Link} className={styles.recentLink} to={`/trips/${trip.id}`}>
            <img src={trip.cover_url || '/art/v3/sealed-envelope.webp'} alt="" />
            <h3>{trip.name}</h3><p>{dateRange(trip.start_date, trip.end_date)}</p>
            <p>{trip.city_names.join(' · ') || '尚未添加路线'}</p>
            {trip.memory && <p className={styles.tripMemory}>{trip.memory}</p>}
          </CardActionArea>
        </Card>)}</div> : <Paper variant="outlined" className={styles.emptyRecent}>
          <h3>为每一段旅程，留一页位置</h3><p>填写名称和日期，即可开始记录。</p>
          <Button component={Link} variant="outlined" startIcon={<AddIcon />} to="/trips?new=1">创建第一段旅程</Button>
        </Paper>}
    </section>
  </>
}
