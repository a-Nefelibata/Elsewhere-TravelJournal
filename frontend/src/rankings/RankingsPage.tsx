import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useBeforeUnload, useBlocker, useLocation, useNavigate } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import List from '@mui/material/List'
import ListItem from '@mui/material/ListItem'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import useMediaQuery from '@mui/material/useMediaQuery'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import { api } from '../api'
import { DeleteDialog, MaterialDialog } from '../components/Dialog'
import { filterPlaces } from '../footprints/rules'
import type { Footprints } from '../footprints/types'
import { countryName } from '../trips/rules'
import type { Page } from '../trips/types'
import { moveItem, rankingPayload, rankingSnapshot } from './rules'
import type { Ranking, RankingCity, RankingDraft } from './types'
import styles from './Rankings.module.css'

function Failure({ error, retry }: { error: string; retry: () => void }) {
  return <Alert severity="error" action={<Button color="error" onClick={retry}>重试</Button>}>{error}</Alert>
}
function IneligibleBadge() { return <Chip size="small" label="已不计入足迹" className={styles.badge} /> }
function cityRegion(city: RankingCity) { return [countryName(city.country_code, city.country_name), city.region].filter(Boolean).join(' · ') }
function sorted(ranking: Ranking) { return [...ranking.items].sort((a, b) => a.position - b.position) }
function RankingFrame({ title, children, actions, onClose, wide = false }: { title: string; children: ReactNode; actions: ReactNode; onClose: () => void; wide?: boolean }) {
  const id = useId()
  const compact = useMediaQuery('(max-width: 640px)')
  return <Dialog open fullWidth maxWidth={wide ? 'lg' : 'sm'} fullScreen={compact} aria-labelledby={id} onClose={onClose}
    slotProps={{ paper: { className: styles.dialogPaper } }}>
    <DialogTitle id={id} className={styles.dialogTitle}>{title}<IconButton aria-label="关闭表单" onClick={onClose}><CloseIcon /></IconButton></DialogTitle>
    <DialogContent dividers className={styles.dialogContent}>{children}</DialogContent>
    <DialogActions className={styles.footer}>{actions}</DialogActions>
  </Dialog>
}

export function RankingsPage() {
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState<Page<Ranking> | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [editor, setEditor] = useState<Ranking | 'new' | null>(null)
  const [reading, setReading] = useState<Ranking | null>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const limit = 12
  const newButton = useRef<HTMLButtonElement>(null)
  const listRequest = useRef<AbortController | null>(null)
  // Existing bookmarks open the corresponding dialog over the list.
  useEffect(() => {
    if (pathname.replace(/\/$/, '') === '/rankings') return
    const controller = new AbortController()
    const match = /^\/rankings\/(new|[1-9]\d*)(\/edit)?\/?$/.exec(pathname)
    if (match?.[1] === 'new' && !match[2]) { setEditor('new'); navigate('/rankings', { replace: true }) }
    else if (match && match[1] !== 'new') {
      api<Ranking>(`/rankings/${match[1]}`, { signal: controller.signal }).then((record) => {
        if (controller.signal.aborted) return
        if (match[2]) setEditor(record); else setReading(record)
        navigate('/rankings', { replace: true })
      }).catch((failure) => { if (!controller.signal.aborted) { setError(failure.message); navigate('/rankings', { replace: true }) } })
    } else { setError('页面不存在。'); navigate('/rankings', { replace: true }) }
    return () => controller.abort()
  }, [pathname, navigate])
  useEffect(() => {
    const controller = new AbortController()
    listRequest.current = controller
    setError('')
    api<Page<Ranking>>(`/rankings?offset=${offset}&limit=${limit}`, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return
      if (offset && !result.items.length) setOffset(Math.max(0, Math.floor((result.total - 1) / limit) * limit))
      else setData(result)
    }).catch((failure) => { if (!controller.signal.aborted) setError(failure.message) })
    return () => controller.abort()
  }, [offset, reload])
  const saved = (record: Ranking) => {
    const { scrollX, scrollY } = window
    listRequest.current?.abort()
    const isNew = editor === 'new'
    setData((current) => current && { ...current, total: current.total + (isNew ? 1 : 0), items: isNew && offset === 0 ? [record, ...current.items].slice(0, limit) : current.items.map((item) => item.id === record.id ? record : item).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id) })
    setReload((n) => n + 1)
    if (reading?.id === record.id) setReading(record)
    setEditor(null)
    // The edited card and its focus trigger may move to the front of the grid.
    requestAnimationFrame(() => window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' }))
  }
  const deleted = (id: number) => {
    listRequest.current?.abort()
    setEditor(null); setReading(null)
    setData((current) => current && { ...current, total: Math.max(0, current.total - 1), items: current.items.filter((item) => item.id !== id) })
    setReload((n) => n + 1)
    requestAnimationFrame(() => newButton.current?.focus({ preventScroll: true }))
  }
  const changePage = (next: number) => { listRequest.current?.abort(); setData(null); setOffset(next) }
  return <section className={styles.page}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>偏爱有迹可循</p><h1>我的榜单</h1><p className={styles.muted}>为去过的城市排个序，记住偏爱的理由。</p></div>
      <Button ref={newButton} onClick={() => setEditor('new')} variant="contained" startIcon={<AddIcon />}>新建榜单</Button></header>
    {error && <Failure error={error} retry={() => setReload((n) => n + 1)} />}
    {!data ? !error && <p role="status">正在读取榜单…</p> : <>
      {!data.items.length ? <Paper variant="outlined" className={styles.empty}><h2>给回忆一个自己的顺序</h2><p>从已去城市中挑选几座，留下自己的榜单。</p><Button onClick={() => setEditor('new')}>创建第一份榜单</Button></Paper>
        : <div className={styles.grid}>{data.items.map((ranking) => <RankingCard key={ranking.id} ranking={ranking} onEdit={() => setEditor(ranking)} onRead={() => setReading(ranking)} />)}</div>}
      {data.total > limit && <nav className={styles.pagination} aria-label="榜单分页"><Button disabled={!offset} onClick={() => changePage(Math.max(0, offset - limit))}>上一页</Button><span>第 {Math.floor(offset / limit) + 1} / {Math.ceil(data.total / limit)} 页 · 共 {data.total} 份</span><Button disabled={offset + limit >= data.total} onClick={() => changePage(offset + limit)}>下一页</Button></nav>}
    </>}
    {reading && <RankingFrame title={reading.name} onClose={() => setReading(null)} actions={<><Button onClick={() => setReading(null)}>收起</Button><Button variant="contained" onClick={() => setEditor(reading)}>编辑榜单</Button></>}>
      <p className={styles.muted}>共 {reading.items.length} 座城市</p><RankingItems ranking={reading} />
    </RankingFrame>}
    {editor && <RankingEditor key={editor === 'new' ? 'new' : editor.id} record={editor === 'new' ? null : editor} onClose={() => setEditor(null)} onSaved={saved} onDeleted={deleted} />}
  </section>
}

function RankingCard({ ranking, onEdit, onRead }: { ranking: Ranking; onEdit: () => void; onRead: () => void }) {
  const preview = useRef<HTMLUListElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [truncated, setTruncated] = useState(false)
  useEffect(() => {
    const check = () => setTruncated([...(preview.current?.querySelectorAll<HTMLElement>('.MuiListItemText-primary, .MuiListItemText-secondary') || []), ...(title.current ? [title.current] : [])].some((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth))
    check()
    const observer = new ResizeObserver(check)
    if (preview.current) observer.observe(preview.current)
    return () => observer.disconnect()
  }, [ranking])
  return <Card component="article" variant="outlined" className={styles.card} aria-label={ranking.name}>
    <header className={styles.cardHeading}><div><h2 ref={title}>{ranking.name}</h2><p className={styles.muted}>{ranking.items.length} 座城市</p></div><Button variant="outlined" size="small" onClick={onEdit} aria-label={`编辑${ranking.name}`}>编辑</Button></header>
    <List ref={preview} disablePadding aria-label="榜单前三名" sx={{ py: 2, flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'repeat(3, 1fr)' }}>
      {sorted(ranking).slice(0, 3).map((item, index) => <ListItem key={item.city_id} disableGutters alignItems="flex-start" sx={{ py: 0.5, minWidth: 0, minHeight: 0 }}>
        <ListItemText primary={index + 1} sx={{ flex: '0 0 36px', m: 0 }} slotProps={{ primary: { sx: { fontSize: 16, color: '#875b63' } } }} />
        <ListItemText primary={item.city.name} secondary={item.reason || '还没有写下理由。'} sx={{ m: 0, minWidth: 0 }}
          slotProps={{ primary: { noWrap: true, sx: { fontSize: 15, fontWeight: 600 } },
            secondary: { sx: { fontSize: 13, lineHeight: 1.65, mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' } } }} />
      </ListItem>)}
    </List>
    <div>{(ranking.items.length > 3 || truncated) && <Button size="small" onClick={onRead}>查看全部 · 共 {ranking.items.length} 座城市</Button>}</div>
    <footer className={styles.cardFooter}><time dateTime={ranking.updated_at}>最近更新：{new Date(ranking.updated_at).toLocaleDateString('zh-CN')}</time></footer>
  </Card>
}
function RankingItems({ ranking }: { ranking: Ranking }) {
  return <List disablePadding sx={{ mt: 2 }}>{sorted(ranking).map((item, index) => <ListItem key={item.city_id} divider disableGutters alignItems="flex-start" sx={{ py: 2, gap: 2 }}>
    <ListItemText primary={index + 1} sx={{ flex: '0 0 22px' }} slotProps={{ primary: { color: '#875b63' } }} />
    <ListItemText sx={{ minWidth: 0, overflowWrap: 'anywhere' }} primary={item.city.name}
      secondary={<>{cityRegion(item.city)}{!item.eligible && <IneligibleBadge />}<Typography component="span" sx={{ display: 'block', whiteSpace: 'pre-wrap', lineHeight: 1.9, mt: 1, color: 'text.primary' }}>{item.reason || '还没有写下理由。'}</Typography></>}
      slotProps={{ primary: { sx: { fontWeight: 600 } }, secondary: { component: 'div' } }} />
  </ListItem>)}</List>
}

function RankingEditor({ record, onClose, onSaved, onDeleted }: { record: Ranking | null; onClose: () => void; onSaved: (value: Ranking) => void; onDeleted: (id: number) => void }) {
  const [form, setForm] = useState<RankingDraft>(() => ({ name: record?.name || '', items: record ? sorted(record) : [] }))
  const baseline = useRef(rankingSnapshot(form))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [cities, setCities] = useState<RankingCity[] | null>(null)
  const [cityError, setCityError] = useState('')
  const [cityReload, setCityReload] = useState(0)
  const [query, setQuery] = useState('')
  const saving = useRef(false)
  const allowLeave = useRef(false)
  const dirty = rankingSnapshot(form) !== baseline.current
  const blockedBusy = busy || deleteBusy
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.key !== nextLocation.key && (dirty || blockedBusy) && !allowLeave.current)
  useBeforeUnload(useCallback((event) => { if ((dirty || blockedBusy) && !allowLeave.current) { event.preventDefault(); event.returnValue = '' } }, [dirty, blockedBusy]))
  const requestClose = () => { if (!blockedBusy) dirty ? setClosing(true) : onClose() }
  useEffect(() => {
    const controller = new AbortController()
    setCityError('')
    api<Footprints>('/footprints', { signal: controller.signal }).then((result) => { if (!controller.signal.aborted) setCities(result.cities) }).catch((failure) => { if (!controller.signal.aborted) setCityError(failure.message) })
    return () => controller.abort()
  }, [cityReload])
  const save = async () => {
    if (saving.current) return
    let payload
    try { payload = rankingPayload(form) } catch (failure) { setError((failure as Error).message); return }
    saving.current = true; setBusy(true); setError('')
    try {
      const result = await api<Ranking>(record ? `/rankings/${record.id}` : '/rankings', { method: record ? 'PUT' : 'POST', body: JSON.stringify(payload) })
      allowLeave.current = true; onSaved(result)
    } catch (failure) { setError(failure instanceof Error ? failure.message : '保存失败，请重试。'); saving.current = false; setBusy(false) }
  }
  const selected = new Set(form.items.map((item) => item.city_id))
  // Keep historical selections visible; once removed, ineligible cities cannot be added again.
  const choices = [...(cities || []), ...form.items.filter((item) => !(cities || []).some((city) => city.id === item.city_id)).map((item) => item.city)]
  const candidates = filterPlaces(choices, query)
  const toggle = (city: RankingCity) => setForm((current) => ({ ...current, items: current.items.some((item) => item.city_id === city.id) ? current.items.filter((item) => item.city_id !== city.id) : current.items.length < 500 ? [...current.items, { city_id: city.id, city, reason: '', position: current.items.length + 1, eligible: true }] : current.items }))
  return <>
    <RankingFrame title={record ? '编辑榜单' : '新建榜单'} wide onClose={requestClose} actions={<>
      {record && <Button color="error" className={styles.deleteButton} disabled={blockedBusy} onClick={() => setDeleting(true)}>删除榜单</Button>}
      <Button disabled={blockedBusy} onClick={requestClose}>取消</Button><Button variant="contained" type="submit" form="ranking-form" loading={busy}>保存</Button>
    </>}>
      <form id="ranking-form" onSubmit={(event) => { event.preventDefault(); void save() }}>
        <fieldset disabled={blockedBusy} className={styles.fields}>
          <TextField label="榜单名称" required fullWidth autoFocus value={form.name} slotProps={{ htmlInput: { maxLength: 200 } }} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          {error && <Alert severity="error">{error} 当前编辑内容仍保留。</Alert>}
          <div className={styles.columns}>
            <section className={styles.candidates}><h3>选择城市</h3><TextField label="搜索城市或国家" size="small" fullWidth value={query} onChange={(event) => setQuery(event.target.value)} />
              {cityError ? <Failure error={cityError} retry={() => setCityReload((n) => n + 1)} /> : !cities ? <p role="status">正在读取已去城市…</p> : <List className={styles.cityList} disablePadding aria-label="可选城市">{candidates.map((city) => <ListItem key={city.id} disablePadding>
                <ListItemButton component="label" role={undefined} tabIndex={-1} selected={selected.has(city.id)}
                  disabled={blockedBusy || (!selected.has(city.id) && form.items.length >= 500)} sx={{ px: 1, gap: 1, borderRadius: 1 }}>
                  <ListItemIcon sx={{ minWidth: 32 }}><Checkbox size="small" edge="start" checked={selected.has(city.id)}
                    disabled={blockedBusy || (!selected.has(city.id) && form.items.length >= 500)} onChange={() => toggle(city)} slotProps={{ input: { 'aria-label': city.name } }} /></ListItemIcon>
                  <ListItemText primary={city.name} sx={{ minWidth: 0 }} slotProps={{ primary: { sx: { fontSize: 14 }, noWrap: true, title: city.name } }} />
                  <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right', maxWidth: '50%', overflowWrap: 'anywhere' }}>{cityRegion(city)}</Typography>
                </ListItemButton>
              </ListItem>)}{!candidates.length && <ListItem><ListItemText secondary={query.trim() ? '没有匹配的城市。' : '还没有可选择的已去城市。'} /></ListItem>}</List>}

              <p className={styles.muted}>仅可选择已去的城市，至少选择 1 座。</p>
            </section>
            <section className={styles.selection}><h3>已选 {form.items.length} 座 <small>上榜理由选填</small></h3>
              {form.items.length >= 500 && <Alert severity="warning">已达到 500 座城市上限。</Alert>}
              <ol className={styles.selectedItems}>{form.items.map((item, index) => <Paper component="li" variant="outlined" key={item.city_id} className={styles.selectedItem}>
                <div className={styles.selectedHeading}><span className={styles.rank}>{index + 1}</span><strong>{item.city.name}</strong><div className={styles.itemActions}>
                  <Button size="small" aria-label={`上移${item.city.name}`} disabled={index === 0} onClick={() => setForm({ ...form, items: moveItem(form.items, index, -1) })}>上移</Button>
                  <Button size="small" aria-label={`下移${item.city.name}`} disabled={index === form.items.length - 1} onClick={() => setForm({ ...form, items: moveItem(form.items, index, 1) })}>下移</Button>
                  <Button size="small" color="inherit" aria-label={`移除${item.city.name}`} onClick={() => toggle(item.city)}>移除</Button>
                </div></div>
                {!item.eligible && <IneligibleBadge />}
                <TextField label={`${item.city.name}的上榜理由（可选）`} fullWidth multiline minRows={1} value={item.reason} slotProps={{ htmlInput: { maxLength: 2000 } }}
                  onChange={(event) => setForm({ ...form, items: form.items.map((entry) => entry.city_id === item.city_id ? { ...entry, reason: event.target.value } : entry) })} />
              </Paper>)}</ol>{!form.items.length && <p className={styles.emptySelection}>从左侧勾选城市，按你偏爱的顺序排列。</p>}
            </section>
          </div>
        </fieldset>
      </form>
    </RankingFrame>
    {(closing || blocker.state === 'blocked') && <MaterialDialog title={blockedBusy ? '正在保存' : '放弃未保存的修改？'} alert onClose={() => { setClosing(false); if (blocker.state === 'blocked') blocker.reset() }}>
      <p>{blockedBusy ? '请等待操作完成后再离开。' : '当前有未保存的修改，关闭将丢失这些修改。'}</p><div className={styles.confirmActions}>
        {!blockedBusy && <Button color="error" onClick={() => { allowLeave.current = true; if (blocker.state === 'blocked') { onClose(); blocker.proceed() } else onClose() }}>放弃修改并离开</Button>}
        <Button variant="contained" onClick={() => { setClosing(false); if (blocker.state === 'blocked') blocker.reset() }}>继续编辑</Button>
      </div>
    </MaterialDialog>}
    {deleting && record && <DeleteDialog material title={`删除「${record.name}」？`} description="删除后无法恢复，榜单中的城市排名和上榜理由将一并删除。已去过的城市记录不受影响。" onClose={() => setDeleting(false)} onDelete={async () => {
      setDeleteBusy(true)
      try { await api(`/rankings/${record.id}`, { method: 'DELETE' }); allowLeave.current = true; onDeleted(record.id) }
      finally { setDeleteBusy(false) }
    }} />}
  </>
}
