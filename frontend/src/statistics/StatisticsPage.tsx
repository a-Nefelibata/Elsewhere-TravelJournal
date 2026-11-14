import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import MuiLink from '@mui/material/Link'
import Modal from '@mui/material/Modal'
import Paper from '@mui/material/Paper'
import { PieChart } from '@mui/x-charts/PieChart'
import { LineChart, type LineChartProps } from '@mui/x-charts/LineChart'
import { ChartsTooltipContainer, useAxesTooltip } from '@mui/x-charts/ChartsTooltip'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { zhCN } from '@mui/x-date-pickers/locales'
import dayjs, { type Dayjs } from 'dayjs'
import 'dayjs/locale/zh-cn'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { api } from '../api'
import { countryName, dateRange } from '../trips/rules'
import type { City, Trip } from '../trips/types'
import type { FootprintCountry } from '../footprints/types'
import styles from './Statistics.module.css'

type Continent = { code: string; country_count: number; percentage: number; countries: FootprintCountry[]; trips: Trip[] }
type Month = { month: string; city_count: number; cities: City[]; trips: Trip[] }
type Statistics = { today: string; start_month: string; end_month: string; continents: Continent[]; months: Month[]; diaries: { trip_id: number; name: string; start_date: string; end_date: string; diary_count: number; word_count: number }[] }
const names: Record<string, string> = { AS: '亚洲', EU: '欧洲', AF: '非洲', NA: '北美洲', SA: '南美洲', OC: '大洋洲', AN: '南极洲' }
const colors = ['#bb8291', '#74866c', '#bd9a66', '#7897a4', '#9d8bb1', '#a6a77e', '#7d868e'] // [灰粉，鼠尾草绿，燕麦黄，靛青，灰紫，黄绿，灰]

function MonthTooltip({ months, onEnter, onLeave }: { months: Month[]; onEnter: () => void; onLeave: () => void }) {
  const axes = useAxesTooltip({ directions: ['x'] })
  const month = axes?.[0] ? months[axes[0].dataIndex] : undefined
  if (!month) return null
  return <ChartsTooltipContainer trigger="axis" anchor="chart" sx={{ pointerEvents: 'auto' }}>
    <Paper variant="outlined" className={styles.monthTooltip} onPointerEnter={onEnter} onPointerLeave={onLeave}>
      <strong>{month.month} | {month.city_count}座城市</strong>
      <div className={styles.tooltipCities}>
        {month.cities.map((city) => <div key={city.id}>{city.name} · {countryName(city.country_code, city.country_name)}</div>)}
        {!month.cities.length && <div>本月暂无到访城市</div>}
      </div>
    </Paper>
  </ChartsTooltipContainer>
}

const firstMonth = dayjs('1950-01-01')
const lastMonth = dayjs('2100-12-31')

function MonthlyCitiesCard({ initialData }: { initialData: Statistics }) {
  const [months, setMonths] = useState(initialData.months)
  const [start, setStart] = useState<Dayjs | null>(() => dayjs(`${initialData.start_month}-01`))
  const [end, setEnd] = useState<Dayjs | null>(() => dayjs(`${initialData.end_month}-01`))
  const [rangeError, setRangeError] = useState('')
  const [queryError, setQueryError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const [tooltipAxis, setTooltipAxis] = useState<NonNullable<LineChartProps['tooltipAxis']>>([])
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const tooltipHovered = useRef(false)
  const keepTooltip = useCallback(() => { tooltipHovered.current = true; clearTimeout(tooltipTimer.current) }, [])
  const hideTooltip = useCallback(() => {
    tooltipHovered.current = false
    clearTimeout(tooltipTimer.current)
    tooltipTimer.current = setTimeout(() => setTooltipAxis([]), 300)
  }, [])
  const renderTooltip = useCallback(() => <MonthTooltip months={months} onEnter={keepTooltip} onLeave={hideTooltip} />, [months, keepTooltip, hideTooltip])
  useEffect(() => () => clearTimeout(tooltipTimer.current), [])

  async function loadMonths(startMonth: string, endMonth: string) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setQueryError(''); setTooltipAxis([])
    clearTimeout(tooltipTimer.current); tooltipHovered.current = false
    try {
      const result = await api<Statistics>(`/statistics?start_month=${startMonth}&end_month=${endMonth}`, { signal: controller.signal })
      if (!controller.signal.aborted) setMonths(result.months)
    } catch (failure) {
      if (!controller.signal.aborted) setQueryError(failure instanceof Error ? failure.message : '月份统计查询失败')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }
  return <Card component="section" variant="outlined" className={`${styles.card} ${styles.full}`} aria-label="每月到访城市" aria-busy={loading}>
      <h2>每月到访城市</h2>
      <form className={styles.range} onSubmit={(e) => {
        e.preventDefault()
        if (!start?.isValid() || !end?.isValid() || start.year() < 1950 || end.year() > 2100 || end.diff(start, 'month') < 0 || end.diff(start, 'month') >= 120) {
          setRangeError('请选择 1950～2100 年内、按先后排列且最多 120 个月的范围。')
          return
        }
        setRangeError('')
        void loadMonths(start.format('YYYY-MM'), end.format('YYYY-MM'))
      }}>
        <DatePicker label="开始月份" views={['month', 'year']} openTo="month" format="YYYY-MM" value={start} onChange={setStart}
          minDate={firstMonth} maxDate={lastMonth} slotProps={{ textField: { required: true, size: 'small' } }} />
        <DatePicker label="结束月份" views={['month', 'year']} openTo="month" format="YYYY-MM" value={end} onChange={setEnd}
          minDate={start?.isValid() && start.isAfter(firstMonth) ? start.startOf('month') : firstMonth} maxDate={lastMonth}
          slotProps={{ textField: { required: true, size: 'small' } }} />
        <Button type="submit" variant="contained" loading={loading}>应用范围</Button>
      </form>
      {queryError && <Alert severity="error" sx={{ mt: 1.5 }}>{queryError}，请重新应用范围重试。</Alert>}
      {rangeError && <Alert severity="error" sx={{ mt: 1.5 }}>{rangeError}</Alert>}
      <p className={styles.note}>范围只影响本卡片，最多 120 个月。扫过折线查看每月到访城市。</p>
      <LineChart height={310} aria-label="每月不同城市数量折线图" hideLegend disableKeyboardNavigation={false}
        xAxis={[{ scaleType: 'point', data: months.map((m) => m.month), tickLabelStyle: { fontSize: 11 } }]}
        yAxis={[{ min: 0, max: Math.max(1, ...months.map((m) => m.city_count)), tickMinStep: 1, valueFormatter: (value: number) => String(value), width: 36 }]}
        series={[{ data: months.map((m) => m.city_count), label: '到访城市', color: '#b87d8e', curve: 'natural', showMark: true }]}
        grid={{ horizontal: true }} axisHighlight={{ x: 'line' }}
        tooltipAxis={tooltipAxis} onTooltipAxisChange={(items) => {
          if (items.length) { clearTimeout(tooltipTimer.current); setTooltipAxis(items) }
          else if (!tooltipHovered.current) hideTooltip()
        }}
        slots={{ tooltip: renderTooltip }} />
      {!months.some((m) => m.city_count) && <p className={styles.empty}>此范围内没有实际到访的城市。</p>}
    </Card>
}

export function StatisticsPage() {
  const [data, setData] = useState<Statistics | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [metric, setMetric] = useState<'diary_count' | 'word_count'>('diary_count')
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setData(null); setSelected(null)
    api<Statistics>('/statistics', { signal: controller.signal }).then((value) => { if (controller.signal.aborted) return; setData(value) }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [retry])
  if (error) return <Alert severity="error" variant="outlined">
    {error}
    <div className={styles.alertActions}>
      <Button variant="outlined" onClick={() => setRetry((n) => n + 1)}>重试统计</Button>
      <Button onClick={() => { setRetry((n) => n + 1) }}>恢复当年范围</Button>
    </div>
  </Alert>
  if (!data) return <Alert severity="info" icon={false} role="status" sx={{ bgcolor: 'background.paper', color: 'text.secondary' }}>正在整理旅行统计…</Alert>
  const total = data.continents.reduce((sum, c) => sum + c.country_count, 0)
  const continent = data.continents.find((c) => c.code === selected)
  const maxDiary = Math.max(1, ...data.diaries.map((d) => d[metric]))
  return <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="zh-cn"
    localeText={zhCN.components.MuiLocalizationProvider.defaultProps.localeText}>
    <div className={styles.layout}>
    <Card component="section" variant="outlined" className={styles.card} aria-label="大洲足迹分布">
      <h2>大洲足迹分布</h2>
      {total ? <div className={styles.distribution}>
        <div className={styles.pie}>
          <PieChart height={250} hideLegend margin={0} disableKeyboardNavigation={false}
            experimentalFeatures={{ keyboardActivation: true }} aria-label="大洲国家分布环形图"
            series={[{ data: data.continents.map((c, i) => ({ id: c.code, value: c.country_count, label: names[c.code], color: colors[i % colors.length] })),
              innerRadius: '52%', outerRadius: '94%', paddingAngle: 2, cornerRadius: 3,
              arcLabel: (item) => `${Math.round(item.value / total * 100)}%`,
              valueFormatter: (item) => `${item.value} 个国家／地区` }]}
            onItemClick={(_, item) => setSelected(data.continents[item.dataIndex].code)}
            sx={{ '& .MuiPieChart-arc': { cursor: 'pointer' }, '& .MuiPieChart-arcLabel': { fill: '#fff', fontSize: 12, fontWeight: 600 } }} />
          <div className={styles.pieCenter} aria-hidden="true"><strong>{total}</strong><span>国家／地区</span></div>
        </div>
        <div className={styles.legend}>{data.continents.map((c, i) => <div key={c.code}><i style={{ background: colors[i % colors.length] }} />{names[c.code]} × {c.country_count}</div>)}</div>
      </div> : <p className={styles.empty}>还没有有效足迹。为旅程添加已到访的城市，开始点亮大洲。</p>}
    </Card>
    <Card component="section" variant="outlined" className={styles.card} aria-label="各旅程日记对比">
      <header>
        <h2>旅程里的文字</h2>
        <ToggleButtonGroup value={metric} exclusive color="primary" size="small" className={styles.metric} aria-label="日记对比指标"
          onChange={(_, next: typeof metric | null) => { if (next !== null) setMetric(next) }}>
          <ToggleButton value="diary_count">篇数</ToggleButton>
          <ToggleButton value="word_count">总字数</ToggleButton>
        </ToggleButtonGroup>
      </header>
      <div className={styles.bars}>{data.diaries.map((d) => <Link key={d.trip_id} to={`/trips/${d.trip_id}?tab=diaries`}><span>{d.name}</span><div className={styles.track}><i style={{ width: `${d[metric] / maxDiary * 100}%` }} /></div><strong>{d[metric]} {metric === 'diary_count' ? '篇' : '字'}</strong></Link>)}</div>{!data.diaries.length && <p className={styles.empty}>还没有旅程。<MuiLink component={Link} to="/trips?new=1">创建旅程</MuiLink>后，在这里回看写下的回忆。</p>}
    </Card>
    <MonthlyCitiesCard initialData={data} />

  </div>
    <Modal open={!!continent} onClose={() => setSelected(null)} aria-labelledby="continent-title">
      <Paper role="dialog" aria-modal="true" aria-labelledby="continent-title" tabIndex={-1} className={styles.continentModal}>
        <h2 id="continent-title">{continent && names[continent.code]}</h2>
        <div className={styles.tripLinks}>{continent?.trips.map((trip) => <Button component={Link} key={trip.id} to={`/trips/${trip.id}`} variant="outlined">
          <span>{trip.name}<small>{dateRange(trip.start_date, trip.end_date)}</small></span>
        </Button>)}{!continent?.trips.length && <p className={styles.empty}>此项没有相关到访记录。</p>}</div>
      </Paper>
    </Modal>
  </LocalizationProvider>
}
