import { useState } from 'react'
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
  return <details className={styles.placeList}>
    <summary>按名称查看足迹 · {data.summary.country_count} 个国家／地区，{data.summary.city_count} 座城市</summary>
    <div className={styles.listTools}><div role="group" aria-label="足迹文字列表类型"><button aria-pressed={mode === 'country'} onClick={() => { setMode('country'); setLimit(30) }}>国家／地区</button><button aria-pressed={mode === 'city'} onClick={() => { setMode('city'); setLimit(30) }}>城市</button></div><label>搜索足迹<input value={query} onChange={(event) => { setQuery(event.target.value); setLimit(30) }} placeholder="名称、别名、国家或地区" /></label></div>
    <div className={styles.placeButtons}>{mode === 'country' ? countries.slice(0, limit).map((country) => <button key={country.code} aria-pressed={selection?.kind === 'country' && selection.id === country.code} onClick={() => onSelect({ kind: 'country', id: country.code })}><strong>{countryName(country.code, country.name)}</strong><small>{country.city_count} 座城市 · {country.stay_days} 天</small></button>) : cities.slice(0, limit).map((city) => <button key={city.id} aria-pressed={selection?.kind === 'city' && selection.id === String(city.id)} onClick={() => onSelect({ kind: 'city', id: String(city.id) })}><strong>{city.name}</strong><small>{countryName(city.country_code, city.country_name)} · {city.region || '未注明地区'}</small></button>)}</div>
    {!count && <p className={styles.listEmpty}>{query ? '没有匹配的足迹，试试其他名称。' : '还没有有效到访，先为旅程添加停留城市。'}</p>}
    {count > limit && <button className={styles.loadMore} onClick={() => setLimit((value) => value + 30)}>再显示 30 项</button>}
  </details>
}
