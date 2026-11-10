import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import MuiLink from '@mui/material/Link'
import TextField from '@mui/material/TextField'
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
const colors = ['#74866c', '#bb8291', '#bd9a66', '#7897a4', '#9d8bb1', '#a6a77e', '#7d868e']

export function StatisticsPage() {
  const [data, setData] = useState<Statistics | null>(null)
  const [error, setError] = useState('')
  const [range, setRange] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [rangeError, setRangeError] = useState('')
  const [retry, setRetry] = useState(0)
  const [selected, setSelected] = useState<{ kind: 'continent' | 'month'; id: string } | null>(null)
  const [metric, setMetric] = useState<'diary_count' | 'word_count'>('diary_count')
  const detail = useRef<HTMLElement>(null)
  useEffect(() => { if (selected) detail.current?.focus() }, [selected])
  useEffect(() => {
    const controller = new AbortController()
    setError(''); setData(null); setSelected(null)
    api<Statistics>(`/statistics${range}`, { signal: controller.signal }).then((value) => { setData(value); setStart(value.start_month); setEnd(value.end_month) }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [range, retry])
  if (error) return <Alert severity="error" variant="outlined">
    {error}
    <div className={styles.alertActions}>
      <Button variant="outlined" onClick={() => setRetry((n) => n + 1)}>重试统计</Button>
      <Button onClick={() => { setRange(''); setRetry((n) => n + 1) }}>恢复当年范围</Button>
    </div>
  </Alert>
  if (!data) return <Alert severity="info" icon={false} role="status" sx={{ bgcolor: 'background.paper', color: 'text.secondary' }}>正在整理旅行统计…</Alert>
  const total = data.continents.reduce((sum, c) => sum + c.country_count, 0)
  let offset = 0
  const maxCities = Math.max(1, ...data.months.map((m) => m.city_count))
  const x = (index: number) => 35 + index * 530 / Math.max(1, data.months.length - 1)
  const y = (count: number) => 165 - count / maxCities * 125
  const continent = selected?.kind === 'continent' ? data.continents.find((c) => c.code === selected.id) : undefined
  const month = selected?.kind === 'month' ? data.months.find((m) => m.month === selected.id) : undefined
  const maxDiary = Math.max(1, ...data.diaries.map((d) => d[metric]))
  const choose = (kind: 'continent' | 'month', id: string) => setSelected({ kind, id })
  return <div className={styles.layout}>
    <Card component="section" variant="outlined" className={styles.card} aria-label="大洲足迹分布">
      <h2>大洲足迹分布</h2><p className={styles.note}>全部有效足迹 · 按国家／地区去重</p>
      {total ? <div className={styles.distribution}><svg viewBox="0 0 180 180" aria-label="大洲国家分布环形图">
        <circle cx="90" cy="90" r="65" fill="none" stroke="#e6ddcf" strokeWidth="24" />
        {data.continents.map((c, i) => { const length = c.country_count / total * 100; const current = offset; offset += length; return c.country_count ? <circle key={c.code} cx="90" cy="90" r="65" fill="none" stroke={colors[i % colors.length]} strokeWidth="24" pathLength="100" strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-current} transform="rotate(-90 90 90)" role="button" tabIndex={0} aria-label={`${names[c.code]} ${c.country_count} 个国家，${c.percentage}%`} onClick={() => choose('continent', c.code)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose('continent', c.code) } }}><title>{names[c.code]} · {c.country_count} 个 · {c.percentage}%</title></circle> : null })}
        <text x="90" y="89" textAnchor="middle" className={styles.total}>{total}</text><text x="90" y="111" textAnchor="middle" fontSize="11">国家／地区</text>
      </svg><div className={styles.legend}>{data.continents.map((c, i) => <Button key={c.code} variant="outlined" onClick={() => choose('continent', c.code)}><i style={{ background: colors[i % colors.length] }} />{names[c.code]}<span className={styles.legendCount}>{c.country_count} · {c.percentage}%</span></Button>)}</div></div> : <p className={styles.empty}>还没有有效足迹。为旅程添加已到访的城市，开始点亮大洲。</p>}
    </Card>
    <Card component="section" variant="outlined" className={styles.card} aria-label="每月到访城市">
      <h2>每月到访城市</h2><p className={styles.note}>每月城市去重 · 实际到访截止 {data.today}</p>
      <form className={styles.range} onSubmit={(e) => {
        e.preventDefault()
        const index = (value: string) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5))
        const span = index(end) - index(start)
        if (span < 0 || span >= 120) {
          setRangeError('请选择按先后排列、最多 120 个月的范围。')
          return
        }
        setRangeError('')
        setRange(`?start_month=${start}&end_month=${end}`)
      }}>
        <TextField label="开始月份" size="small" type="month" required value={start} onChange={(e) => setStart(e.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: '0001-01', max: '9999-12' } }} />
        <TextField label="结束月份" size="small" type="month" required value={end} onChange={(e) => setEnd(e.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: start, max: '9999-12' } }} />
        <Button type="submit" variant="contained">应用范围</Button>
      </form>
      {rangeError && <Alert severity="error" sx={{ mt: 1.5 }}>{rangeError}</Alert>}
      <p className={styles.note}>范围只影响本卡片，最多 120 个月。点击月份查看城市与旅程。</p>
      <div className={styles.lineScroll}><svg viewBox="0 0 600 205" aria-label="每月不同城市数量折线图"><line x1="35" y1="165" x2="565" y2="165" stroke="#cfc4b3" /><text x="8" y="42" fontSize="12">{maxCities}</text><text x="12" y="169" fontSize="12">0</text><polyline fill="none" stroke="#b87d8e" strokeWidth="2" points={data.months.map((m, i) => `${x(i)},${y(m.city_count)}`).join(' ')} />{data.months.map((m, i) => <g key={m.month}><circle cx={x(i)} cy={y(m.city_count)} r="6" fill="#b87d8e" stroke="#fffbf3" role="button" tabIndex={0} aria-label={`${m.month}：${m.city_count} 座城市`} onClick={() => choose('month', m.month)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose('month', m.month) } }}><title>{m.month} · {m.city_count} 座城市</title></circle>{(data.months.length <= 12 || i % Math.ceil(data.months.length / 8) === 0) && <text x={x(i)} y="193" textAnchor="middle" fontSize="10">{m.month}</text>}</g>)}</svg></div>
      <Accordion variant="outlined" disableGutters>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} id="statistics-months-summary" aria-controls="statistics-months" sx={{ color: 'primary.main', fontSize: 13 }}>
          按月份查看数值
        </AccordionSummary>
        <AccordionDetails>
          <div className={styles.months}>{data.months.map((m) => <Button key={m.month} variant="outlined" onClick={() => choose('month', m.month)}>{m.month}<strong>{m.city_count} 城市</strong></Button>)}</div>
        </AccordionDetails>
      </Accordion>
      {!data.months.some((m) => m.city_count) && <p className={styles.empty}>此范围内没有实际到访的城市。</p>}
    </Card>
    {(continent || month) && <Card component="section" variant="outlined" ref={detail} tabIndex={-1} className={`${styles.card} ${styles.full}`} aria-label="统计详情">
      <header><h2>{continent ? `${names[continent.code]} · ${continent.country_count} 个国家／地区` : `${month!.month} · ${month!.city_count} 座城市`}</h2><Button variant="outlined" onClick={() => setSelected(null)}>收起详情</Button></header>
      <div className={styles.links}>{continent ? continent.countries.map((c) => <MuiLink component={Link} key={c.code} to={`/?country=${c.code}`}>{countryName(c.code, c.name)} · {c.city_count} 城市</MuiLink>) : month!.cities.map((c) => <MuiLink component={Link} key={c.id} to={`/?city=${c.id}`}>{c.name} · {countryName(c.country_code, c.country_name)}</MuiLink>)}</div>
      <h3>相关旅程</h3><div className={styles.links}>{(continent || month)!.trips.map((t) => <MuiLink component={Link} key={t.id} to={`/trips/${t.id}`}>{t.name}<small>{dateRange(t.start_date, t.end_date)}</small></MuiLink>)}</div>{!(continent || month)!.trips.length && <p>此项没有相关到访记录。</p>}
    </Card>}
    <Card component="section" variant="outlined" className={`${styles.card} ${styles.full}`} aria-label="各旅程日记对比">
      <header>
        <h2>旅程里的文字</h2>
        <ToggleButtonGroup value={metric} exclusive color="primary" size="small" className={styles.metric} aria-label="日记对比指标"
          onChange={(_, next: typeof metric | null) => { if (next !== null) setMetric(next) }}>
          <ToggleButton value="diary_count">篇数</ToggleButton>
          <ToggleButton value="word_count">总字数</ToggleButton>
        </ToggleButtonGroup>
      </header>
      <p className={styles.note}>仅统计已保存且有内容的正文；字数按正文中的字母和数字字符计数，不含标题、图片说明和地点卡片。点击旅程进入日记列表。</p>
      <div className={styles.bars}>{data.diaries.map((d) => <Link key={d.trip_id} to={`/trips/${d.trip_id}?tab=diaries`}><span>{d.name}</span><div className={styles.track}><i style={{ width: `${d[metric] / maxDiary * 100}%` }} /></div><strong>{d[metric]} {metric === 'diary_count' ? '篇' : '字'}</strong></Link>)}</div>{!data.diaries.length && <p className={styles.empty}>还没有旅程。<MuiLink component={Link} to="/trips?new=1">创建旅程</MuiLink>后，在这里回看写下的回忆。</p>}
    </Card>
  </div>
}
