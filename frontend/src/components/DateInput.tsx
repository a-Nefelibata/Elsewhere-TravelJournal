import { useEffect, useRef, useState } from 'react'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { zhCN } from '@mui/x-date-pickers/locales'
import dayjs, { type Dayjs } from 'dayjs'
import 'dayjs/locale/zh-cn'

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = dayjs(new Date(`${value}T00:00:00`))
  return date.isValid() && date.format('YYYY-MM-DD') === value ? date : null
}

export function DateInput({ label, value, min, onChange }: {
  label: string; value: string; min?: string; onChange: (value: string) => void
}) {
  const [draft, setDraft] = useState<Dayjs | null>(() => parseDate(value))
  const published = useRef(value)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (value !== published.current) { published.current = value; setDraft(parseDate(value)) }
  }, [value])
  const error = !draft || !draft.isValid() ? '请选择有效日期。'
    : min && draft.format('YYYY-MM-DD') < min ? '结束日期不能早于开始日期。' : ''
  useEffect(() => { input.current?.setCustomValidity(error) }, [error])
  return <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="zh-cn"
    localeText={zhCN.components.MuiLocalizationProvider.defaultProps.localeText}>
    <DatePicker label={label} value={draft} format="YYYY-MM-DD" inputRef={input}
      minDate={parseDate(min ?? '') ?? dayjs('1950-01-01')} maxDate={dayjs('2100-12-31')}
      onChange={(date) => {
        setDraft(date)
        const next = date?.isValid() ? date.format('YYYY-MM-DD') : ''
        published.current = next
        onChange(next)
      }}
      slotProps={{ textField: { required: true, fullWidth: true, error: !!error, helperText: error || undefined } }} />
  </LocalizationProvider>
}
