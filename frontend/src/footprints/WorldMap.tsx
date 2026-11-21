import { useEffect, useRef, useState } from 'react'
import { ComposableMap, Geographies, Geography, Graticule, Marker, ZoomableGroup } from 'react-simple-maps'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import type { FeatureCollection } from 'geojson'
import { paperLabelPosition } from './rules'
import { countryName } from '../trips/rules'
import type { FootprintCity, FootprintCountry, Selection } from './types'
import styles from './Footprints.module.css'

export function WorldMap({ countries, cities, selection, onSelect }: { countries: FootprintCountry[]; cities: FootprintCity[]; selection: Selection | null; onSelect: (selection: Selection) => void }) {
  const [map, setMap] = useState<FeatureCollection | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [position, setPosition] = useState<{ coordinates: [number, number]; zoom: number }>({ coordinates: [0, 15], zoom: 1 })
  const [hover, setHover] = useState<{ name: string; cities: string; days: number; trips: number; x: number; y: number } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const visited = new Map(countries.map((country) => [country.code, country]))
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    fetch('/data/world.geojson', { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error('本地地图读取失败，请重试。')
      return response.json()
    }).then(setMap).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [retry])
  useEffect(() => {
    if (selection?.kind === 'city') {
      const city = cities.find((city) => city.id === Number(selection.id))
      if (city) setPosition({ coordinates: [city.longitude, city.latitude], zoom: 4 })
    }
  }, [selection?.kind, selection?.id, cities])
  const showLabel = (event: React.MouseEvent<SVGElement>, name: string, cities: string, days: number, trips: number) => {
    const rect = root.current!.getBoundingClientRect()
    setHover({ name, cities, days, trips, ...paperLabelPosition(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height) })
  }
  useEffect(() => {
    if (!selection) return
    const timer = setTimeout(() => setHover(null), 160)
    return () => clearTimeout(timer)
  }, [selection?.kind, selection?.id])
  const keyboard = (event: React.KeyboardEvent, target: Selection) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(target) } }
  return <div ref={root} className={styles.worldMap}>
    <div className={styles.mapHeading}><div className={styles.mapControls}>
      <IconButton color="primary" size="small" aria-label="放大足迹地图" onClick={() => setPosition((value) => ({ ...value, zoom: Math.min(10, value.zoom * 1.5) }))}><AddIcon fontSize="small" /></IconButton>
      <IconButton color="primary" size="small" aria-label="缩小足迹地图" onClick={() => setPosition((value) => ({ ...value, zoom: Math.max(1, value.zoom / 1.5) }))}><RemoveIcon fontSize="small" /></IconButton>
      <Button className={position.zoom === 1 && Math.abs(position.coordinates[0]) < .01 && Math.abs(position.coordinates[1] - 15) < .01 ? styles.resetAtOrigin : undefined} variant="outlined" size="small" onClick={() => { setPosition({ coordinates: [0, 15], zoom: 1 }); setHover(null) }}>全图</Button>
    </div></div>
    {error ? <Alert severity="error">{error}<div><Button color="error" onClick={() => setRetry((value) => value + 1)}>重试地图</Button></div></Alert> : !map ? <p className={styles.mapLoading} role="status">正在读取本地世界地图…</p> : <ComposableMap width={800} height={330} projection="geoEqualEarth" projectionConfig={{ scale: 138 }} aria-label="世界足迹地图">
      <ZoomableGroup center={position.coordinates} zoom={position.zoom} minZoom={1} maxZoom={10} onMoveStart={() => setHover(null)} onMoveEnd={({ coordinates, zoom }) => setPosition({ coordinates: coordinates as [number, number], zoom: zoom ?? position.zoom })}>
        <Graticule stroke="#637c75" strokeWidth={0.35 / position.zoom} opacity={0.28} step={[30, 30]} />
        <Geographies geography={map}>{({ geographies }) => geographies.map((geo) => {
          const code = geo.properties?.country_code as string | null
          const country = code ? visited.get(code) : undefined
          const active = selection?.kind === 'country' && selection.id === code
          const name = code ? countryName(code, geo.properties?.name || code) : geo.properties?.name || '未命名地区'
          const target: Selection = { kind: 'country', id: code || '' }
          return <Geography key={geo.rsmKey} geography={geo} role={code ? 'button' : undefined} tabIndex={code ? 0 : -1} aria-label={code ? `查看国家：${name}，${country ? '已到访' : '未到访'}` : undefined}
            className={`${styles.country} ${country ? styles.visitedCountry : ''}`} fill={active ? '#667555' : country ? '#aaa982' : '#f3e7d2'} stroke={active ? '#5f6146' : '#9a967b'} strokeWidth={(active ? 1.5 : .45) / position.zoom}
            onClick={() => { if (code) { onSelect(target) } }} onKeyDown={(event) => { if (code) keyboard(event, target) }}
            onMouseEnter={(event) => showLabel(event, name, country?.cities.map((city) => city.name).join(' · ') || '尚无有效到访', country?.stay_days || 0, country?.trip_count || 0)} onMouseLeave={() => { if (!selection) setHover(null) }}></Geography>
        })}</Geographies>
        {cities.map((city) => <Marker key={city.id} coordinates={[city.longitude, city.latitude]} role="button" tabIndex={0} aria-label={`查看城市：${city.name}，${countryName(city.country_code, city.country_name)}`} onMouseEnter={(event) => showLabel(event, city.name, countryName(city.country_code, city.country_name), city.stay_days, city.trip_count)} onMouseLeave={() => { if (!selection) setHover(null) }} onClick={() => { onSelect({ kind: 'city', id: String(city.id) }) }} onKeyDown={(event) => keyboard(event, { kind: 'city', id: String(city.id) })}>
          <title>{city.name} · {city.visit_count} 次到访 · {city.stay_days} 天</title><circle r={(selection?.kind === 'city' && selection.id === String(city.id) ? 6 : 4) / position.zoom} fill="#c98e95" stroke="#FFFBF3" strokeWidth={1 / position.zoom} />
        </Marker>)}
      </ZoomableGroup>
    </ComposableMap>}
    {hover && <Paper variant="outlined" className={`${styles.mapTooltip} ${selection ? styles.labelLeaving : ''}`} style={{ left: hover.x, top: hover.y }} role="tooltip"><strong>{hover.name}</strong><p>{hover.cities}</p><small>{hover.trips} 段旅程 · 停留 {hover.days} 天</small></Paper>}
    <div className={styles.mapLegend}><span><i />已到访国家／地区</span><span><i className={styles.cityDot} />城市</span><small>拖动移动 · 滚轮或按钮缩放</small></div>
    <small className={styles.attribution}>地图：Natural Earth · 城市目录：GeoNames，CC BY 4.0。</small>
  </div>
}
