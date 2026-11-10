import { useState } from 'react'
import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Button from '@mui/material/Button'
import ListItemButton from '@mui/material/ListItemButton'
import TextField from '@mui/material/TextField'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { countryName } from '../trips/rules'
import type { Footprints, Selection } from './types'
import { filterPlaces } from './rules'
import styles from './Footprints.module.css'

export function PlaceList({ data, selection, onSelect }: { data: Footprints; selection: Selection | null; onSelect: (value: Selection) => void }) {
  const [mode, setMode] = useState<'country' | 'city'>('country')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(30)
  const countries = filterPlaces(data.countries, query)
  const cities = filterPlaces(data.cities, query)
  const count = mode === 'country' ? countries.length : cities.length
  return <Accordion disableGutters variant="outlined" className={styles.placeList}>
    <AccordionSummary expandIcon={<ExpandMoreIcon />} id="footprint-list-summary" aria-controls="footprint-list">
      按名称查看足迹 · {data.summary.country_count} 个国家／地区，{data.summary.city_count} 座城市
    </AccordionSummary>
    <AccordionDetails>
      <div className={styles.listTools}>
        <div className={styles.listModes} role="group" aria-label="足迹文字列表类型">
          <Button variant={mode === 'country' ? 'contained' : 'outlined'} aria-pressed={mode === 'country'} onClick={() => { setMode('country'); setLimit(30) }}>国家／地区</Button>
          <Button variant={mode === 'city' ? 'contained' : 'outlined'} aria-pressed={mode === 'city'} onClick={() => { setMode('city'); setLimit(30) }}>城市</Button>
        </div>
        <TextField size="small" label="搜索足迹" className={styles.searchField} value={query} placeholder="名称、别名、国家或地区"
          onChange={(event) => { setQuery(event.target.value); setLimit(30) }} />
      </div>
      <div className={styles.placeButtons}>{mode === 'country'
        ? countries.slice(0, limit).map((country) => <ListItemButton component="button" key={country.code} className={styles.placeButton}
          aria-pressed={selection?.kind === 'country' && selection.id === country.code} onClick={() => onSelect({ kind: 'country', id: country.code })}>
          <strong>{countryName(country.code, country.name)}</strong><small>{country.city_count} 座城市 · {country.stay_days} 天</small>
        </ListItemButton>)
        : cities.slice(0, limit).map((city) => <ListItemButton component="button" key={city.id} className={styles.placeButton}
          aria-pressed={selection?.kind === 'city' && selection.id === String(city.id)} onClick={() => onSelect({ kind: 'city', id: String(city.id) })}>
          <strong>{city.name}</strong><small>{countryName(city.country_code, city.country_name)} · {city.region || '未注明地区'}</small>
        </ListItemButton>)}</div>
      {!count && <p className={styles.listEmpty}>{query ? '没有匹配的足迹，试试其他名称。' : '还没有有效到访，先为旅程添加停留城市。'}</p>}
      {count > limit && <Button variant="outlined" sx={{ mt: 2 }} onClick={() => setLimit((value) => value + 30)}>再显示 30 项</Button>}
    </AccordionDetails>
  </Accordion>
}
