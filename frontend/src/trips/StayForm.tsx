import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Switch from '@mui/material/Switch'
import MenuItem from '@mui/material/MenuItem'
import FormControlLabel from '@mui/material/FormControlLabel'
import Autocomplete from '@mui/material/Autocomplete'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import { api } from '../api'
import { DeleteDialog, FormDialog } from '../components/Dialog'
import { DateInput } from '../components/DateInput'
import { STAY_COLORS, type StayColor } from './stayColors'
import { countryName, initialStatus, snapshot } from './rules'
import { CityForm } from './CityForm'
import type { City, Country, Page, Stay, StayInput, Trip } from './types'
import styles from './Trips.module.css'

export function StayForm({ trip, stay, today, onClose, onSaved, onDelete }: { trip: Trip; stay?: Stay; today: string; onClose: () => void; onSaved: (stay: Stay) => void; onDelete?: () => Promise<void> }) {
  const [form, setForm] = useState<StayInput>(() => ({ city_id: stay?.city_id ?? 0, start_date: stay?.start_date ?? trip.start_date, end_date: stay?.end_date ?? trip.start_date, status: stay?.status ?? initialStatus(trip.start_date, today), include_in_footprint: stay?.include_in_footprint ?? true, color: stay?.color ?? 'pink' }))
  const [deleting, setDeleting] = useState(false)
  const [initial] = useState(() => snapshot(form))
  const [selected, setSelected] = useState<City | null>(stay?.city ?? null)
  const [query, setQuery] = useState(stay?.city.name ?? '')
  const [countries, setCountries] = useState<Country[]>([])
  const [countryError, setCountryError] = useState('')
  const [result, setResult] = useState<Page<City>>({ items: [], total: 0, offset: 0, limit: 20 })
  const [searchError, setSearchError] = useState('')
  const [loading, setLoading] = useState(true)
  const [popupOpen, setPopupOpen] = useState(false)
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
      api<Page<City>>(`/cities?q=${encodeURIComponent(query)}&limit=100`, { signal: controller.signal })
        .then((value) => { if (!controller.signal.aborted) setResult(value) }).catch((error) => { if (!controller.signal.aborted) setSearchError(error.message) })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [query, retry])
  const selectCity = (city: City) => { setSelected(city); setQuery(city.name); setForm((current) => ({ ...current, city_id: city.id })); setAddingCity(false) }
  const dirty = snapshot(form) !== initial
  if (addingCity) return <CityForm countries={countries} name={query} country={selected?.country_code ?? ''} priorDirty={dirty} onClose={() => setAddingCity(false)} onNavigateAway={onClose} onSaved={selectCity} />
  return <><FormDialog material title={stay ? '编辑停留' : '添加停留'} dirty={dirty} onClose={onClose} onNavigateAway={onClose} onSaved={onSaved}
    onDelete={stay && onDelete ? () => setDeleting(true) : undefined}
    onSave={() => {
      if (!selected) return Promise.reject(new Error('请先选择一个城市。'))
      return api<Stay>(stay ? `/stays/${stay.id}` : `/trips/${trip.id}/stays`, { method: stay ? 'PUT' : 'POST', body: JSON.stringify(form) })
    }}>
    <Autocomplete options={loading || searchError ? [] : result.items} value={selected} inputValue={query}
      open={popupOpen && (loading || (!searchError && result.total > 0))}
      onOpen={() => setPopupOpen(true)} onClose={() => setPopupOpen(false)}
      clearOnBlur={false} loading={loading} loadingText="搜索中…" noOptionsText={searchError || '没有找到城市'}
      getOptionLabel={(city) => city.name} getOptionKey={(city) => city.id}
      isOptionEqualToValue={(option, value) => option.id === value.id} filterOptions={(options) => options}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' || reason === 'clear') {
          setQuery(value); setLoading(true); setSearchError(''); setPopupOpen(true)
          setSelected(null); setForm((current) => ({ ...current, city_id: 0 }))
        }
      }}
      onChange={(_, city) => {
        if (city) selectCity(city)
        else { setSelected(null); setQuery(''); setForm((current) => ({ ...current, city_id: 0 })) }
      }}
      renderOption={({ key, ...props }, city) => <li key={key} {...props}>
        <div><strong>{city.name}</strong><div className={styles.muted}>{countryName(city.country_code, city.country_name)} · {city.region || '未注明地区'}</div></div>
      </li>}
      renderInput={(params) => <TextField {...params} label="搜索城市" placeholder="输入中文、英文或别名"
        helperText={!loading && result.total > result.limit ? '匹配城市较多，请继续输入名称缩小范围。' : undefined}
        slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, maxLength: 160, 'data-dialog-autofocus': '' } }} />} />
    {countryError && <Alert severity="error" action={<Button color="error" onClick={() => { setCountryError(''); setRetry((value) => value + 1) }}>重试</Button>}>{countryError}</Alert>}
    {searchError && <Alert severity="error" action={<Button color="error" onClick={() => setRetry((value) => value + 1)}>重试</Button>}>{searchError}</Alert>}
    {query.trim() && !loading && !searchError && result.total === 0 &&
      <Button variant="outlined" disabled={!countries.length} onClick={() => setAddingCity(true)}>没有找到？补充城市</Button>}
    {selected && <Paper variant="outlined" className={styles.notice}><strong>已选择：{selected.name}</strong><p>{countryName(selected.country_code, selected.country_name)} · {selected.region || '未注明地区'}</p><p>纬度 {selected.latitude} · 经度 {selected.longitude}</p></Paper>}
    <div className={styles.twoColumns}>
      <DateInput label="到达日期" value={form.start_date}
        onChange={(value) => setForm((current) => ({ ...current, start_date: value,
          status: statusTouched ? current.status : initialStatus(value, today) }))} />
      <DateInput label="离开日期" value={form.end_date} min={form.start_date}
        onChange={(value) => setForm((current) => ({ ...current, end_date: value }))} />
    </div>
    <TextField label="到访状态" select value={form.status} slotProps={{ select: { native: true } }}
      onChange={(event) => { setStatusTouched(true); setForm((current) => ({ ...current, status: event.target.value as StayInput['status'] })) }}>
      <option value="pending">待到访</option><option value="visited">已到访</option>
    </TextField>
    <FormControlLabel label="计入旅行足迹" control={<Switch slotProps={{ input: { role: 'switch' } }} checked={form.include_in_footprint}
      onChange={(event) => setForm((current) => ({ ...current, include_in_footprint: event.target.checked }))} />} />
    {form.status === 'visited' && form.include_in_footprint && <TextField select label="标记颜色" value={form.color ?? 'pink'}
      onChange={(event) => setForm((current) => ({ ...current, color: event.target.value as StayColor }))}>
      {STAY_COLORS.map((color) => <MenuItem key={color.value} value={color.value}>
        <span aria-hidden="true" style={{ display: 'inline-block', width: 16, height: 16, borderRadius: 4, marginRight: 10, background: color.background, border: `1px solid ${color.border}` }} />{color.label}
      </MenuItem>)}
    </TextField>}
    <p className={styles.muted}>只有“已到访”且开启“计入旅行足迹”才会统计；转机或纯经过可关闭。待到访不会随日期自动改变。</p>
  </FormDialog>
    {deleting && onDelete && <DeleteDialog material title="删除这条停留？" description="会移除日记与此停留的关联，日记和城市目录保留。此操作无法撤销。"
      onClose={() => setDeleting(false)} onDelete={onDelete} />}
  </>
}
