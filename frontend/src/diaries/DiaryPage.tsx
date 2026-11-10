import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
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
  if (error) return <Alert severity="error">
    {error}
    <div><Button color="error" onClick={() => setRevision((value) => value + 1)}>重试</Button><Button component={Link} to="/trips">返回我的旅程</Button></div>
  </Alert>
  if (!data) return <p role="status">正在读取旅程…</p>
  if (tail && tail !== 'edit') return <Alert severity="info">页面不存在。<Button component={Link} to={`/trips/${tripId}?tab=diaries`}>返回日记列表</Button></Alert>
  return diaryId === 'new' || tail === 'edit' ? <DiaryEditor key={tripId} {...data} diaryId={diaryId} /> : <DiaryRead key={`${tripId}-${diaryId}`} {...data} diaryId={diaryId} />
}
