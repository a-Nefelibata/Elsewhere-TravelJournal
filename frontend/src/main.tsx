import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { App } from './App'
import { TripsPage } from './trips/TripsPage'
import { TripDetail } from './trips/TripDetail'
import './theme.css'

const DiaryPage = lazy(() => import('./diaries/DiaryPage').then((module) => ({ default: module.DiaryPage })))
const HomePage = lazy(() => import('./footprints/HomePage').then((module) => ({ default: module.HomePage })))

const router = createBrowserRouter([
  { path: '/', element: <App />, children: [
    { index: true, element: <Suspense fallback={<p role="status">正在打开足迹地图…</p>}><HomePage /></Suspense> },
    { path: 'trips', element: <TripsPage /> },
    { path: 'trips/:tripId', element: <TripDetail /> },
    { path: 'trips/:tripId/diaries/:diaryId/*', element: <Suspense fallback={<p role="status">正在打开日记…</p>}><DiaryPage /></Suspense> },
    { path: 'statistics', element: null },
    { path: 'rankings', element: null },
    { path: '*', element: null },
  ] },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><RouterProvider router={router} /></React.StrictMode>,
)
