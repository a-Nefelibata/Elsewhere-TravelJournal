import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import Button from '@mui/material/Button'
import ListItemButton from '@mui/material/ListItemButton'
import Paper from '@mui/material/Paper'
import AddIcon from '@mui/icons-material/Add'
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined'
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined'
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined'
import LuggageOutlinedIcon from '@mui/icons-material/LuggageOutlined'
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined'
import { checkHealth } from './api'
import styles from './App.module.css'

const pages = [
  { path: '/', label: '足迹地图', title: '我的足迹', subtitle: '把走过的地方，留在纸上。', Icon: PlaceOutlinedIcon },
  { path: '/trips', label: '我的旅程', title: '我的旅程', subtitle: '一段旅程，一册属于自己的回忆。', Icon: LuggageOutlinedIcon },
  { path: '/statistics', label: '旅行统计', title: '旅行统计', subtitle: '回望那些走过的地方。', Icon: BarChartOutlinedIcon },
  { path: '/rankings', label: '我的榜单', title: '我的榜单', subtitle: '把喜欢的城市，认真收藏。', Icon: EmojiEventsOutlinedIcon },
] as const

type Connection = { status: 'loading' | 'connected' } | { status: 'error'; message: string }

export function App() {
  const { pathname } = useLocation()
  const isTripPage = pathname === '/trips' || pathname.startsWith('/trips/')
  const page = pages.find((item) => item.path === pathname || (item.path === '/rankings' && pathname.startsWith('/rankings/')))
  const PlaceholderIcon = page?.Icon ?? ExploreOutlinedIcon
  const [connection, setConnection] = useState<Connection>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    let active = true
    setConnection({ status: 'loading' })
    checkHealth(controller.signal)
      .then(() => { if (active) setConnection({ status: 'connected' }) })
      .catch((error: unknown) => {
        if (active) setConnection({ status: 'error', message: error instanceof Error && error.name !== 'AbortError' ? error.message : '连接超时，请检查服务后重试。' })
      })
      .finally(() => window.clearTimeout(timeout))
    return () => { active = false; controller.abort(); window.clearTimeout(timeout) }
  }, [attempt])

  return <div className={styles.layout}>
    <a className={styles.skip} href="#main">跳到正文</a>
    <aside className={styles.sidebar}>
      <NavLink to="/" className={styles.brand} aria-label="Elsewhere 时空旅迹首页">
        <ExploreOutlinedIcon className={styles.brandIcon} />
        <span>Elsewhere</span>
        <span>时空旅迹</span>
      </NavLink>
      <nav className={styles.navigation} aria-label="主导航">
        {pages.map(({ path, label, Icon }) => <ListItemButton component={NavLink} key={path} to={path} end={path === '/'} className={styles.navItem}>
          <Icon /><span>{label}</span>
        </ListItemButton>)}
      </nav>
      <p className={styles.sidebarNote}>私人的旅行收藏</p>
    </aside>

    <main className={styles.main} id="main" tabIndex={-1}>
      {!isTripPage && !pathname.startsWith('/rankings') && <header className={styles.header}>
        <div><h1>{page?.title ?? '页面未找到'}</h1><p>{page?.subtitle ?? '从导航返回你的旅行日志。'}</p></div>
        {pathname === '/' && <Button component={NavLink} variant="contained" startIcon={<AddIcon />} to="/trips?new=1">新建旅程</Button>}
      </header>}

      {isTripPage || pathname === '/' || pathname === '/statistics' || pathname.startsWith('/rankings') ? <Outlet /> : <Paper component="section" variant="outlined" className={styles.emptyCard}>
        <PlaceholderIcon sx={{ fontSize: 52, color: 'secondary.main' }} />
        <h2>{page ? `${page.label}准备中` : '这里还没有页面'}</h2>
        <p>{pathname === '/trips' ? '下一阶段将开放旅程、城市与停留记录。' : page ? '先把旅行记录下来，再慢慢整理与回看。' : '请使用主导航选择页面。'}</p>
      </Paper>}

      <Paper component="section" variant="outlined" className={`${styles.connection} ${connection.status === 'error' ? styles.connectionError : ''}`} aria-label="服务连接状态" aria-live="polite" role={connection.status === 'error' ? 'alert' : 'status'}>
        <span className={styles.statusDot} />
        <div><strong>{connection.status === 'connected' ? '服务连接正常' : connection.status === 'loading' ? '正在检查服务连接…' : '服务暂时不可用'}</strong>
          <p>{connection.status === 'connected' ? 'PostgreSQL 已连接' : connection.status === 'error' ? connection.message : '正在连接你的旅行日志'}</p>
        </div>
        <Button variant="outlined" className={styles.retryButton} disabled={connection.status === 'loading'} onClick={() => setAttempt((value) => value + 1)}>{connection.status === 'error' ? '重试' : '重新检查'}</Button>
      </Paper>
    </main>
  </div>
}
