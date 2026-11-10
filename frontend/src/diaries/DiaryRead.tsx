import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import Paper from '@mui/material/Paper'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import { api } from '../api'
import { DeleteDialog } from '../components/Dialog'
import { dateRange } from '../trips/rules'
import type { Stay, Trip } from '../trips/types'
import type { Diary } from './types'
import { RichEditor } from './RichEditor'
import styles from './Diaries.module.css'

export function DiaryRead({ trip, stays, diaryId }: { trip: Trip; stays: Stay[]; diaryId: string }) {
  const navigate = useNavigate()
  const [diary, setDiary] = useState<Diary | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api<Diary>(`/trips/${trip.id}/diaries/${diaryId}`, { signal: controller.signal }).then(setDiary)
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [trip.id, diaryId, revision])
  if (!diary) return <div>
    <Button component={Link} startIcon={<ArrowBackIcon />} to={`/trips/${trip.id}?tab=diaries`}>返回日记列表</Button>
    {error ? <Alert severity="error" action={<Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>}>{error}</Alert> : <p role="status">正在翻开日记…</p>}
  </div>
  return <>
    <div className={styles.saveBar}><Button component={Link} startIcon={<ArrowBackIcon />} to={`/trips/${trip.id}?tab=diaries`}>{trip.name} · 日记</Button><div>
      <Button variant="outlined" startIcon={diary.starred ? <StarIcon /> : <StarBorderIcon />} disabled={busy} aria-pressed={diary.starred} onClick={async () => {
        setBusy(true); setError('')
        try { const { title, start_date, end_date, stay_ids, body } = diary; const result = await api<Diary>(`/trips/${trip.id}/diaries/${diary.id}`, { method: 'PUT', body: JSON.stringify({ title, start_date, end_date, stay_ids, body, starred: !diary.starred }) }); setDiary(result) }
        catch (failure) { setError(failure instanceof Error ? failure.message : '星标保存失败') } finally { setBusy(false) }
      }}>{diary.starred ? '已星标' : '星标'}</Button>
      <Button component={Link} variant="outlined" startIcon={<EditOutlinedIcon />} to={`/trips/${trip.id}/diaries/${diary.id}/edit`}>编辑日记</Button>
      <Button color="error" onClick={() => setDeleting(true)}>删除</Button>
    </div></div>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    <Paper component="article" variant="outlined" className={styles.readingPaper}>
      <header className={styles.articleHeader}><p className={styles.eyebrow}>{trip.name}</p><h1>{diary.title || '未命名日记'}</h1>
        <p>{dateRange(diary.start_date, diary.end_date)} · {diary.word_count} 字 {diary.starred && <StarIcon className={styles.star} fontSize="small" titleAccess="星标" />}</p>
        <div className={styles.stayLinks}>{stays.filter((stay) => diary.stay_ids.includes(stay.id)).map((stay) => <Chip key={stay.id} clickable component={Link} variant="outlined" color="primary"
          to={`/trips/${trip.id}?tab=overview`} label={`${stay.city.name} · ${dateRange(stay.start_date, stay.end_date)}`} />)}</div>
      </header>
      <RichEditor initial={diary.body} editable={false} />
      {!diary.has_content && <p className={styles.footerNote}>这一页还没有正文。</p>}
    </Paper>
    {deleting && <DeleteDialog material title="删除这篇日记？" description="日记和停留的关联将一起移除，旅程及停留记录保留。此操作无法撤销。" onClose={() => setDeleting(false)} onDelete={async () => { await api(`/trips/${trip.id}/diaries/${diary.id}`, { method: 'DELETE' }); navigate(`/trips/${trip.id}?tab=diaries`, { replace: true }) }} />}
  </>
}
