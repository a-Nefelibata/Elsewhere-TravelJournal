import { useEffect, useRef, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import ListItemButton from '@mui/material/ListItemButton'
import Paper from '@mui/material/Paper'
import ArrowOutwardIcon from '@mui/icons-material/ArrowOutward'
import CloseIcon from '@mui/icons-material/Close'
import StarIcon from '@mui/icons-material/Star'
import { api } from '../api'
import { countryName, dateRange } from '../trips/rules'
import type { FootprintDetail, Selection } from './types'
import styles from './Footprints.module.css'

export function FootprintDetails({ selection, onSelect, onClose }: { selection: Selection; onSelect: (value: Selection) => void; onClose: () => void }) {
  const [data, setData] = useState<FootprintDetail | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [visitLimit, setVisitLimit] = useState(10)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    setData(null); setError(''); setVisitLimit(10)
    api<FootprintDetail>(`/footprints/${selection.kind === 'country' ? 'countries' : 'cities'}/${selection.id}`, { signal: controller.signal })
      .then(setData).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [selection.kind, selection.id, retry])
  useEffect(() => { close.current?.focus() }, [selection.kind, selection.id])
  const place = selection.kind === 'country' ? data?.country : data?.city
  const name = data?.country ? countryName(data.country.code, data.country.name) : data?.city?.name
  return <Paper component="aside" variant="outlined" className={styles.detailPanel} aria-label="足迹详情" onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }}>
    <header className={styles.detailHeader}><span>{selection.kind === 'country' ? '国家／地区' : '城市'}足迹</span>
      <IconButton ref={close} size="small" aria-label="关闭足迹详情" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
    </header>
    {error ? <Alert severity="error">{error}<div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重试详情</Button></div></Alert> : !data || !place ? <p role="status">正在读取足迹详情…</p> : <>
      <h2>{name}</h2>
      {data.city && <p className={styles.cityRegion}><Link component="button" type="button" onClick={() => onSelect({ kind: 'country', id: data.city!.country_code })}>{countryName(data.city.country_code, data.city.country_name)}</Link>{data.city.region && ` · ${data.city.region}`}</p>}
      <div className={styles.detailCounts}><span><strong>{place.stay_days}</strong> 停留天数</span><span><strong>{place.trip_count}</strong> 相关旅程</span><span><strong>{place.visit_count}</strong> 到访记录</span></div>
      <p className={styles.countNote}>停留首尾均计入，重叠日期只计算一次；仅含已到访且计入足迹的记录。</p>
      {data.country && <section><h3>到访城市 · {data.cities?.length || 0}</h3>
        <div className={styles.detailCities}>{data.cities?.map((city) => <ListItemButton component="button" key={city.id} className={styles.detailCity}
          onClick={() => onSelect({ kind: 'city', id: String(city.id) })}>{city.name}<small>{city.stay_days} 天 · {city.trip_count} 段旅程</small></ListItemButton>)}</div>
      </section>}
      {!data.visits.length && <p className={styles.detailEmpty}>这里还没有计入足迹的到访记录。添加已到访的停留后，会显示在这里。</p>}
      {data.visits.length > 0 && <section><h3>到访记录</h3><ol className={styles.visitList}>{data.visits.slice(0, visitLimit).map((visit) => <li key={visit.id}>
        <Link component="button" type="button" onClick={() => onSelect({ kind: 'city', id: String(visit.city_id) })}>{visit.city.name}</Link>
        <time>{dateRange(visit.start_date, visit.end_date)}</time>
        <Link component={RouterLink} to={`/trips/${visit.trip_id}`}>{visit.trip.name} <ArrowOutwardIcon sx={{ fontSize: 14, verticalAlign: 'middle' }} /></Link>
      </li>)}</ol>{data.visits.length > visitLimit && <Button variant="outlined" sx={{ mt: 1 }} onClick={() => setVisitLimit((value) => value + 10)}>再显示 10 条到访</Button>}</section>}
      {data.trips.length > 0 && <section><h3>相关旅程</h3><ul className={styles.relatedLinks}>{data.trips.map((trip) => <li key={trip.id}><Link component={RouterLink} to={`/trips/${trip.id}`}>{trip.name}<small>{dateRange(trip.start_date, trip.end_date)}</small></Link></li>)}</ul></section>}
      {data.diaries.length > 0 && <section><h3>关联日记</h3><ul className={styles.relatedLinks}>{data.diaries.map((diary) => <li key={diary.id}><Link component={RouterLink} to={`/trips/${diary.trip_id}/diaries/${diary.id}`}>{diary.title || '未命名日记'}{diary.starred && <StarIcon titleAccess="星标" sx={{ fontSize: 16, verticalAlign: 'middle', ml: 0.5, color: '#a76d77' }} />}<small>{dateRange(diary.start_date, diary.end_date)}</small></Link></li>)}</ul></section>}
    </>}
  </Paper>
}
