import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import AddIcon from '@mui/icons-material/Add'
import DriveFileRenameOutlineIcon from '@mui/icons-material/DriveFileRenameOutline'
import { api } from '../api'
import type { Page } from '../trips/types'
import { dateRange } from '../trips/rules'
import type { Diary } from './types'
import styles from './Diaries.module.css'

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
    <div className={styles.listHead}>
      <div className={styles.ribbons} role="group" aria-label="筛选日记">
        <button type="button" aria-pressed={!starred} onClick={() => { if (starred) { setStarred(false); setOffset(0) } }}>全部</button>
        <button type="button" aria-pressed={starred} onClick={() => { if (!starred) { setStarred(true); setOffset(0) } }}>星标</button>
      </div>
      <Link className={styles.seal} to={`/trips/${tripId}/diaries/new`}>
        <span className={styles.wax} aria-hidden="true">
          <AddIcon className={styles.addIcon} />
          <DriveFileRenameOutlineIcon className={styles.penIcon} />
        </span>
        <span>写日记</span>
      </Link>
    </div>
    {error ? <Alert severity="error" action={<Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button>}>{error}</Alert> : !result ? <p role="status" className={styles.status}>正在翻找手稿…</p> : <>
      {!result.items.length ? <div className={styles.emptyLetter}>
        <span className={styles.quill} aria-hidden="true" />
        <h3>{starred ? '还没有星标日记' : '为这段旅程写下第一篇日记'}</h3>
        <p>{starred ? '在阅读或编辑时点亮星标，方便以后回看。' : '不必等路线完整。一张照片、一段文字，都可以从这里开始。'}</p>
        {!starred && <Link className={styles.firstLink} to={`/trips/${tripId}/diaries/new`}>提笔写下第一篇</Link>}
        <span className={styles.pressed} aria-hidden="true" />
      </div> : <ol className={styles.vine}>{result.items.map((diary) => <li key={diary.id} className={`${styles.entry} ${diary.starred ? styles.starred : ''}`}>
        <span className={styles.bud} aria-hidden="true" />
        <Link className={styles.note} to={`/trips/${tripId}/diaries/${diary.id}`}>
          <span className={`${styles.photo} ${diary.cover_url ? '' : styles.sealed}`}><img src={diary.cover_url ?? '/art/v3/sealed-envelope.webp'} alt="" loading="lazy" /></span>
          <span className={styles.noteText}>
            <time>{dateRange(diary.start_date, diary.end_date)}</time>
            <h3>{diary.title || '未命名日记'}{diary.starred && <span className={styles.srOnly}>（星标）</span>}</h3>
            <p>{diary.summary || (diary.has_content ? '图片与地点，留在这一页。' : '这一页还没有正文。')}</p>
            <small>{diary.word_count} 字 · {diary.stay_ids.length ? `关联 ${diary.stay_ids.length} 条停留` : '整段旅程的记录'}</small>
          </span>
        </Link>
      </li>)}</ol>}
      {result.total > 12 && <nav className={styles.pager} aria-label="日记分页">
        <button type="button" disabled={!offset} onClick={() => setOffset(offset - 12)}>‹ 上一页</button>
        <span>{offset + 1}—{Math.min(offset + 12, result.total)} / {result.total}</span>
        <button type="button" disabled={offset + 12 >= result.total} onClick={() => setOffset(offset + 12)}>下一页 ›</button>
      </nav>}
    </>}
  </section>
}
