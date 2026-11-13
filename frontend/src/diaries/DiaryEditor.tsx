import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { api } from '../api'
import { MaterialDialog } from '../components/Dialog'
import { DateInput } from '../components/DateInput'
import type { Stay, Trip } from '../trips/types'
import { dateRange } from '../trips/rules'
import type { Diary, DiaryInput } from './types'
import { diarySnapshot, emptyDiary } from './rules'
import { RichEditor } from './RichEditor'
import styles from './Diaries.module.css'
import forms from '../trips/Trips.module.css'

export function DiaryEditor({ trip, stays, diaryId, today }: { trip: Trip; stays: Stay[]; diaryId: string; today: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState<DiaryInput | null>(null)
  const [initial, setInitial] = useState<DiaryInput | null>(null)
  const [snapshot, setSnapshot] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(0)
  const [reload, setReload] = useState(0)
  const [editorVersion, setEditorVersion] = useState(0)
  const pageRef = useRef<HTMLDivElement>(null)
  const saveBarRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const page = pageRef.current
    const bar = saveBarRef.current
    if (!page || !bar) return
    const updateHeight = () => page.style.setProperty('--diary-save-bar-height', `${bar.getBoundingClientRect().height}px`)
    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [Boolean(form && initial)])
  const lastSaved = useRef<DiaryInput | null>(null)
  const loadedId = useRef<string | null>(null)
  const saving = useRef(false)
  const replacement = useRef('')
  const dirty = !!form && (diarySnapshot(form) !== snapshot || pending > 0)
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash)
    && (dirty || busy) && nextLocation.pathname !== replacement.current)
  useBeforeUnload(useCallback((event) => { if (dirty || busy) { event.preventDefault(); event.returnValue = '' } }, [dirty, busy]))
  useEffect(() => { replacement.current = '' }, [location])

  useEffect(() => {
    if (loadedId.current === diaryId) return
    const controller = new AbortController()
    setError(''); setForm(null); setInitial(null); setPending(0)
    const load = diaryId === 'new' ? Promise.resolve(emptyDiary(today)) : api<Diary>(`/trips/${trip.id}/diaries/${diaryId}`, { signal: controller.signal })
    load.then((record) => {
      if (controller.signal.aborted) return
      const input: DiaryInput = { title: record.title, start_date: record.start_date, end_date: record.end_date, starred: record.starred, stay_ids: record.stay_ids, body: record.body }
      lastSaved.current = structuredClone(input)
      setEditorVersion((value) => value + 1)
      loadedId.current = diaryId; setForm(input); setInitial(input); setSnapshot(diarySnapshot(input))
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [diaryId, trip.id, today, reload])

  const save = async () => {
    if (!form || saving.current || pending) return
    const submitted = structuredClone(form)
    const submittedSnapshot = diarySnapshot(submitted)
    saving.current = true; setBusy(true); setError('')
    try {
      const isNew = loadedId.current === 'new'
      const result = await api<Diary>(`/trips/${trip.id}/diaries${isNew ? '' : `/${loadedId.current}`}`, { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(submitted) })
      setSnapshot(submittedSnapshot)
      lastSaved.current = submitted
      if (isNew) {
        loadedId.current = String(result.id)
        replacement.current = `/trips/${trip.id}/diaries/${result.id}/edit`
        navigate(replacement.current, { replace: true })
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : '保存失败，请重试。') }
    finally { saving.current = false; setBusy(false) }
  }

  if (!form || !initial) return <section className={styles.loading}>
    {error ? <Alert severity="error" action={<Button color="error" onClick={() => setReload((value) => value + 1)}>重试</Button>}>{error}</Alert> : <p role="status">正在读取日记…</p>}
    <Button component={Link} startIcon={<ArrowBackIcon />} to={`/trips/${trip.id}?tab=diaries`}>返回日记列表</Button>
  </section>
  return <div ref={pageRef}>
    <div ref={saveBarRef} className={styles.saveBar}>
      <Button component={Link} startIcon={<ArrowBackIcon />} to={`/trips/${trip.id}?tab=diaries`}>{trip.name} · 日记</Button>
      <div><Chip size="small" variant="outlined" role="status" color={error ? 'error' : 'default'}
        sx={dirty && !error ? { color: '#885b63', borderColor: 'secondary.main' } : undefined}
        label={busy ? '保存中…' : error ? '保存失败' : dirty ? '未保存' : loadedId.current === 'new' ? '未修改' : '已保存'} />
        {loadedId.current !== 'new' && <Button component={Link} variant="outlined" to={`/trips/${trip.id}/diaries/${loadedId.current}`}>阅读</Button>}
        <Button type="submit" form="diary-metadata" variant="contained" disabled={busy || pending > 0}>{busy ? '保存中…' : '保存'}</Button>
      </div>
    </div>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error} 当前编辑内容仍保留，可重新保存。</Alert>}
    {pending > 0 && <Alert severity="info" role="status" sx={{ mb: 2 }}>还有 {pending} 张图片未完成上传，请等待，或移除失败项后保存。</Alert>}
    <Paper component="article" variant="outlined" className={styles.writingPaper}>
      <p className={styles.eyebrow}>把这段旅程，写成自己的故事</p>
      <form id="diary-metadata" onSubmit={(event) => { event.preventDefault(); void save() }} className={styles.metadata}>
        <TextField label="日记标题" variant="standard" className={styles.titleInput} placeholder="未命名日记" value={form.title}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 200 } }} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <div className={styles.dates}>
          <DateInput label="记录开始日期" value={form.start_date}
            onChange={(value) => setForm((current) => current && { ...current, start_date: value })} />
          <DateInput label="记录结束日期" value={form.end_date} min={form.start_date}
            onChange={(value) => setForm((current) => current && { ...current, end_date: value })} />
          <FormControlLabel label="星标" control={<Checkbox checked={form.starred} onChange={(e) => setForm({ ...form, starred: e.target.checked })} />} />
        </div>
        <Accordion disableGutters elevation={0} square className={styles.associations}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />} id="diary-stays-summary" aria-controls="diary-stays">
            关联停留 · 已选 {form.stay_ids.length} 项
          </AccordionSummary>
          <AccordionDetails className={styles.associationOptions}>
            <p>主动选择这篇日记涉及的停留；日期不会自动匹配。没有路线也可以写日记。</p>
            {stays.map((stay) => <FormControlLabel key={stay.id} label={`${stay.city.name} · ${dateRange(stay.start_date, stay.end_date)}`}
              control={<Checkbox checked={form.stay_ids.includes(stay.id)} onChange={(e) => setForm({ ...form, stay_ids: e.target.checked ? [...form.stay_ids, stay.id] : form.stay_ids.filter((id) => id !== stay.id) })} />} />)}
            {!stays.length && <p>这段旅程还没有停留记录，之后可补充关联。</p>}
          </AccordionDetails>
        </Accordion>
      </form>
      <RichEditor key={editorVersion} initial={initial.body} onChange={(body) => setForm((current) => current && { ...current, body })} onPending={setPending} />
      <p className={styles.footerNote}>仅在点击保存时写入。图片上传后也需要保存日记。</p>
    </Paper>
    {blocker.state === 'blocked' && <MaterialDialog title={busy ? '正在保存' : '放弃未保存的修改？'} alert onClose={() => blocker.reset()}>
      <p>{busy ? '请等待保存结果后再离开。' : '当前有未保存的修改，离开将丢失这些修改。'}</p>
      <footer className={forms.materialActions}>{!busy && <Button variant="contained" color="error" onClick={() => {
        if (lastSaved.current) { const saved = structuredClone(lastSaved.current); setForm(saved); setInitial(saved) }
        setPending(0); setError(''); setEditorVersion((value) => value + 1)
        blocker.proceed()
      }}>放弃修改并离开</Button>}<Button variant="contained" onClick={() => blocker.reset()}>继续编辑</Button></footer>
    </MaterialDialog>}
  </div>
}
