import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { allPages, api } from '../api'
import type { Stay, Trip } from '../trips/types'
import { DiaryEditor } from './DiaryEditor'
import { DiaryRead } from './DiaryRead'

export function DiaryPage() {
  const { tripId, diaryId = 'new', '*': tail } = useParams()
  const [data, setData] = useState<{ trip: Trip; stays: Stay[]; today: string } | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setData(null); setError('')
    Promise.all([api<Trip>(`/trips/${tripId}`, { signal: controller.signal }), allPages<Stay>(`/trips/${tripId}/stays`, controller.signal), api<{ today: string }>('/config', { signal: controller.signal })])
      .then(([trip, stays, config]) => setData({ trip, stays, today: config.today }))
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [tripId, revision])
  if (error) return <div role="alert"><p>{error}</p><button onClick={() => setRevision((value) => value + 1)}>重试</button><Link to="/trips">返回我的旅程</Link></div>
  if (!data) return <p role="status">正在读取旅程…</p>
  if (tail && tail !== 'edit') return <p>页面不存在。<Link to={`/trips/${tripId}?tab=diaries`}>返回日记列表</Link></p>
  return diaryId === 'new' || tail === 'edit' ? <DiaryEditor key={tripId} {...data} diaryId={diaryId} /> : <DiaryRead key={`${tripId}-${diaryId}`} {...data} diaryId={diaryId} />
}
