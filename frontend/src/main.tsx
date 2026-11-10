import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { ThemeProvider } from '@mui/material/styles'
import { App } from './App'
import { muiTheme } from './muiTheme'
import './theme.css'

const DiaryPage = lazy(() => import('./diaries/DiaryPage').then((module) => ({ default: module.DiaryPage })))
const HomePage = lazy(() => import('./footprints/HomePage').then((module) => ({ default: module.HomePage })))
const TripsPage = lazy(() => import('./trips/TripsPage').then((module) => ({ default: module.TripsPage })))
const TripDetail = lazy(() => import('./trips/TripDetail').then((module) => ({ default: module.TripDetail })))
const StatisticsPage = lazy(() => import('./statistics/StatisticsPage').then((module) => ({ default: module.StatisticsPage })))
const RankingsPage = lazy(() => import('./rankings/RankingsPage').then((module) => ({ default: module.RankingsPage })))

const router = createBrowserRouter([
  { path: '/', element: <App />, children: [
    { index: true, element: <Suspense fallback={<p role="status">正在打开足迹地图…</p>}><HomePage /></Suspense> },
    { path: 'trips', element: <Suspense fallback={<p role="status">正在打开旅程列表…</p>}><TripsPage /></Suspense> },
    { path: 'trips/:tripId', element: <Suspense fallback={<p role="status">正在打开旅程…</p>}><TripDetail /></Suspense> },
    { path: 'trips/:tripId/diaries/:diaryId/*', element: <Suspense fallback={<p role="status">正在打开日记…</p>}><DiaryPage /></Suspense> },
    { path: 'statistics', element: <Suspense fallback={<p role="status">正在打开统计…</p>}><StatisticsPage /></Suspense> },
    { path: 'rankings/*', element: <Suspense fallback={<p role="status">正在打开榜单…</p>}><RankingsPage /></Suspense> },
    { path: '*', element: null },
  ] },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider theme={muiTheme}><RouterProvider router={router} /></ThemeProvider>
  </React.StrictMode>,
)
