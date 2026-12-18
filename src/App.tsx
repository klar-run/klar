import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import Landing from '@/pages/landing'
import DashboardPage from '@/pages/DashboardPage'
import { ConsentBanner } from '@/components/Consent'
import Guide from '@/pages/guide'

/* The atlas (frame, pages, metadata) is its own chunk; its charts load per category inside it. */
const ChartsPage = lazy(() => import('@/pages/charts'))
/* The dashboards index is its own chunk, so the landing stays small. */
const DashboardsPage = lazy(() => import('@/pages/dashboards'))
/* Docs render a live chart, so they are a chunk of their own too. */
const Docs = lazy(() => import('@/pages/docs'))

export default function App() {
  return (
    <>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/dashboards"
        element={
          <Suspense fallback={<div className="min-h-screen bg-[#0d0e10]" />}>
            <DashboardsPage />
          </Suspense>
        }
      />
      <Route path="/d/:slug" element={<DashboardPage />} />
      <Route
        path="/charts/*"
        element={
          <Suspense fallback={<AtlasFallback />}>
            <ChartsPage />
          </Suspense>
        }
      />
      <Route path="/mcp" element={<Guide />} />
      <Route
        path="/docs"
        element={
          <Suspense fallback={<div className="min-h-screen bg-[#0d0e10]" />}>
            <Docs />
          </Suspense>
        }
      />
      <Route path="*" element={<Landing />} />
    </Routes>
    <ConsentBanner />
    </>
  )
}

/** Shown only on a cold load of an atlas URL: the atlas's frame, in its remembered theme, before its code arrives. */
function AtlasFallback() {
  let dark = false
  try {
    dark = new URLSearchParams(location.search).get('theme') === 'dark' || localStorage.getItem('folio:atlas:theme') === 'dark'
  } catch {
    /* storage can be blocked */
  }
  return (
    <div className="min-h-screen" style={{ background: dark ? '#0d0e10' : '#f1f1f2' }}>
      <div className="h-[68px] bg-[#0d0e10]" />
      <div className="h-14 border-b" style={{ borderColor: dark ? 'rgba(255,255,255,.1)' : 'rgba(18,19,22,.09)' }} />
    </div>
  )
}
