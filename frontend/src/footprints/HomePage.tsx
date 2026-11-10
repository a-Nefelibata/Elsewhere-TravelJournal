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
import { PlaceList } from './PlaceList'
import { selectedParams, selectionFromParams } from './rules'
import type { Footprints, Selection } from './types'
import styles from './Footprints.module.css'

export function HomePage() {
  const [params, setParams] = useSearchParams()
  const selection = selectionFromParams(params)
  const [data, setData] = useState<Footprints | null>(null)
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [error, setError] = useState('')
  const [tripError, setTripError] = useState('')
  const [retry, setRetry] = useState(0)
  const trigger = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setTripError(''); setData(null); setTrips(null)
    api<Footprints>('/footprints', { signal: controller.signal }).then(setData).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    api<Page<Trip>>('/trips?limit=3', { signal: controller.signal }).then((page) => setTrips(page.items)).catch((failure) => { if (!controller.signal.aborted) setTripError(failure.message) })
    return () => controller.abort()
  }, [retry])
  const select = (value: Selection) => {
    const active = document.activeElement as HTMLElement | null
    if (!active?.closest('[aria-label="足迹详情"]')) trigger.current = active
    setParams(selectedParams(value))
  }
  const close = () => { setParams({}); trigger.current?.focus() }
  return <>
    <section className={styles.summary} aria-label="旅行足迹摘要">
      <div><strong>{data?.summary.country_count ?? '—'}</strong><span>去过的国家／地区</span></div><div><strong>{data?.summary.city_count ?? '—'}</strong><span>到访城市</span></div><div><strong>{data?.summary.trip_count ?? '—'}</strong><span>段旅程</span></div>
    </section>
    {error && <Alert severity="error" sx={{ mb: 2 }}>
      足迹读取失败：{error}
      <div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重新读取足迹</Button></div>
    </Alert>}
    {!data && !error && <p role="status" className={styles.loading}>正在整理你的真实足迹…</p>}
    <div className={`${styles.mapLayout} ${selection ? styles.withDetail : ''}`}>
      <Paper component="section" variant="outlined" className={styles.mapCard} aria-label="世界足迹">
        <WorldMap countries={data?.countries || []} cities={data?.cities || []} selection={selection} onSelect={select} />
        {data && !data.cities.length && <div className={styles.mapEmpty}>
          <p>世界很大，第一段回忆从这里开始。</p><span className={styles.mapEmptyNote}>只有已到访且计入足迹的停留，才会点亮地图。</span>
          <Button component={Link} variant="outlined" startIcon={<AddIcon />} to="/trips?new=1">{data.summary.trip_count ? '新建旅程' : '创建第一段旅程'}</Button>
          {data.summary.trip_count > 0 && <Button component={Link} endIcon={<ArrowForwardIcon />} to="/trips">为已有旅程补充停留</Button>}
        </div>}
      </Paper>
      {selection && <FootprintDetails selection={selection} onSelect={select} onClose={close} />}
    </div>
    {data && <PlaceList data={data} selection={selection} onSelect={select} />}
    <section className={styles.recent} aria-label="最近旅程">
      <header><h2>最近旅程</h2><Button component={Link} endIcon={<ArrowForwardIcon />} to="/trips">查看全部</Button></header>
      {tripError ? <Alert severity="error">{tripError}<div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重试最近旅程</Button></div></Alert>
        : trips === null ? <p role="status">正在翻看最近旅程…</p>
        : trips.length ? <div className={styles.recentGrid}>{trips.map((trip) => <Card className={styles.recentCard} variant="outlined" key={trip.id}>
          <CardActionArea component={Link} className={styles.recentLink} to={`/trips/${trip.id}`}>
            {trip.cover_url && <img src={trip.cover_url} alt={`${trip.name}的封面`} />}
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
