import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { DeleteDialog, Dialog } from '../components/Dialog'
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
  return <div className={styles.notice} role="alert"><p>{error}</p><button onClick={retry}>重试</button></div>
}

export function RankingsPage() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/$/, '')
  const match = /^\/rankings\/(new|[1-9]\d*)(\/edit)?$/.exec(path)
  return <section className={styles.page}>{path === '/rankings' ? <RankingList /> : match && !(match[1] === 'new' && match[2]) ? (
    match[1] === 'new' || match[2] ? <RankingEditor rankingId={match[1]} /> : <RankingDetail key={match[1]} rankingId={match[1]} />
  ) : <p>页面不存在。<Link to="/rankings">返回我的榜单</Link></p>}</section>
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
    <header className={styles.heading}><div><p className={styles.eyebrow}>偏爱有迹可循</p><h1>我的榜单</h1><p className={styles.muted}>为去过的城市排个序，记住偏爱的理由。</p></div><Link className={styles.primaryLink} to="/rankings/new">＋ 新建榜单</Link></header>
    {error ? <Failure error={error} retry={() => setReload((value) => value + 1)} /> : !data ? <p role="status">正在读取榜单…</p> : <>
      {!data.items.length ? <div className={styles.empty}><h2>给回忆一个自己的顺序</h2><p>还没有榜单。从已去城市中选几座，或先保存一个空榜单。</p><Link to="/rankings/new">创建第一份榜单</Link></div> : <div className={styles.grid}>{data.items.map((ranking) => <Link className={styles.card} key={ranking.id} to={`/rankings/${ranking.id}`}>
        <div className={styles.cardTitle}><h2>{ranking.name}</h2><span>{ranking.items.length} 座城市</span></div>
        {ranking.items.length ? <ol className={styles.preview}>{[...ranking.items].sort((a, b) => a.position - b.position).slice(0, 3).map((item) => <li key={item.city_id}><span>{item.city.name}</span>{!item.eligible && <small>已不计入足迹</small>}</li>)}</ol> : <p className={styles.muted}>暂未添加城市</p>}
        <span className={styles.muted}>创建于 {new Date(ranking.created_at).toLocaleDateString('zh-CN')}</span>
      </Link>)}</div>}
      {data.total > limit && <nav className={styles.pagination} aria-label="榜单分页"><button disabled={offset === 0} onClick={() => setOffset((value) => Math.max(0, value - limit))}>上一页</button><span>第 {Math.floor(offset / limit) + 1} / {Math.ceil(data.total / limit)} 页 · 共 {data.total} 份</span><button disabled={offset + limit >= data.total} onClick={() => setOffset((value) => value + limit)}>下一页</button></nav>}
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
    <Link to="/rankings">← 我的榜单</Link>
    {error ? <Failure error={error} retry={() => { setError(''); setReload((value) => value + 1) }} /> : !record ? <p role="status">正在读取榜单…</p> : <>
      <header className={styles.heading}><div><p className={styles.eyebrow}>属于我的城市次序</p><h1>{record.name}</h1><p className={styles.muted}>{record.items.length} 座城市</p></div><div className={styles.actions}><Link className={styles.primaryLink} to={`/rankings/${record.id}/edit`}>编辑榜单</Link><button className={forms.danger} onClick={() => setDeleting(true)}>删除</button></div></header>
      {!record.items.length && <div className={styles.empty}><p>这份榜单还没有城市。</p><Link to={`/rankings/${record.id}/edit`}>添加已去城市</Link></div>}
      <ol className={styles.items}>{[...record.items].sort((a, b) => a.position - b.position).map((item, index) => <li className={styles.item} key={item.city_id}><span className={styles.rank}>{index + 1}</span><div className={styles.itemContent}><CityLabel city={item.city} />{!item.eligible && <span className={styles.badge}>已不计入足迹</span>}<p className={styles.reason}>{item.reason || '还没有写下理由。'}</p><Link to={`/?city=${item.city_id}`}>查看城市足迹 →</Link></div></li>)}</ol>
      {deleting && <DeleteDialog title="删除这份榜单？" description={`将删除「${record.name}」及其中的排序和理由。旅程与城市记录会保留。`} onClose={() => setDeleting(false)} onDelete={async () => { await api(`/rankings/${record.id}`, { method: 'DELETE' }); navigate('/rankings') }} />}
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
  if (!form) return <><Link to="/rankings">← 我的榜单</Link>{loadError ? <Failure error={loadError} retry={() => setReload((value) => value + 1)} /> : <p role="status">正在读取榜单…</p>}</>
  const selected = new Set(form.items.map((item) => item.city_id))
  const candidates = filterPlaces(cities || [], query).filter((city) => !selected.has(city.id))
  return <>
    <div className={styles.saveBar}><Link to="/rankings">← 我的榜单</Link><div className={styles.actions}><span role="status">{busy ? '保存中…' : error ? '保存失败' : dirty ? '未保存' : loadedId.current === 'new' ? '未修改' : '已保存'}</span>{loadedId.current !== 'new' && <Link to={`/rankings/${loadedId.current}`}>查看榜单</Link>}<button className={forms.primary} form="ranking-form" disabled={busy}>{busy ? '保存中…' : '保存榜单'}</button></div></div>
    <header className={styles.heading}><div><p className={styles.eyebrow}>为偏爱留下理由</p><h1>{loadedId.current === 'new' ? '新建榜单' : '编辑榜单'}</h1></div></header>
    {error && <p className={styles.error} role="alert">{error} 当前编辑内容仍保留，可重新保存。</p>}
    <form id="ranking-form" className={styles.editor} onSubmit={(event) => { event.preventDefault(); void save() }}>
      <label className={styles.nameField}>榜单名称<input required maxLength={200} placeholder="例如：还想再去的城市" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      <p className={styles.muted}>城市与理由统一手动保存。空榜单也可以保存；上移、下移可调整顺序。</p>
      <ol className={styles.items}>{form.items.map((item, index) => <li className={styles.item} key={item.city_id}><span className={styles.rank}>{index + 1}</span><div className={styles.itemContent}><CityLabel city={item.city} />{!item.eligible && <><span className={styles.badge}>已不计入足迹</span><p className={styles.muted}>可保留这条城市和理由；移除后须重新获得有效足迹才能添加。</p></>}<label>上榜理由（可选）<textarea rows={3} maxLength={2000} value={item.reason} onChange={(event) => setForm((current) => current && { ...current, items: current.items.map((entry) => entry.city_id === item.city_id ? { ...entry, reason: event.target.value } : entry) })} /></label><div className={styles.actions}><button type="button" aria-label={`上移${item.city.name}`} disabled={index === 0} onClick={() => setForm((current) => current && { ...current, items: moveItem(current.items, index, -1) })}>↑ 上移</button><button type="button" aria-label={`下移${item.city.name}`} disabled={index === form.items.length - 1} onClick={() => setForm((current) => current && { ...current, items: moveItem(current.items, index, 1) })}>↓ 下移</button><button type="button" className={forms.danger} aria-label={`移除${item.city.name}`} onClick={() => setForm((current) => current && { ...current, items: current.items.filter((entry) => entry.city_id !== item.city_id) })}>移除</button></div></div></li>)}</ol>
      {!form.items.length && <p className={styles.empty}>还没有城市，从下方的已去城市中添加。</p>}
    </form>
    <section className={styles.candidates}><h2>添加已去城市</h2><p className={styles.muted}>候选来自已到访且计入足迹的城市，同一榜单不重复添加。</p>{form.items.length >= 500 && <p role="status">已达到每份榜单 500 座城市的保存上限，请先移除城市再添加。</p>}<label>搜索城市或国家<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="名称、别名、国家或地区" /></label>
      {cityError ? <Failure error={cityError} retry={() => setCityReload((value) => value + 1)} /> : !cities ? <p role="status">正在读取已去城市…</p> : !cities.length ? <p>还没有有效足迹。<Link to="/trips">去旅程添加到访记录</Link></p> : !candidates.length ? <p>{query.trim() ? '没有匹配的可添加城市。' : '所有已去城市都已添加。'}</p> : <ul className={styles.cityList}>{candidates.map((city) => <li key={city.id}><div className={styles.itemContent}><CityLabel city={city} /></div><button type="button" aria-label={`添加${city.name}`} disabled={form.items.length >= 500} onClick={() => setForm((current) => current && current.items.length < 500 && !current.items.some((item) => item.city_id === city.id) ? { ...current, items: [...current.items, { city_id: city.id, city, reason: '', position: current.items.length, eligible: true }] } : current)}>＋ 添加</button></li>)}</ul>}
    </section>
    {blocker.state === 'blocked' && <Dialog title={busy ? '正在保存' : '放弃未保存的修改？'} alert onClose={() => blocker.reset()}><p>{busy ? '请等待保存结果后再离开。' : '当前有未保存的修改，离开将丢失这些修改。'}</p><footer className={forms.formActions}>{!busy && <button className={forms.danger} onClick={() => { if (lastSaved.current) setForm(structuredClone(lastSaved.current)); setError(''); blocker.proceed() }}>放弃修改并离开</button>}<button className={forms.primary} onClick={() => blocker.reset()}>继续编辑</button></footer></Dialog>}
  </>
}
