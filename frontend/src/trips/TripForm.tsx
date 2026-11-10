import { useEffect, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import { api } from '../api'
import { FormDialog } from '../components/Dialog'
import { snapshot } from './rules'
import type { Trip, TripInput } from './types'
import styles from './Trips.module.css'

export function TripForm({ trip, today, onClose, onNavigateAway = onClose, onSaved }: { trip?: Trip; today: string; onClose: () => void; onNavigateAway?: () => void; onSaved: (trip: Trip) => void }) {
  const [form, setForm] = useState<TripInput>(() => ({ name: trip?.name ?? '', start_date: trip?.start_date ?? today, end_date: trip?.end_date ?? today, memory: trip?.memory ?? '', cover_media_id: trip?.cover_media_id ?? null }))
  const [initial] = useState(() => snapshot(form))
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const uploadController = useRef<AbortController | null>(null)
  useEffect(() => () => uploadController.current?.abort(), [])
  function change(field: keyof Omit<TripInput, 'cover_media_id'>, value: string) { setForm((current) => ({ ...current, [field]: value })) }
  const cancelUpload = () => { uploadController.current?.abort(); setFile(null); setUploadError(''); setUploading(false) }
  const upload = async (image: File) => {
    uploadController.current?.abort()
    const controller = new AbortController(); uploadController.current = controller
    setFile(image); setUploading(true); setUploadError('')
    try {
      if (image.size > 10 * 1024 * 1024) throw new Error('单张封面不能超过 10 MiB。')
      const data = new FormData(); data.append('file', image)
      const result = await api<{ id: number }>('/media', { method: 'POST', body: data, signal: controller.signal })
      if (controller.signal.aborted) return
      setForm((current) => ({ ...current, cover_media_id: result.id })); setFile(null)
    } catch (error) { if (!controller.signal.aborted) setUploadError(error instanceof Error ? error.message : '封面上传失败，请重试。') }
    finally { if (!controller.signal.aborted) setUploading(false) }
  }
  return <FormDialog material title={trip ? '编辑旅程' : '新建旅程'} dirty={snapshot(form) !== initial || !!file} saveDisabled={!!file || uploading} onClose={onClose} onNavigateAway={onNavigateAway} onSaved={onSaved}
    onSave={() => api<Trip>(trip ? `/trips/${trip.id}` : '/trips', { method: trip ? 'PUT' : 'POST', body: JSON.stringify(form) })}>
    <TextField label="旅程名称" required value={form.name} onChange={(event) => change('name', event.target.value)}
      placeholder="例如：日本春日散步" slotProps={{ htmlInput: { maxLength: 200, 'data-dialog-autofocus': '' } }} />
    <div className={styles.twoColumns}>
      <TextField label="开始日期" type="date" required fullWidth value={form.start_date} onChange={(event) => change('start_date', event.target.value)}
        slotProps={{ inputLabel: { shrink: true } }} />
      <TextField label="结束日期" type="date" required fullWidth value={form.end_date} onChange={(event) => change('end_date', event.target.value)}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: form.start_date } }} />
    </div>
    <div className={styles.coverField}>
      <Typography component="p" variant="body2" color="text.secondary">旅程封面（可选）</Typography>
      <Button component="label" variant="outlined" role={undefined} tabIndex={-1} startIcon={<AddPhotoAlternateOutlinedIcon />}
        sx={{ justifySelf: 'start', '&:focus-within': { outline: '3px solid var(--green-strong)', outlineOffset: 3 } }}>
        上传旅程封面
        <input className={styles.coverInput} type="file" aria-label="上传旅程封面" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const image = event.target.files?.[0]; event.target.value = ''; if (image) void upload(image) }} />
      </Button>
      {form.cover_media_id && <><img className={styles.coverPreview} src={`/media/${form.cover_media_id}`} alt="旅程封面预览" /><Button type="button" onClick={() => { cancelUpload(); setForm((current) => ({ ...current, cover_media_id: null })) }}>移除封面</Button></>}
      <Typography component="p" variant="body2" color="text.secondary">JPEG、PNG、WebP，单张最多 10 MiB。点击保存后生效。</Typography>
      {uploading && <Typography component="p" variant="body2" role="status">正在上传封面…</Typography>}
      {uploadError && <Alert severity="error" action={<Button type="button" color="error" onClick={() => file && void upload(file)}>重试上传</Button>}>{uploadError}</Alert>}
      {file && <Button type="button" onClick={cancelUpload}>取消本次上传</Button>}
    </div>
    <TextField label="一句话回忆（可选）" multiline minRows={3} value={form.memory} onChange={(event) => change('memory', event.target.value)}
      placeholder="留下一句想记住的话" slotProps={{ htmlInput: { maxLength: 500 } }} />
    <Typography component="p" variant="body2" color="text.secondary">现在只填写名称和日期即可，城市与停留可以之后补充。</Typography>
  </FormDialog>
}
