import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined'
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
  const [editingDates, setEditingDates] = useState(false)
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
    setError(''); setForm(null); setInitial(null); setPending(0); setEditingDates(false)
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
  const state = busy ? 'saving' : error ? 'error' : dirty ? 'dirty' : loadedId.current === 'new' ? 'blank' : 'saved'
  const label = busy ? '封存中…' : error ? '封存失败' : dirty ? '墨迹未干' : loadedId.current === 'new' ? '尚未落笔' : '已封存'
  const datesInvalid = !form.start_date || !form.end_date || form.end_date < form.start_date
  return <div ref={pageRef} className={styles.desk}>
    <div ref={saveBarRef} className={styles.saveBar}>
      <Link className={styles.backLink} to={`/trips/${trip.id}?tab=diaries`}><ArrowBackIcon />{trip.name} · 日记</Link>
      <div className={styles.saveActions}>
        <span role="status" className={styles.inkStatus} data-state={state}>{label}</span>
        {loadedId.current !== 'new' && <Link className={styles.textAction} to={`/trips/${trip.id}/diaries/${loadedId.current}`}><MenuBookOutlinedIcon />阅读</Link>}
        <button type="submit" form="diary-metadata" className={styles.seal} disabled={busy || pending > 0}>
          <span className={styles.wax} aria-hidden="true"><SaveOutlinedIcon /></span>
          <span>{busy ? '封存中…' : '封存'}</span>
        </button>
      </div>
    </div>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error} 当前编辑内容仍保留，可重新保存。</Alert>}
    {pending > 0 && <Alert severity="info" role="status" sx={{ mb: 2 }}>还有 {pending} 张图片未完成上传，请等待，或移除失败项后保存。</Alert>}
    <article className={`${styles.manuscript} ${styles.writing}`}>
      <button type="button" className={styles.ribbonStar} aria-pressed={form.starred} aria-label="星标"
        title={form.starred ? '取消星标' : '加星标'} onClick={() => setForm({ ...form, starred: !form.starred })}>
        <span aria-hidden="true">✦</span>
      </button>
      <form id="diary-metadata" onSubmit={(event) => { event.preventDefault(); void save() }}>
        <input className={styles.titleInput} aria-label="日记标题" placeholder="未命名日记" maxLength={200}
          value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <div className={styles.flourish} aria-hidden="true"><span>❦</span></div>
        <div className={styles.letterhead}>
          {!(editingDates || datesInvalid) ? (
            <button type="button" className={styles.postmark} onClick={() => setEditingDates(true)} title="点击修改日期">
              <span className={styles.airmailStamp} aria-hidden="true" />记于 {dateRange(form.start_date, form.end_date)}
              <EditOutlinedIcon className={styles.postmarkEdit} />
            </button>
          ) : (
            <div className={styles.dates}>
              <DateInput label="记录开始日期" value={form.start_date}
                onChange={(value) => setForm((current) => current && { ...current, start_date: value })} />
              <DateInput label="记录结束日期" value={form.end_date} min={form.start_date}
                onChange={(value) => setForm((current) => current && { ...current, end_date: value })} />
              <button type="button" className={styles.textAction} disabled={datesInvalid} onClick={() => setEditingDates(false)}>完成</button>
            </div>
          )}
        </div>
        <fieldset className={styles.tickets}>
          <legend>关联停留 · 已选 {form.stay_ids.length} 项</legend>
          <p>选择这篇日记涉及的停留点；日期不会自动匹配。没有路线也可以写日记。</p>
          <div className={styles.ticketRow}>{stays.map((stay) => <label key={stay.id} className={styles.ticket}>
            <input type="checkbox" checked={form.stay_ids.includes(stay.id)} onChange={(e) => setForm({ ...form, stay_ids: e.target.checked ? [...form.stay_ids, stay.id] : form.stay_ids.filter((id) => id !== stay.id) })} />
            <span>{stay.city.name}</span><small>{dateRange(stay.start_date, stay.end_date)}</small>
          </label>)}</div>
          {!stays.length && <p>这段旅程还没有停留记录，之后可补充关联。</p>}
        </fieldset>
      </form>
      <RichEditor key={editorVersion} initial={initial.body} onChange={(body) => setForm((current) => current && { ...current, body })} onPending={setPending} />
      <p className={styles.footerNote}>仅在点击保存时写入。图片上传后也需要保存日记。</p>
    </article>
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
