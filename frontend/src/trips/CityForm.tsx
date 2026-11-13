import { useEffect, useMemo, useState } from 'react'
import Autocomplete, { createFilterOptions } from '@mui/material/Autocomplete'
import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import { api } from '../api'
import { FormDialog } from '../components/Dialog'
import { countryName, snapshot } from './rules'
import type { City, CityInput, Country, Page } from './types'
import styles from './Trips.module.css'

export function CityForm({ countries, name, country, priorDirty, onClose, onNavigateAway, onSaved }: { countries: Country[]; name: string; country: string; priorDirty: boolean; onClose: () => void; onNavigateAway: () => void; onSaved: (city: City) => void }) {
  const [form, setForm] = useState<CityInput>({ name, country_code: country, region: '', latitude: '', longitude: '' })
  const [initial] = useState(() => snapshot(form))
  const [countryQuery, setCountryQuery] = useState(() => country ? countryName(country, country) : '')
  const orderedCountries = useMemo(() => [...countries].sort((a, b) =>
    countryName(a.code, a.name).localeCompare(countryName(b.code, b.name), 'zh-Hans-u-co-pinyin')), [countries])
  const [duplicates, setDuplicates] = useState<City[]>([])
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      if (!form.name.trim() || !form.country_code) { setDuplicates([]); return }
      api<Page<City>>(`/cities?q=${encodeURIComponent(form.name.trim())}&country_code=${form.country_code}&limit=10`, { signal: controller.signal })
        .then((result) => setDuplicates(result.items.filter((city) => city.name === form.name.trim() || city.aliases.includes(form.name.trim()))))
        .catch(() => { if (!controller.signal.aborted) setDuplicates([]) })
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [form.name, form.country_code])
  const change = (key: keyof CityInput, value: string) => setForm((current) => ({ ...current, [key]: value }))
  return <FormDialog material title="补充城市目录" dirty={snapshot(form) !== initial} navigationDirty={priorDirty} onClose={onClose} onNavigateAway={onNavigateAway} onSaved={onSaved} saveLabel="保存城市"
    onSave={() => {
      if (!form.country_code) return Promise.reject(new Error('请从选项中选择国家／地区。'))
      return api<City>('/cities', { method: 'POST', body: JSON.stringify({ ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) }) })
    }}>
    <TextField label="城市名称" required value={form.name} onChange={(event) => change('name', event.target.value)}
      slotProps={{ htmlInput: { maxLength: 160, 'data-dialog-autofocus': '' } }} />
    <Autocomplete options={orderedCountries} value={countries.find((item) => item.code === form.country_code) ?? null}
      inputValue={countryQuery} clearOnBlur={false} noOptionsText="没有匹配的国家／地区"
      getOptionLabel={(item) => countryName(item.code, item.name)} getOptionKey={(item) => item.code}
      isOptionEqualToValue={(option, value) => option.code === value.code}
      filterOptions={createFilterOptions<Country>({ stringify: (item) => `${countryName(item.code, item.name)} ${item.name} ${item.code}` })}
      onInputChange={(_, value, reason) => {
        if (reason === 'input' || reason === 'clear') { setCountryQuery(value); change('country_code', '') }
      }}
      onChange={(_, item) => { change('country_code', item?.code ?? ''); setCountryQuery(item ? countryName(item.code, item.name) : '') }}
      renderInput={(params) => <TextField {...params} label="国家／地区" required
        error={!!countryQuery && !form.country_code}
        helperText={countryQuery && !form.country_code ? '请从选项中选择国家／地区。' : undefined} />} />
    {duplicates.length > 0 && <Paper variant="outlined" className={styles.notice}>
      <strong>目录中已有同名城市</strong>
      <ul>{duplicates.map((item) => <li key={item.id}>{item.name} · {item.region || '未注明地区'}<Button onClick={() => onSaved(item)}>使用此城市</Button></li>)}</ul>
      <p>如果是不同地区的同名城市，补充地区说明后仍可保存。</p>
    </Paper>}
    <TextField label="地区／地址说明（可选）" value={form.region} onChange={(event) => change('region', event.target.value)}
      placeholder="省、州或地区，便于区分同名城市" slotProps={{ htmlInput: { maxLength: 160 } }} />
    <div className={styles.twoColumns}>
      <TextField label="纬度（-90～90）" type="number" required fullWidth value={form.latitude} onChange={(event) => change('latitude', event.target.value)}
        slotProps={{ htmlInput: { min: -90, max: 90, step: 'any' } }} />
      <TextField label="经度（-180～180）" type="number" required fullWidth value={form.longitude} onChange={(event) => change('longitude', event.target.value)}
        slotProps={{ htmlInput: { min: -180, max: 180, step: 'any' } }} />
    </div>
    <p className={styles.muted}>坐标使用 WGS84。保存到目录后可重复搜索；添加城市本身不会产生旅行足迹。</p>
  </FormDialog>
}
