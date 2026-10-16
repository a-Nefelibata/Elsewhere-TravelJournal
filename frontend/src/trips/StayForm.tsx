import { useEffect, useState } from 'react'
import { api } from '../api'
import { FormDialog } from '../components/Dialog'
import { countryName, initialStatus, snapshot } from './rules'
import { CityForm } from './CityForm'
import type { City, Country, Page, Stay, StayInput, Trip } from './types'
import styles from './Trips.module.css'

export function StayForm({ trip, stay, today, onClose, onSaved }: { trip: Trip; stay?: Stay; today: string; onClose: () => void; onSaved: (stay: Stay) => void }) {
  const [form, setForm] = useState<StayInput>(() => ({ city_id: stay?.city_id ?? 0, start_date: stay?.start_date ?? trip.start_date, end_date: stay?.end_date ?? trip.start_date, status: stay?.status ?? initialStatus(trip.start_date, today), include_in_footprint: stay?.include_in_footprint ?? true }))
  const [initial] = useState(() => snapshot(form))
  const [selected, setSelected] = useState<City | null>(stay?.city ?? null)
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('')
  const [countries, setCountries] = useState<Country[]>([])
  const [countryError, setCountryError] = useState('')
  const [result, setResult] = useState<Page<City>>({ items: [], total: 0, offset: 0, limit: 20 })
  const [offset, setOffset] = useState(0)
  const [searchError, setSearchError] = useState('')
  const [loading, setLoading] = useState(false)
  const [retry, setRetry] = useState(0)
  const [addingCity, setAddingCity] = useState(false)
  const [statusTouched, setStatusTouched] = useState(Boolean(stay))

  useEffect(() => {
    const controller = new AbortController()
    api<Country[]>('/countries', { signal: controller.signal }).then(setCountries).catch((error) => { if (!controller.signal.aborted) setCountryError(error.message) })
    return () => controller.abort()
  }, [retry])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setSearchError('')
    const timer = window.setTimeout(() => {
      api<Page<City>>(`/cities?q=${encodeURIComponent(query)}${country ? `&country_code=${country}` : ''}&offset=${offset}&limit=20`, { signal: controller.signal })
        .then(setResult).catch((error) => { if (!controller.signal.aborted) setSearchError(error.message) })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [query, country, offset, retry])
  const selectCity = (city: City) => { setSelected(city); setForm((current) => ({ ...current, city_id: city.id })); setAddingCity(false) }
  const dirty = snapshot(form) !== initial
  if (addingCity) return <CityForm countries={countries} name={query} country={country} priorDirty={dirty} onClose={() => setAddingCity(false)} onNavigateAway={onClose} onSaved={selectCity} />
  return <FormDialog title={stay ? '编辑停留' : '添加停留'} dirty={dirty} onClose={onClose} onNavigateAway={onClose} onSaved={onSaved}
    onSave={() => {
      if (!selected) return Promise.reject(new Error('请先选择一个城市。'))
      return api<Stay>(stay ? `/stays/${stay.id}` : `/trips/${trip.id}/stays`, { method: stay ? 'PUT' : 'POST', body: JSON.stringify(form) })
    }}>
    <label>搜索城市<input autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0) }} placeholder="输入中文、英文或别名" /></label>
    <label>筛选国家／地区<select value={country} onChange={(event) => { setCountry(event.target.value); setOffset(0) }}><option value="">全部国家／地区</option>{countries.map((item) => <option key={item.code} value={item.code}>{countryName(item.code, item.name)}</option>)}</select></label>
    {countryError && <p className={styles.error} role="alert">{countryError}<button type="button" onClick={() => { setCountryError(''); setRetry((value) => value + 1) }}>重试</button></p>}
    <div className={styles.searchResults} aria-label="城市搜索结果" aria-busy={loading}>
      {loading ? <p>搜索中…</p> : searchError ? <p className={styles.error} role="alert">{searchError}<button type="button" onClick={() => setRetry((value) => value + 1)}>重试</button></p> : result.items.length ? result.items.map((city) => <button key={city.id} type="button" className={selected?.id === city.id ? styles.selectedCity : ''} onClick={() => selectCity(city)}><strong>{city.name}</strong><span>{countryName(city.country_code, city.country_name)} · {city.region || '未注明地区'}</span></button>) : <p>没有找到城市，可以手动补充。</p>}
    </div>
    {!loading && !searchError && result.total > result.limit && <div className={styles.pagination}><button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>上一页</button><span>{offset + 1}–{Math.min(offset + 20, result.total)} / {result.total}</span><button type="button" disabled={offset + 20 >= result.total} onClick={() => setOffset(offset + 20)}>下一页</button></div>}
    <button type="button" disabled={!countries.length} onClick={() => setAddingCity(true)}>没有找到？补充城市</button>
    {selected && <div className={styles.notice}><strong>已选择：{selected.name}</strong><p>{countryName(selected.country_code, selected.country_name)} · {selected.region || '未注明地区'}</p><p>纬度 {selected.latitude} · 经度 {selected.longitude}</p></div>}
    <div className={styles.twoColumns}>
      <label>到达日期<input type="date" required value={form.start_date} onChange={(event) => setForm((current) => ({ ...current, start_date: event.target.value, status: statusTouched ? current.status : initialStatus(event.target.value, today) }))} /></label>
      <label>离开日期<input type="date" required min={form.start_date} value={form.end_date} onChange={(event) => setForm((current) => ({ ...current, end_date: event.target.value }))} /></label>
    </div>
    <label>到访状态<select value={form.status} onChange={(event) => { setStatusTouched(true); setForm((current) => ({ ...current, status: event.target.value as StayInput['status'] })) }}><option value="pending">待到访</option><option value="visited">已到访</option></select></label>
    <label className={styles.check}><input type="checkbox" checked={form.include_in_footprint} onChange={(event) => setForm((current) => ({ ...current, include_in_footprint: event.target.checked }))} />计入旅行足迹</label>
    <p className={styles.muted}>只有“已到访”且勾选“计入旅行足迹”才会统计；转机或纯经过可取消勾选。待到访不会随日期自动改变。</p>
  </FormDialog>
}
