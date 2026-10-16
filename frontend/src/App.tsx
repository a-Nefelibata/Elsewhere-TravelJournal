import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { checkHealth } from './api'
import styles from './App.module.css'

const pages = [
  { path: '/', label: '足迹地图', title: '我的足迹', subtitle: '把走过的地方，留在纸上。', icon: 'pin' },
  { path: '/trips', label: '我的旅程', title: '我的旅程', subtitle: '一段旅程，一册属于自己的回忆。', icon: 'case' },
  { path: '/statistics', label: '旅行统计', title: '旅行统计', subtitle: '回望那些走过的地方。', icon: 'chart' },
  { path: '/rankings', label: '我的榜单', title: '我的榜单', subtitle: '把喜欢的城市，认真收藏。', icon: 'cup' },
] as const

function Icon({ name, className }: { name: string; className?: string }) {
  const paths: Record<string, string> = {
    pin: 'M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Z M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    case: 'M8 6V3h8v3 M3 6h18v15H3Z M8 6v15 M16 6v15',
    chart: 'M3 21h18 M5 17v-5h3v5 M11 17V8h3v9 M17 17V3h3v14',
    cup: 'M7 3h10v7a5 5 0 0 1-10 0Z M7 5H3v3a4 4 0 0 0 4 4 M17 5h4v3a4 4 0 0 1-4 4 M12 15v6 M8 21h8',
    compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z M16 8l-3 5-5 3 3-5Z',
  }
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

type Connection = { status: 'loading' | 'connected' } | { status: 'error'; message: string }

export function App() {
  const { pathname } = useLocation()
  const isTripPage = pathname === '/trips' || pathname.startsWith('/trips/')
  const page = pages.find((item) => item.path === pathname)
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
      <NavLink to="/" className={styles.brand} aria-label="旅行日志首页">
        <Icon name="compass" className={styles.brandIcon} />
        <span>旅行日志</span>
      </NavLink>
      <nav className={styles.navigation} aria-label="主导航">
        {pages.map((item) => <NavLink key={item.path} to={item.path} end={item.path === '/'} className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}>
          <Icon name={item.icon} /><span>{item.label}</span>
        </NavLink>)}
      </nav>
      <p className={styles.sidebarNote}>私人的旅行收藏</p>
    </aside>

    <main className={styles.main} id="main" tabIndex={-1}>
      {!isTripPage && <header className={styles.header}>
        <div><h1>{page?.title ?? '页面未找到'}</h1><p>{page?.subtitle ?? '从导航返回你的旅行日志。'}</p></div>
        {pathname === '/' && <NavLink className={styles.primaryButton} to="/trips?new=1"><span aria-hidden="true">＋</span> 新建旅程</NavLink>}
      </header>}

      {isTripPage ? <Outlet /> : pathname === '/' ? <>
        <section className={styles.mapCard} aria-labelledby="map-title">
          <h2 id="map-title">世界足迹</h2>
          <div className={styles.mapPlaceholder}>
            <Icon name="compass" className={styles.placeholderIcon} />
            <h3>下一段回忆，从这里开始</h3>
            <p>地图与足迹摘要将在后续阶段接入。</p>
            <span className={styles.caption}>记录真实的到访，收藏属于你的旅程</span>
          </div>
          <div className={styles.legend}><span><i />已到访</span><span><i className={styles.cityDot} />城市</span></div>
        </section>
        <section className={styles.recentSection} aria-labelledby="recent-title">
          <div className={styles.sectionHeader}><h2 id="recent-title">最近旅程</h2><NavLink to="/trips">查看全部 <span aria-hidden="true">→</span></NavLink></div>
          <div className={styles.emptyCard}><h3>为每一段旅程，留一页位置</h3><p><NavLink to="/trips">前往我的旅程</NavLink>，查看或创建旅行记录。</p></div>
        </section>
      </> : <section className={styles.emptyCard}>
        <Icon name={page?.icon ?? 'compass'} className={styles.placeholderIcon} />
        <h2>{page ? `${page.label}准备中` : '这里还没有页面'}</h2>
        <p>{pathname === '/trips' ? '下一阶段将开放旅程、城市与停留记录。' : page ? '先把旅行记录下来，再慢慢整理与回看。' : '请使用主导航选择页面。'}</p>
      </section>}

      <section className={`${styles.connection} ${connection.status === 'error' ? styles.connectionError : ''}`} aria-label="服务连接状态" aria-live="polite" role={connection.status === 'error' ? 'alert' : 'status'}>
        <span className={styles.statusDot} />
        <div><strong>{connection.status === 'connected' ? '服务连接正常' : connection.status === 'loading' ? '正在检查服务连接…' : '服务暂时不可用'}</strong>
          <p>{connection.status === 'connected' ? 'PostgreSQL 已连接' : connection.status === 'error' ? connection.message : '正在连接你的旅行日志'}</p>
        </div>
        <button className={styles.retryButton} disabled={connection.status === 'loading'} onClick={() => setAttempt((value) => value + 1)}>{connection.status === 'error' ? '重试' : '重新检查'}</button>
      </section>
    </main>
  </div>
}
