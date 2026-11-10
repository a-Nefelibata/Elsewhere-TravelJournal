import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import ListItemButton from '@mui/material/ListItemButton'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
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
  return <FormDialog material title={stay ? '编辑停留' : '添加停留'} dirty={dirty} onClose={onClose} onNavigateAway={onClose} onSaved={onSaved}
    onSave={() => {
      if (!selected) return Promise.reject(new Error('请先选择一个城市。'))
      return api<Stay>(stay ? `/stays/${stay.id}` : `/trips/${trip.id}/stays`, { method: stay ? 'PUT' : 'POST', body: JSON.stringify(form) })
    }}>
    <TextField label="搜索城市" value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0) }}
      placeholder="输入中文、英文或别名" slotProps={{ htmlInput: { 'data-dialog-autofocus': '' } }} />
    <TextField label="筛选国家／地区" select value={country} onChange={(event) => { setCountry(event.target.value); setOffset(0) }}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
      <option value="">全部国家／地区</option>
      {countries.map((item) => <option key={item.code} value={item.code}>{countryName(item.code, item.name)}</option>)}
    </TextField>
    {countryError && <Alert severity="error" action={<Button color="error" onClick={() => { setCountryError(''); setRetry((value) => value + 1) }}>重试</Button>}>{countryError}</Alert>}
    <Paper component="section" variant="outlined" className={styles.searchResults} aria-label="城市搜索结果" aria-busy={loading}>
      {loading ? <p role="status">搜索中…</p> : searchError
        ? <Alert severity="error" action={<Button color="error" onClick={() => setRetry((value) => value + 1)}>重试</Button>}>{searchError}</Alert>
        : result.items.length ? result.items.map((city) => <ListItemButton component="button" type="button" key={city.id}
          selected={selected?.id === city.id} aria-pressed={selected?.id === city.id} onClick={() => selectCity(city)}>
          <strong>{city.name}</strong><span>{countryName(city.country_code, city.country_name)} · {city.region || '未注明地区'}</span>
        </ListItemButton>) : <p>没有找到城市，可以手动补充。</p>}
    </Paper>
    {!loading && !searchError && result.total > result.limit && <div className={styles.pagination}>
      <Button variant="outlined" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>上一页</Button>
      <span>{offset + 1}–{Math.min(offset + 20, result.total)} / {result.total}</span>
      <Button variant="outlined" disabled={offset + 20 >= result.total} onClick={() => setOffset(offset + 20)}>下一页</Button>
    </div>}
    <Button variant="outlined" disabled={!countries.length} onClick={() => setAddingCity(true)}>没有找到？补充城市</Button>
    {selected && <Paper variant="outlined" className={styles.notice}><strong>已选择：{selected.name}</strong><p>{countryName(selected.country_code, selected.country_name)} · {selected.region || '未注明地区'}</p><p>纬度 {selected.latitude} · 经度 {selected.longitude}</p></Paper>}
    <div className={styles.twoColumns}>
      <TextField label="到达日期" type="date" required fullWidth value={form.start_date} slotProps={{ inputLabel: { shrink: true } }}
        onChange={(event) => setForm((current) => ({ ...current, start_date: event.target.value, status: statusTouched ? current.status : initialStatus(event.target.value, today) }))} />
      <TextField label="离开日期" type="date" required fullWidth value={form.end_date} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: form.start_date } }}
        onChange={(event) => setForm((current) => ({ ...current, end_date: event.target.value }))} />
    </div>
    <TextField label="到访状态" select value={form.status} slotProps={{ select: { native: true } }}
      onChange={(event) => { setStatusTouched(true); setForm((current) => ({ ...current, status: event.target.value as StayInput['status'] })) }}>
      <option value="pending">待到访</option><option value="visited">已到访</option>
    </TextField>
    <FormControlLabel label="计入旅行足迹" control={<Checkbox checked={form.include_in_footprint}
      onChange={(event) => setForm((current) => ({ ...current, include_in_footprint: event.target.checked }))} />} />
    <p className={styles.muted}>只有“已到访”且勾选“计入旅行足迹”才会统计；转机或纯经过可取消勾选。待到访不会随日期自动改变。</p>
  </FormDialog>
}
