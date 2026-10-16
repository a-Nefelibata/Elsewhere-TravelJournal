import React from 'react'
import ReactDOM from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { App } from './App'
import { TripsPage } from './trips/TripsPage'
import { TripDetail } from './trips/TripDetail'
import './theme.css'

const router = createBrowserRouter([
  { path: '/', element: <App />, children: [
    { index: true, element: null },
    { path: 'trips', element: <TripsPage /> },
    { path: 'trips/:tripId', element: <TripDetail /> },
    { path: 'statistics', element: null },
    { path: 'rankings', element: null },
    { path: '*', element: null },
  ] },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><RouterProvider router={router} /></React.StrictMode>,
)
