import { useEffect, useState } from 'react'
import { ComposableMap, Geographies, Geography, Line, Marker, ZoomableGroup } from 'react-simple-maps'
import type { FeatureCollection } from 'geojson'
import type { Stay } from './types'
import styles from './Trips.module.css'

export function RouteMap({ stays, selected, onSelect }: { stays: Stay[]; selected: number | null; onSelect: (stay: Stay) => void }) {
  const [map, setMap] = useState<FeatureCollection | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [position, setPosition] = useState<{ coordinates: [number, number]; zoom: number }>({ coordinates: [0, 20], zoom: 1 })
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    fetch('/data/world.geojson', { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error('地图文件加载失败，请重试。')
      return response.json()
    }).then(setMap).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [attempt])
  useEffect(() => {
    const stay = stays.find((item) => item.id === selected)
    if (stay) setPosition({ coordinates: [stay.city.longitude, stay.city.latitude], zoom: 4 })
  }, [selected, stays])
  return <section className={styles.map} aria-label="旅程路线地图">
    <div className={styles.sectionTitle}><h2>旅程路线</h2><div className={styles.mapControls}><button aria-label="放大地图" onClick={() => setPosition((value) => ({ ...value, zoom: Math.min(8, value.zoom * 1.5) }))}>＋</button><button aria-label="缩小地图" onClick={() => setPosition((value) => ({ ...value, zoom: Math.max(1, value.zoom / 1.5) }))}>−</button><button onClick={() => setPosition({ coordinates: [0, 20], zoom: 1 })}>全图</button></div></div>
    {error ? <p className={styles.error} role="alert">{error}<button onClick={() => setAttempt((value) => value + 1)}>重试</button></p> : !map ? <p>正在读取本地地图…</p> : <ComposableMap width={800} height={400} projection="geoEqualEarth" projectionConfig={{ scale: 145 }} aria-label="城市停留位置与连接路线">
      <ZoomableGroup center={position.coordinates} zoom={position.zoom} minZoom={1} maxZoom={8} onMoveEnd={({ coordinates, zoom }) => setPosition({ coordinates: coordinates as [number, number], zoom: zoom ?? position.zoom })}>
        <Geographies geography={map}>{({ geographies }) => geographies.map((geo) => <Geography key={geo.rsmKey} geography={geo} fill="#E3DDCF" stroke="#FFFBF3" strokeWidth={0.4} />)}</Geographies>
        {stays.slice(1).map((stay, index) => <Line key={`line-${stay.id}`} from={[stays[index].city.longitude, stays[index].city.latitude]} to={[stay.city.longitude, stay.city.latitude]} stroke={stay.footprint_active && stays[index].footprint_active ? '#74866C' : '#B7AEA0'} strokeWidth={1.5 / position.zoom} strokeDasharray={stay.footprint_active ? undefined : '3 2'} />)}
        {stays.map((stay, index) => <Marker key={stay.id} coordinates={[stay.city.longitude, stay.city.latitude]} role="button" tabIndex={0} aria-label={`${stay.city.name}，${stay.start_date}，${stay.status === 'pending' ? '待到访' : stay.footprint_active ? '计入足迹' : '不计入足迹'}`} onClick={() => onSelect(stay)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(stay) } }}>
          <title>{stay.city.name} · {stay.start_date} — {stay.end_date}</title><circle r={(selected === stay.id ? 6 : 4) / position.zoom} fill={stay.footprint_active ? '#74866C' : '#B7AEA0'} stroke={selected === stay.id ? '#433F38' : '#FFFBF3'} strokeWidth={1 / position.zoom} />
          <text y={-9 / position.zoom} textAnchor="middle" fontSize={10 / position.zoom} fill="#433F38">{index + 1}. {stay.city.name}</text>
        </Marker>)}
      </ZoomableGroup>
    </ComposableMap>}
    <p className={styles.muted}>绿色：已到访且计入足迹 · 淡色：待到访或不计入足迹。拖动移动，滚轮或按钮缩放；可从下方列表选择城市。</p>
    <small className={styles.attribution}>地图：Natural Earth · 城市目录：GeoNames，CC BY 4.0</small>
  </section>
}
