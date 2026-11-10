import { useEffect, useState } from 'react'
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
    onSave={() => api<City>('/cities', { method: 'POST', body: JSON.stringify({ ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) }) })}>
    <TextField label="城市名称" required value={form.name} onChange={(event) => change('name', event.target.value)}
      slotProps={{ htmlInput: { maxLength: 160, 'data-dialog-autofocus': '' } }} />
    <TextField label="国家／地区" required select value={form.country_code} onChange={(event) => change('country_code', event.target.value)}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
      <option value="">请选择</option>
      {countries.map((item) => <option key={item.code} value={item.code}>{countryName(item.code, item.name)}</option>)}
    </TextField>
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
