import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import ListItemButton from '@mui/material/ListItemButton'
import Paper from '@mui/material/Paper'
import AddIcon from '@mui/icons-material/Add'
import ArrowOutwardIcon from '@mui/icons-material/ArrowOutward'
import EditNoteIcon from '@mui/icons-material/EditNote'
import StarIcon from '@mui/icons-material/Star'
import { api } from '../api'
import type { Page } from '../trips/types'
import { dateRange } from '../trips/rules'
import type { Diary } from './types'
import styles from './Diaries.module.css'
import forms from '../trips/Trips.module.css'

export function DiaryList({ tripId }: { tripId: number }) {
  const [starred, setStarred] = useState(false)
  const [offset, setOffset] = useState(0)
  const [result, setResult] = useState<Page<Diary> | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setResult(null)
    api<Page<Diary>>(`/trips/${tripId}/diaries?offset=${offset}&limit=12${starred ? '&starred=true' : ''}`, { signal: controller.signal })
      .then(setResult).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [tripId, offset, starred, revision])
  return <section className={styles.diaryList}>
    <div className={forms.sectionTitle}><div><h2>这段旅程的日记</h2><p className={forms.muted}>那些走过的路，和想记住的小事。</p></div>
      <Button component={Link} variant="contained" startIcon={<AddIcon />} to={`/trips/${tripId}/diaries/new`}>写日记</Button>
    </div>
    <FormControlLabel label="只看星标" sx={{ mb: 1 }} control={<Checkbox checked={starred}
      onChange={(e) => { setStarred(e.target.checked); setOffset(0) }} />} />
    {error ? <Alert severity="error" action={<Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>}>{error}</Alert> : !result ? <p role="status">正在读取日记…</p> : <>
      {!result.items.length && <Paper variant="outlined" className={styles.empty}>
        <EditNoteIcon color="secondary" sx={{ fontSize: 44 }} />
        <h3>{starred ? '还没有星标日记' : '为这段旅程写下第一篇日记'}</h3>
        <p>{starred ? '在阅读或编辑时点亮星标，方便以后回看。' : '不必等路线完整。一张照片、一段文字，都可以从这里开始。'}</p>
      </Paper>}
      {result.items.map((diary) => <ListItemButton component={Link} key={diary.id} className={styles.diaryRow} to={`/trips/${tripId}/diaries/${diary.id}`}>
        <time>{dateRange(diary.start_date, diary.end_date)}</time>
        <div><h3>{diary.title || '未命名日记'}{diary.starred && <StarIcon className={styles.star} fontSize="small" titleAccess="星标" />}</h3>
          <p>{diary.summary || (diary.has_content ? '图片与地点，留在这一页。' : '这一页还没有正文。')}</p>
          <small>{diary.word_count} 字 · {diary.stay_ids.length ? `关联 ${diary.stay_ids.length} 条停留` : '整段旅程的记录'}</small>
        </div>
        <ArrowOutwardIcon fontSize="small" color="primary" />
      </ListItemButton>)}
      {result.total > 12 && <div className={forms.pagination}>
        <Button variant="outlined" disabled={!offset} onClick={() => setOffset(offset - 12)}>上一页</Button>
        <span>{offset + 1}—{Math.min(offset + 12, result.total)} / {result.total}</span>
        <Button variant="outlined" disabled={offset + 12 >= result.total} onClick={() => setOffset(offset + 12)}>下一页</Button>
      </div>}
    </>}
  </section>
}
