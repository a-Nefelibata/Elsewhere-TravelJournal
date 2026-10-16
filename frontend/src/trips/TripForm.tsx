import { useState } from 'react'
import { api } from '../api'
import { FormDialog } from '../components/Dialog'
import { snapshot } from './rules'
import type { Trip, TripInput } from './types'
import styles from './Trips.module.css'

export function TripForm({ trip, today, onClose, onNavigateAway = onClose, onSaved }: { trip?: Trip; today: string; onClose: () => void; onNavigateAway?: () => void; onSaved: (trip: Trip) => void }) {
  const [form, setForm] = useState<TripInput>(() => ({ name: trip?.name ?? '', start_date: trip?.start_date ?? today, end_date: trip?.end_date ?? today, memory: trip?.memory ?? '' }))
  const [initial] = useState(() => snapshot(form))
  function change(field: keyof TripInput, value: string) { setForm((current) => ({ ...current, [field]: value })) }
  return <FormDialog title={trip ? '编辑旅程' : '新建旅程'} dirty={snapshot(form) !== initial} onClose={onClose} onNavigateAway={onNavigateAway} onSaved={onSaved}
    onSave={() => api<Trip>(trip ? `/trips/${trip.id}` : '/trips', { method: trip ? 'PUT' : 'POST', body: JSON.stringify(form) })}>
    <label>旅程名称<input required maxLength={200} autoFocus value={form.name} onChange={(event) => change('name', event.target.value)} placeholder="例如：日本春日散步" /></label>
    <div className={styles.twoColumns}>
      <label>开始日期<input type="date" required value={form.start_date} onChange={(event) => change('start_date', event.target.value)} /></label>
      <label>结束日期<input type="date" required min={form.start_date} value={form.end_date} onChange={(event) => change('end_date', event.target.value)} /></label>
    </div>
    <label>一句话回忆 <span className={styles.muted}>（可选）</span><textarea rows={3} maxLength={500} value={form.memory} onChange={(event) => change('memory', event.target.value)} placeholder="留下一句想记住的话" /></label>
    <p className={styles.muted}>现在只填写名称和日期即可，城市与停留可以之后补充。</p>
  </FormDialog>
}
