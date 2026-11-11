import { useEffect, useId, useState, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import Modal from '@mui/material/Modal'
import Paper from '@mui/material/Paper'
import ArrowOutwardIcon from '@mui/icons-material/ArrowOutward'
import CloseIcon from '@mui/icons-material/Close'
import { api } from '../api'
import { countryName, dateRange } from '../trips/rules'
import type { FootprintDetail, Selection } from './types'
import styles from './Footprints.module.css'

export function FootprintDetails({ selection, container, onClose }: {
  selection: Selection; container: RefObject<HTMLDivElement>; onClose: () => void
}) {
  const [data, setData] = useState<FootprintDetail | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const heading = useId()
  useEffect(() => {
    const controller = new AbortController()
    setData(null); setError('')
    async function load() {
      // Older statistics and ranking links can still identify a city.
      const code = selection.kind === 'country' ? selection.id
        : (await api<FootprintDetail>(`/footprints/cities/${selection.id}`, { signal: controller.signal })).city?.country_code
      if (!code) throw new Error('没有找到这座城市所属的国家／地区。')
      const result = await api<FootprintDetail>(`/footprints/countries/${code}`, { signal: controller.signal })
      if (!controller.signal.aborted) setData(result)
    }
    load().catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [selection.kind, selection.id, retry])
  const country = data?.country
  return <Modal open container={() => container.current!} disableScrollLock onClose={onClose}
    className={styles.mapModal} slotProps={{ backdrop: { className: styles.mapBackdrop } }}>
    <Paper className={styles.detailPanel} variant="outlined" role="dialog" aria-modal="true" aria-labelledby={heading} tabIndex={-1}>
      <header className={styles.detailHeader}>
        <div><p>国家足迹</p><h2 id={heading}>{country ? countryName(country.code, country.name) : '足迹详情'}</h2></div>
        <IconButton aria-label="关闭足迹详情" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
      </header>
      <div className={styles.detailContent}>
        {error ? <Alert severity="error">{error}<div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重试详情</Button></div></Alert>
          : !data || !country ? <p role="status">正在读取足迹详情…</p> : <>
            <div className={styles.detailCounts}>
              <span><strong>{country.stay_days}</strong>停留天数</span>
              <span><strong>{country.trip_count}</strong>相关旅程</span>
              <span><strong>{country.city_count}</strong>到访城市</span>
            </div>
            <section aria-label="相关旅程"><h3>相关旅程</h3>
              <div className={styles.relatedTrips}>{data.trips.map((trip) => <Button component={Link} variant="outlined" key={trip.id}
                to={`/trips/${trip.id}`} className={styles.tripButton} endIcon={<ArrowOutwardIcon fontSize="small" />}>
                <span className={styles.tripButtonText}><span>{trip.name}</span><small>{dateRange(trip.start_date, trip.end_date)}</small></span>
              </Button>)}</div>
              {!data.trips.length && <p className={styles.detailEmpty}>这里还没有相关旅程。</p>}
            </section>
            <section aria-label="到访城市"><h3>到访城市</h3>
              <div className={styles.detailCities}>{data.cities?.map((city) => <Chip key={city.id} variant="outlined"
                label={`${city.name} · ${city.stay_days} 天 · ${city.trip_count} 段旅程`} />)}</div>
              {!data.cities?.length && <p className={styles.detailEmpty}>这里还没有计入足迹的到访城市。</p>}
            </section>
          </>}
      </div>
    </Paper>
  </Modal>
}
