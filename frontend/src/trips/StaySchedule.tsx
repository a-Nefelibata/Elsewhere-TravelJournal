import { useMemo, useState } from 'react'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { addDays, sortStays, weekSegment, weekStart } from './schedule'
import { dateRange } from './rules'
import type { Stay, Trip } from './types'
import styles from './Trips.module.css'

export function StaySchedule({ trip, stays, onSelect }: { trip: Trip; stays: Stay[]; onSelect: (stay: Stay) => void }) {
  const ordered = useMemo(() => sortStays(stays), [stays])
  const first = [trip.start_date, ...stays.map((stay) => stay.start_date)].sort()[0]
  const last = [trip.end_date, ...stays.map((stay) => stay.end_date)].sort().at(-1)!
  const firstWeek = weekStart(first), lastWeek = weekStart(last)
  const [selectedWeek, setSelectedWeek] = useState(firstWeek)
  const week = selectedWeek < firstWeek ? firstWeek : selectedWeek > lastWeek ? lastWeek : selectedWeek
  const dates = Array.from({ length: 7 }, (_, i) => addDays(week, i))
  const visible = ordered.map((stay, index) => ({ stay, index, segment: weekSegment(stay.start_date, stay.end_date, week) })).filter((row) => row.segment)
  const dayNames = ['一', '二', '三', '四', '五', '六', '日']
  return <Paper component="section" variant="outlined" className={styles.schedule} aria-label="停留城市日程">
    <header className={styles.scheduleHeader}>
      <div><h2>沿途日程</h2><p>{dateRange(week, addDays(week, 6))}</p></div>
      <div className={styles.weekControls}>
        <IconButton disabled={week <= firstWeek} onClick={() => setSelectedWeek(addDays(week, -7))} aria-label="前一周"><ArrowBackIcon fontSize="small" /></IconButton>
        <Button variant="outlined" onClick={() => setSelectedWeek(firstWeek)}>旅程开始</Button>
        <IconButton disabled={week >= lastWeek} onClick={() => setSelectedWeek(addDays(week, 7))} aria-label="后一周"><ArrowForwardIcon fontSize="small" /></IconButton>
      </div>
    </header>
    <p className={styles.scheduleHint}>每条色带是一段停留，点击查看详情。浅色表示待到访或不计入足迹。</p>
    <div className={styles.scheduleScroll}>
      <div className={styles.scheduleGrid}>
        <div className={styles.scheduleCorner}>到达顺序</div>
        {dates.map((day, i) => <div key={day} className={`${styles.scheduleDate} ${day < trip.start_date || day > trip.end_date ? styles.outsideTrip : ''}`}><span>周{dayNames[i]}</span><time dateTime={day}>{day.slice(5).replace('-', '/')}</time></div>)}
        {visible.map(({ stay, index, segment }) => <div className={styles.scheduleRow} key={stay.id}>
          <div className={styles.scheduleCity}><span>{String(index + 1).padStart(2, '0')}</span><strong>{stay.city.name}</strong><small title={dateRange(stay.start_date, stay.end_date)}>{dateRange(stay.start_date.slice(5).replace('-', '/'), stay.end_date.slice(5).replace('-', '/'))}</small></div>
          <div className={styles.scheduleTrack}>
            <ButtonBase className={`${styles.stayBar} ${!stay.footprint_active ? styles.quietBar : ''} ${segment!.before ? styles.continuedBefore : ''} ${segment!.after ? styles.continuedAfter : ''}`} style={{ gridColumn: `${segment!.start + 1} / span ${segment!.span}` }}
              aria-label={`查看停留 ${stay.city.name} ${dateRange(stay.start_date, stay.end_date)}`} onClick={() => onSelect(stay)}>
              {segment!.before && <span aria-label="从前一周延续">‹</span>}<span className={styles.barName}>{stay.city.name}</span>{segment!.after && <span aria-label="延续至下一周">›</span>}
            </ButtonBase>
          </div>
        </div>)}
        {!visible.length && <div className={styles.scheduleBlank}>{stays.length ? '这一周没有停留记录' : '还没有停留城市，点击上方按钮添加。'}</div>}
      </div>
    </div>
  </Paper>
}
