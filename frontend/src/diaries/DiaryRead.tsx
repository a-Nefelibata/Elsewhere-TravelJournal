import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { DeleteDialog } from '../components/Dialog'
import { dateRange } from '../trips/rules'
import type { Stay, Trip } from '../trips/types'
import type { Diary } from './types'
import { RichEditor } from './RichEditor'
import styles from './Diaries.module.css'
import forms from '../trips/Trips.module.css'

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
  if (!diary) return <div><Link to={`/trips/${trip.id}?tab=diaries`}>← 返回日记列表</Link>{error ? <><p role="alert">{error}</p><button onClick={() => setRevision((value) => value + 1)}>重试</button></> : <p role="status">正在翻开日记…</p>}</div>
  return <>
    <div className={styles.saveBar}><Link to={`/trips/${trip.id}?tab=diaries`}>← {trip.name} · 日记</Link><div>
      <button disabled={busy} aria-pressed={diary.starred} onClick={async () => {
        setBusy(true); setError('')
        try { const { title, start_date, end_date, stay_ids, body } = diary; const result = await api<Diary>(`/trips/${trip.id}/diaries/${diary.id}`, { method: 'PUT', body: JSON.stringify({ title, start_date, end_date, stay_ids, body, starred: !diary.starred }) }); setDiary(result) }
        catch (failure) { setError(failure instanceof Error ? failure.message : '星标保存失败') } finally { setBusy(false) }
      }}>{diary.starred ? '★ 已星标' : '☆ 星标'}</button>
      <Link to={`/trips/${trip.id}/diaries/${diary.id}/edit`}>编辑日记</Link><button onClick={() => setDeleting(true)}>删除</button>
    </div></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <article className={styles.readingPaper}>
      <header className={styles.articleHeader}><p className={styles.eyebrow}>{trip.name}</p><h1>{diary.title || '未命名日记'}</h1><p>{dateRange(diary.start_date, diary.end_date)} · {diary.word_count} 字 {diary.starred && <span className={styles.star}>★</span>}</p>
        <div className={styles.stayLinks}>{stays.filter((stay) => diary.stay_ids.includes(stay.id)).map((stay) => <Link key={stay.id} to={`/trips/${trip.id}?tab=overview`}>{stay.city.name} · {dateRange(stay.start_date, stay.end_date)}</Link>)}</div>
      </header>
      <RichEditor initial={diary.body} editable={false} />
      {!diary.has_content && <p className={styles.footerNote}>这一页还没有正文。</p>}
    </article>
    {deleting && <DeleteDialog title="删除这篇日记？" description="日记和停留的关联将一起移除，旅程及停留记录保留。此操作无法撤销。" onClose={() => setDeleting(false)} onDelete={async () => { await api(`/trips/${trip.id}/diaries/${diary.id}`, { method: 'DELETE' }); navigate(`/trips/${trip.id}?tab=diaries`, { replace: true }) }} />}
  </>
}
