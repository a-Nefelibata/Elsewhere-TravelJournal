import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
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
    <div className={forms.sectionTitle}><div><h2>这段旅程的日记</h2><p className={forms.muted}>那些走过的路，和想记住的小事。</p></div><Link className={styles.primaryLink} to={`/trips/${tripId}/diaries/new`}>＋ 写日记</Link></div>
    <label className={styles.filter}><input type="checkbox" checked={starred} onChange={(e) => { setStarred(e.target.checked); setOffset(0) }} />只看星标</label>
    {error ? <p role="alert">{error}<button onClick={() => setRevision((value) => value + 1)}>重试</button></p> : !result ? <p role="status">正在读取日记…</p> : <>
      {!result.items.length && <div className={styles.empty}><span>✎</span><h3>{starred ? '还没有星标日记' : '为这段旅程写下第一篇日记'}</h3><p>{starred ? '在阅读或编辑时点亮星标，方便以后回看。' : '不必等路线完整。一张照片、一段文字，都可以从这里开始。'}</p></div>}
      {result.items.map((diary) => <Link key={diary.id} className={styles.diaryRow} to={`/trips/${tripId}/diaries/${diary.id}`}>
        <time>{dateRange(diary.start_date, diary.end_date)}</time><div><h3>{diary.title || '未命名日记'}{diary.starred && <span className={styles.star} aria-label="星标"> ★</span>}</h3><p>{diary.summary || (diary.has_content ? '图片与地点，留在这一页。' : '这一页还没有正文。')}</p><small>{diary.word_count} 字 · {diary.stay_ids.length ? `关联 ${diary.stay_ids.length} 条停留` : '整段旅程的记录'}</small></div><span aria-hidden="true">↗</span>
      </Link>)}
      {result.total > 12 && <div className={forms.pagination}><button disabled={!offset} onClick={() => setOffset(offset - 12)}>上一页</button><span>{offset + 1}—{Math.min(offset + 12, result.total)} / {result.total}</span><button disabled={offset + 12 >= result.total} onClick={() => setOffset(offset + 12)}>下一页</button></div>}
    </>}
  </section>
}
