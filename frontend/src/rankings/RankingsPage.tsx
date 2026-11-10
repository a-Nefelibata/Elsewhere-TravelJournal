import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import Chip from '@mui/material/Chip'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import AddIcon from '@mui/icons-material/Add'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import { api } from '../api'
import { DeleteDialog, MaterialDialog } from '../components/Dialog'
import { filterPlaces } from '../footprints/rules'
import type { Footprints } from '../footprints/types'
import { countryName } from '../trips/rules'
import type { Page } from '../trips/types'
import { moveItem, rankingPayload, rankingSnapshot } from './rules'
import type { Ranking, RankingCity, RankingDraft } from './types'
import styles from './Rankings.module.css'
import forms from '../trips/Trips.module.css'

function CityLabel({ city }: { city: RankingCity }) {
  return <><strong>{city.name}</strong><span className={styles.muted}>{[countryName(city.country_code, city.country_name), city.region].filter(Boolean).join(' · ')}</span></>
}

function Failure({ error, retry }: { error: string; retry: () => void }) {
  return <Alert severity="error" action={<Button color="error" onClick={retry}>重试</Button>}>{error}</Alert>
}

function IneligibleBadge() {
  return <Chip className={styles.badge} size="small" label="已不计入足迹" />
}

export function RankingsPage() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/$/, '')
  const match = /^\/rankings\/(new|[1-9]\d*)(\/edit)?$/.exec(path)
  return <section className={styles.page}>{path === '/rankings' ? <RankingList /> : match && !(match[1] === 'new' && match[2]) ? (
    match[1] === 'new' || match[2] ? <RankingEditor rankingId={match[1]} /> : <RankingDetail key={match[1]} rankingId={match[1]} />
  ) : <Alert severity="info">页面不存在。<Button component={Link} to="/rankings">返回我的榜单</Button></Alert>}</section>
}

function RankingList() {
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState<Page<Ranking> | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const limit = 12
  useEffect(() => {
    const controller = new AbortController()
    setData(null); setError('')
    api<Page<Ranking>>(`/rankings?offset=${offset}&limit=${limit}`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return
      if (offset && !result.items.length) setOffset(Math.max(0, Math.floor((result.total - 1) / limit) * limit))
      else setData(result)
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [offset, reload])
  return <>
    <header className={styles.heading}>
      <div><p className={styles.eyebrow}>偏爱有迹可循</p><h1>我的榜单</h1><p className={styles.muted}>为去过的城市排个序，记住偏爱的理由。</p></div>
      <Button component={Link} to="/rankings/new" variant="contained" startIcon={<AddIcon />}>新建榜单</Button>
    </header>
    {error ? <Failure error={error} retry={() => setReload((value) => value + 1)} /> : !data ? <p role="status">正在读取榜单…</p> : <>
      {!data.items.length ? <Paper variant="outlined" className={styles.empty}>
        <h2>给回忆一个自己的顺序</h2><p>还没有榜单。从已去城市中选几座，或先保存一个空榜单。</p>
        <Button component={Link} to="/rankings/new">创建第一份榜单</Button>
      </Paper> : <div className={styles.grid}>{data.items.map((ranking) => <Card variant="outlined" className={styles.card} key={ranking.id}>
        <CardActionArea component={Link} className={styles.cardLink} to={`/rankings/${ranking.id}`}>
          <div className={styles.cardTitle}><h2>{ranking.name}</h2><Chip size="small" variant="outlined" label={`${ranking.items.length} 座城市`} /></div>
          {ranking.items.length ? <ol className={styles.preview}>{[...ranking.items].sort((a, b) => a.position - b.position).slice(0, 3).map((item) => <li key={item.city_id}><span>{item.city.name}</span>{!item.eligible && <IneligibleBadge />}</li>)}</ol> : <p className={styles.muted}>暂未添加城市</p>}
          <span className={styles.muted}>创建于 {new Date(ranking.created_at).toLocaleDateString('zh-CN')}</span>
        </CardActionArea>
      </Card>)}</div>}
      {data.total > limit && <nav className={styles.pagination} aria-label="榜单分页">
        <Button variant="outlined" disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - limit))}>上一页</Button>
        <span>第 {Math.floor(offset / limit) + 1} / {Math.ceil(data.total / limit)} 页 · 共 {data.total} 份</span>
        <Button variant="outlined" disabled={offset + limit >= data.total} onClick={() => setOffset((value) => value + limit)}>下一页</Button>
      </nav>}
    </>}
  </>
}

function RankingDetail({ rankingId }: { rankingId: string }) {
  const navigate = useNavigate()
  const [record, setRecord] = useState<Ranking | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [deleting, setDeleting] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    api<Ranking>(`/rankings/${rankingId}`, { signal: controller.signal }).then(setRecord).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [rankingId, reload])
  return <>
    <Button component={Link} className={styles.backLink} to="/rankings" startIcon={<ArrowBackIcon />}>我的榜单</Button>
    {error ? <Failure error={error} retry={() => { setError(''); setReload((value) => value + 1) }} /> : !record ? <p role="status">正在读取榜单…</p> : <>
      <header className={styles.heading}>
        <div><p className={styles.eyebrow}>属于我的城市次序</p><h1>{record.name}</h1><p className={styles.muted}>{record.items.length} 座城市</p></div>
        <div className={styles.actions}>
          <Button component={Link} to={`/rankings/${record.id}/edit`} variant="contained">编辑榜单</Button>
          <Button variant="outlined" color="error" onClick={() => setDeleting(true)}>删除</Button>
        </div>
      </header>
      {!record.items.length && <Paper variant="outlined" className={styles.empty}>
        <p>这份榜单还没有城市。</p><Button component={Link} to={`/rankings/${record.id}/edit`}>添加已去城市</Button>
      </Paper>}
      <ol className={styles.items}>{[...record.items].sort((a, b) => a.position - b.position).map((item, index) => <Paper component="li" variant="outlined" className={styles.item} key={item.city_id}>
        <span className={styles.rank}>{index + 1}</span>
        <div className={styles.itemContent}>
          <CityLabel city={item.city} />{!item.eligible && <IneligibleBadge />}
          <p className={styles.reason}>{item.reason || '还没有写下理由。'}</p>
          <Button component={Link} endIcon={<ArrowForwardIcon />} to={`/?city=${item.city_id}`}>查看城市足迹</Button>
        </div>
      </Paper>)}</ol>
      {deleting && <DeleteDialog material title="删除这份榜单？" description={`将删除「${record.name}」及其中的排序和理由。旅程与城市记录会保留。`} onClose={() => setDeleting(false)} onDelete={async () => { await api(`/rankings/${record.id}`, { method: 'DELETE' }); navigate('/rankings') }} />}
    </>}
  </>
}

function RankingEditor({ rankingId }: { rankingId: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState<RankingDraft | null>(null)
  const [baseline, setBaseline] = useState('')
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const [cities, setCities] = useState<RankingCity[] | null>(null)
  const [cityError, setCityError] = useState('')
  const [cityReload, setCityReload] = useState(0)
  const [query, setQuery] = useState('')
  const loadedId = useRef<string | null>(null)
  const lastSaved = useRef<RankingDraft | null>(null)
  const saving = useRef(false)
  const replacement = useRef('')
  const dirty = !!form && rankingSnapshot(form) !== baseline
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search || currentLocation.hash !== nextLocation.hash)
    && (dirty || busy) && nextLocation.pathname !== replacement.current)
  useBeforeUnload(useCallback((event) => { if (dirty || busy) { event.preventDefault(); event.returnValue = '' } }, [dirty, busy]))
  useEffect(() => { replacement.current = '' }, [location])
  useEffect(() => {
    if (loadedId.current === rankingId) return
    const controller = new AbortController()
    setForm(null); setLoadError(''); setError('')
    const load = rankingId === 'new' ? Promise.resolve({ name: '', items: [] } as RankingDraft) : api<Ranking>(`/rankings/${rankingId}`, { signal: controller.signal })
    load.then((record) => {
      if (controller.signal.aborted) return
      const input = { name: record.name, items: [...record.items].sort((a, b) => a.position - b.position) }
      loadedId.current = rankingId; lastSaved.current = structuredClone(input); setForm(input); setBaseline(rankingSnapshot(input))
    }).catch((failure) => { if (!controller.signal.aborted) setLoadError(failure.message) })
    return () => controller.abort()
  }, [rankingId, reload])
  useEffect(() => {
    const controller = new AbortController()
    setCityError('')
    api<Footprints>('/footprints', { signal: controller.signal }).then((result) => { if (!controller.signal.aborted) setCities(result.cities) }).catch((failure) => { if (!controller.signal.aborted) setCityError(failure.message) })
    return () => controller.abort()
  }, [cityReload])
  const save = async () => {
    if (!form || saving.current) return
    let payload
    try { payload = rankingPayload(form) } catch (failure) { setError((failure as Error).message); return }
    const submittedSnapshot = rankingSnapshot(payload)
    saving.current = true; setBusy(true); setError('')
    try {
      const isNew = loadedId.current === 'new'
      const result = await api<Ranking>(isNew ? '/rankings' : `/rankings/${loadedId.current}`, { method: isNew ? 'POST' : 'PUT', body: JSON.stringify(payload) })
      setBaseline(submittedSnapshot)
      lastSaved.current = { name: result.name, items: [...result.items].sort((a, b) => a.position - b.position) }
      // Keep edits made during the request; only refresh server-owned eligibility.
      setForm((current) => current && { ...current, items: current.items.map((item) => ({ ...item, eligible: result.items.find((saved) => saved.city_id === item.city_id)?.eligible ?? item.eligible })) })
      if (isNew) {
        loadedId.current = String(result.id)
        replacement.current = `/rankings/${result.id}/edit`
        navigate(replacement.current, { replace: true })
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : '保存失败，请重试。') }
    finally { saving.current = false; setBusy(false) }
  }
  if (!form) return <>
    <Button component={Link} className={styles.backLink} to="/rankings" startIcon={<ArrowBackIcon />}>我的榜单</Button>
    {loadError ? <Failure error={loadError} retry={() => setReload((value) => value + 1)} /> : <p role="status">正在读取榜单…</p>}
  </>
  const selected = new Set(form.items.map((item) => item.city_id))
  const candidates = filterPlaces(cities || [], query).filter((city) => !selected.has(city.id))
  return <>
    <Paper variant="outlined" className={styles.saveBar}>
      <Button component={Link} to="/rankings" startIcon={<ArrowBackIcon />}>我的榜单</Button>
      <div className={styles.actions}>
        <Chip size="small" variant="outlined" role="status" color={error ? 'error' : 'default'}
          sx={dirty && !error ? { color: '#885b63', borderColor: 'secondary.main' } : undefined}
          label={busy ? '保存中…' : error ? '保存失败' : dirty ? '未保存' : loadedId.current === 'new' ? '未修改' : '已保存'} />
        {loadedId.current !== 'new' && <Button component={Link} to={`/rankings/${loadedId.current}`} variant="outlined">查看榜单</Button>}
        <Button type="submit" form="ranking-form" variant="contained" disabled={busy}>{busy ? '保存中…' : '保存榜单'}</Button>
      </div>
    </Paper>
    <header className={styles.heading}><div><p className={styles.eyebrow}>为偏爱留下理由</p><h1>{loadedId.current === 'new' ? '新建榜单' : '编辑榜单'}</h1></div></header>
    {error && <Alert severity="error">{error} 当前编辑内容仍保留，可重新保存。</Alert>}
    <form id="ranking-form" className={styles.editor} onSubmit={(event) => { event.preventDefault(); void save() }}>
      <TextField label="榜单名称" className={styles.nameField} required placeholder="例如：还想再去的城市" value={form.name}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 200 } }} onChange={(event) => setForm({ ...form, name: event.target.value })} />
      <p className={styles.muted}>城市与理由统一手动保存。空榜单也可以保存；上移、下移可调整顺序。</p>
      <ol className={styles.items}>{form.items.map((item, index) => <Paper component="li" variant="outlined" className={styles.item} key={item.city_id}>
        <span className={styles.rank}>{index + 1}</span>
        <div className={styles.itemContent}>
          <CityLabel city={item.city} />
          {!item.eligible && <><IneligibleBadge /><p className={styles.muted}>可保留这条城市和理由；移除后须重新获得有效足迹才能添加。</p></>}
          <TextField label="上榜理由（可选）" multiline rows={3} value={item.reason}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 2000 } }}
            onChange={(event) => setForm((current) => current && { ...current, items: current.items.map((entry) => entry.city_id === item.city_id ? { ...entry, reason: event.target.value } : entry) })} />
          <div className={styles.actions}>
            <Button type="button" variant="outlined" size="small" startIcon={<ArrowUpwardIcon />} aria-label={`上移${item.city.name}`} disabled={index === 0}
              onClick={() => setForm((current) => current && { ...current, items: moveItem(current.items, index, -1) })}>上移</Button>
            <Button type="button" variant="outlined" size="small" startIcon={<ArrowDownwardIcon />} aria-label={`下移${item.city.name}`} disabled={index === form.items.length - 1}
              onClick={() => setForm((current) => current && { ...current, items: moveItem(current.items, index, 1) })}>下移</Button>
            <Button type="button" variant="outlined" size="small" color="error" aria-label={`移除${item.city.name}`}
              onClick={() => setForm((current) => current && { ...current, items: current.items.filter((entry) => entry.city_id !== item.city_id) })}>移除</Button>
          </div>
        </div>
      </Paper>)}</ol>
      {!form.items.length && <Paper component="p" variant="outlined" className={styles.empty}>还没有城市，从下方的已去城市中添加。</Paper>}
    </form>
    <section className={styles.candidates}>
      <h2>添加已去城市</h2><p className={styles.muted}>候选来自已到访且计入足迹的城市，同一榜单不重复添加。</p>
      {form.items.length >= 500 && <Alert severity="warning" role="status">已达到每份榜单 500 座城市的保存上限，请先移除城市再添加。</Alert>}
      <TextField label="搜索城市或国家" className={styles.searchField} size="small" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder="名称、别名、国家或地区" slotProps={{ inputLabel: { shrink: true } }} />
      {cityError ? <Failure error={cityError} retry={() => setCityReload((value) => value + 1)} /> : !cities ? <p role="status">正在读取已去城市…</p> : !cities.length ? <p>还没有有效足迹。<Button component={Link} to="/trips">去旅程添加到访记录</Button></p> : !candidates.length ? <p>{query.trim() ? '没有匹配的可添加城市。' : '所有已去城市都已添加。'}</p> : <ul className={styles.cityList}>{candidates.map((city) => <Paper component="li" variant="outlined" key={city.id}>
        <div className={styles.itemContent}><CityLabel city={city} /></div>
        <Button type="button" variant="outlined" startIcon={<AddIcon />} aria-label={`添加${city.name}`} disabled={form.items.length >= 500}
          onClick={() => setForm((current) => current && current.items.length < 500 && !current.items.some((item) => item.city_id === city.id) ? { ...current, items: [...current.items, { city_id: city.id, city, reason: '', position: current.items.length, eligible: true }] } : current)}>添加</Button>
      </Paper>)}</ul>}
    </section>
    {blocker.state === 'blocked' && <MaterialDialog title={busy ? '正在保存' : '放弃未保存的修改？'} alert onClose={() => blocker.reset()}>
      <p>{busy ? '请等待保存结果后再离开。' : '当前有未保存的修改，离开将丢失这些修改。'}</p>
      <footer className={forms.materialActions}>
        {!busy && <Button variant="contained" color="error" onClick={() => { if (lastSaved.current) setForm(structuredClone(lastSaved.current)); setError(''); blocker.proceed() }}>放弃修改并离开</Button>}
        <Button variant="contained" onClick={() => blocker.reset()}>继续编辑</Button>
      </footer>
    </MaterialDialog>}
  </>
}
