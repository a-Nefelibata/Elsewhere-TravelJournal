import { useMemo, type CSSProperties } from 'react'
import ButtonBase from '@mui/material/ButtonBase'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import { addDays, calendarWeeks } from './schedule'
import { countryName, dateRange } from './rules'
import { STAY_COLORS } from './stayColors'
import type { Stay, Trip } from './types'
import styles from './StaySchedule.module.css'

const dayNames = ['一', '二', '三', '四', '五', '六', '日']

export function StaySchedule({ trip, stays, onSelect }: { trip: Trip; stays: Stay[]; onSelect: (stay: Stay) => void }) {
  const weeks = useMemo(() => calendarWeeks(trip.start_date, trip.end_date, stays), [trip.start_date, trip.end_date, stays])
  const outsideStays = stays.filter((stay) => stay.start_date < trip.start_date || stay.end_date > trip.end_date)
  return <Paper component="section" variant="outlined" className={styles.schedule} aria-label="停留城市日程">
    <header className={styles.header}>
      <h2>沿途日程</h2>
      <p>{dateRange(trip.start_date, trip.end_date)}</p>
    </header>
    <p className={styles.hint}>每条色带是一段停留，点击编辑。灰色表示待到访或不计入足迹。</p>
    <div className={styles.scroll} tabIndex={0} role="region" aria-label="完整旅程日历，可横向滚动">
      <div className={styles.calendar}>
        <div className={styles.weekdays}>{dayNames.map((day) => <div key={day}>周{day}</div>)}</div>
        {weeks.map(({ week, bars, lanes }) => <div key={week} className={styles.week} style={{ '--lanes': Math.max(1, lanes) } as CSSProperties}>
          <div className={styles.days}>
            {dayNames.map((_, i) => {
              const day = addDays(week, i)
              const outside = day < trip.start_date || day > trip.end_date
              return <div key={day} className={outside ? styles.outside : undefined}>
                <time dateTime={day} aria-label={day}>{day.slice(5).replace('-', '/')}</time>
              </div>
            })}
          </div>
          <div className={styles.bars}>
            {bars.map(({ stay, segment, lane }) => {
              const quiet = stay.status === 'pending' || !stay.include_in_footprint || !stay.footprint_active
              const color = STAY_COLORS.find((item) => item.value === stay.color) || STAY_COLORS[0]
              const location = `${stay.city.name} | ${countryName(stay.city.country_code, stay.city.country_name)}${stay.city.region ? ` · ${stay.city.region}` : ''}`
              const label = `编辑停留 ${location}，${dateRange(stay.start_date, stay.end_date)}，${stay.status === 'pending' ? '待到访' : '已到访'}，${quiet ? '不计入足迹' : '计入足迹'}`
              return <ButtonBase key={stay.id}
                className={`${styles.bar} ${quiet ? styles.quiet : ''} ${segment.before ? styles.continuedBefore : ''} ${segment.after ? styles.continuedAfter : ''}`}
                style={{
                  gridColumn: `${segment.start + 1} / span ${segment.span}`,
                  gridRow: lane + 1,
                  '--bar-background': color.background,
                  '--bar-border': color.border,
                  '--bar-text': color.text,
                } as CSSProperties}
                aria-label={label} title={label} onClick={() => onSelect(stay)}>
                {segment.before && <span aria-hidden="true">‹</span>}
                <span className={styles.barLabel}>{location}</span>
                {segment.after && <span aria-hidden="true">›</span>}
              </ButtonBase>
            })}
          </div>
        </div>)}
      </div>
    </div>
    {outsideStays.length > 0 && <Alert severity="warning" sx={{ m: 2 }}>
      以下停留超出旅程日期，可点击调整。
      <div className={styles.outsideActions}>{outsideStays.map((stay) => <Button key={stay.id} onClick={() => onSelect(stay)}>
        {stay.city.name} · {dateRange(stay.start_date, stay.end_date)}
      </Button>)}</div>
    </Alert>}
    {!stays.length && <p className={styles.empty}>还没有停留城市，点击上方按钮添加。</p>}
  </Paper>
}
