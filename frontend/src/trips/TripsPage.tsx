import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import AddIcon from '@mui/icons-material/Add'
import DriveFileRenameOutlineIcon from '@mui/icons-material/DriveFileRenameOutline'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import { api } from '../api'
import { TripForm } from './TripForm'
import { Bookshelf } from './Bookshelf'
import { DeleteDialog } from '../components/Dialog'
import { dateRange } from './rules'
import type { Page, Trip } from './types'
import journal from '../components/JournalHeader.module.css'
import styles from './Bookshelf.module.css'

const PAGE = 24

export function TripsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const creating = params.get('new') === '1'
  const wanted = useRef(0); wanted.current = Number(params.get('trip')) || 0
  const [items, setItems] = useState<Trip[] | null>(null)
  const [total, setTotal] = useState(0)
  const [active, setActive] = useState(0)
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [revision, setRevision] = useState(0)
  const [today, setToday] = useState('')
  const [editing, setEditing] = useState<Trip | null>(null)
  const [deleting, setDeleting] = useState<Trip | null>(null)
  const loadController = useRef<AbortController | null>(null)
  const loadingMore = useRef(false)
  const updateParams = (change: (next: URLSearchParams) => void, replace = true) => setParams((current) => { const next = new URLSearchParams(current); change(next); return next }, { replace })

  // 首次（及编辑/删除后）读取：若网址指定了某册，一直加载到找到它为止。
  useEffect(() => {
    const controller = new AbortController(); loadController.current = controller; loadingMore.current = false
    const target = wanted.current
    setError(''); setMoreError(''); setItems(null)
    ;(async () => {
      const config = await api<{ today: string }>('/config', { signal: controller.signal })
      let list: Trip[] = [], count = 0
      do {
        const page = await api<Page<Trip>>(`/trips?offset=${list.length}&limit=${PAGE}`, { signal: controller.signal })
        list = list.concat(page.items); count = page.total
        if (!page.items.length) { count = list.length; break }
      } while (target && !list.some((trip) => trip.id === target) && list.length < count)
      setToday(config.today); setItems(list); setTotal(count)
      setActive(Math.max(0, list.findIndex((trip) => trip.id === target)))
    })().catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [revision])

  // 翻到距末尾 5 册以内时自动续读下一批。
  useEffect(() => {
    if (!items || items.length >= total || active < items.length - 5 || loadingMore.current || moreError) return
    loadingMore.current = true
    const controller = loadController.current
    api<Page<Trip>>(`/trips?offset=${items.length}&limit=${PAGE}`, { signal: controller?.signal })
      .then((page) => {
        if (!page.items.length) { setTotal(items.length); return }
        setItems((current) => current && [...current, ...page.items.filter((trip) => !current.some((known) => known.id === trip.id))])
        setTotal(page.total)
      })
      .catch((failure) => { if (!controller?.signal.aborted) setMoreError(failure.message) })
      .finally(() => { loadingMore.current = false })
  }, [active, items, total, moreError])

  const withBlank = !!items && items.length >= total
  const slotCount = (items?.length ?? 0) + (withBlank ? 1 : 0)
  const current = Math.min(active, Math.max(0, slotCount - 1))
  const trip = items?.[current]

  // 记住当前停在哪一册，从详情返回时回到同一本书。
  useEffect(() => {
    if (!trip || wanted.current === trip.id) return
    updateParams((next) => next.set('trip', String(trip.id)))
  }, [trip?.id])

  const openCreate = () => updateParams((next) => next.set('new', '1'), false)
  const yearMarks = (() => {
    if (!items || slotCount < 2) return []
    const marks: { index: number; year: string }[] = []
    items.forEach((item, index) => { const year = item.start_date.slice(0, 4); if (marks[marks.length - 1]?.year !== year) marks.push({ index, year }) })
    return marks.filter((mark, i) => i === 0 || (mark.index - marks[i - 1].index) / (slotCount - 1) >= .07)
  })()

  return <>
    <header className={journal.header}>
      <h1>旅人藏书阁</h1>
      <div className={styles.headerSide}>
        <div className={styles.count}><strong>{items ? total : '—'}</strong><span>册旅程藏书</span></div>
        <button type="button" className={styles.seal} disabled={!today} onClick={openCreate}>
          <span className={styles.wax} aria-hidden="true">
            <AddIcon className={styles.addIcon} />
            <DriveFileRenameOutlineIcon className={styles.penIcon} />
          </span><span>新建旅程</span>
        </button>
      </div>
    </header>
    {error ? <Alert severity="error" variant="outlined" action={<Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>}>{error}</Alert>
      : !items ? <p role="status" className={styles.loading}>正在从书架上取下旅程…</p>
      : <>
        <Bookshelf trips={items} withBlank={withBlank} active={current} onActive={setActive} onCreate={openCreate} />
        <section className={styles.plaque} aria-live="polite" aria-label="当前旅程">
          {trip ? <>
            <h2>{trip.name}</h2>
            <p className={styles.meta}>{dateRange(trip.start_date, trip.end_date)}</p>
            <p className={styles.cities}>{trip.city_names.length ? trip.city_names.join(' · ') : '尚未添加路线'}</p>
            {trip.memory && <p className={styles.memory}>{trip.memory}</p>}
            <div className={styles.plaqueActions}>
              <Button size="small" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(trip)}>编辑</Button>
              <Button size="small" color="error" startIcon={<DeleteOutlinedIcon />} onClick={() => setDeleting(trip)}>删除</Button>
            </div>
          </> : <>
            <h2>{total ? '空白新册' : '为第一段旅程，留一册位置'}</h2>
            <p className={styles.cities}>填写名称和日期，即可开始记录。路线可以慢慢补充。</p>
            <div className={styles.plaqueActions}><Button variant="outlined" startIcon={<AddIcon />} disabled={!today} onClick={openCreate}>新建旅程</Button></div>
          </>}
        </section>
        {moreError && <Alert severity="error" variant="outlined" sx={{ mt: 2 }} action={<Button color="error" onClick={() => setMoreError('')}>重试</Button>}>后续旅程读取失败：{moreError}</Alert>}
        {slotCount > 1 && <div className={styles.ruler}>
          <span className={styles.counter}>{trip ? `第 ${current + 1} / ${total} 册` : '空白新册'}</span>
          <div className={styles.track}>
            {yearMarks.map((mark) => <span key={mark.index} className={styles.mark} style={{ left: `${mark.index / (slotCount - 1) * 100}%` }}>{mark.year}</span>)}
            <input type="range" min={0} max={slotCount - 1} value={current} aria-label="翻到第几册" aria-valuetext={trip ? `${trip.name}，第 ${current + 1} 册` : '空白新册'} onChange={(event) => setActive(Number(event.target.value))} />
          </div>
        </div>}
      </>}
    {creating && today && <TripForm today={today} onClose={() => updateParams((next) => next.delete('new'), false)} onNavigateAway={() => {}} onSaved={(saved) => navigate(`/trips/${saved.id}`, { replace: true })} />}
    {editing && <TripForm trip={editing} today={today} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setRevision((value) => value + 1) }} />}
    {deleting && <DeleteDialog material title="删除这段旅程？" description={`会删除“${deleting.name}”及所属停留记录、日记，城市目录保留。此操作无法撤销。`} onClose={() => setDeleting(null)} onDelete={async () => {
      await api(`/trips/${deleting.id}`, { method: 'DELETE' })
      const index = items?.findIndex((item) => item.id === deleting.id) ?? -1
      const neighbor = items?.[index + 1] ?? items?.[index - 1]
      updateParams((next) => { if (neighbor) next.set('trip', String(neighbor.id)); else next.delete('trip') })
      setRevision((value) => value + 1)
    }} />}
  </>
}
