import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'

/** Scroll-to-top + page title helper for routed pages. */
function ScrollAndTitle({ title }) {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' })
  }, [pathname])

  useEffect(() => {
    document.title = title ? `${title} · Lung Disease Prediction` : 'Lung Disease Prediction'
  }, [title])

  return null
}

/** Authenticated shell: sticky navbar, main content, footer. */
export default function AppLayout({ title }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <ScrollAndTitle title={title} />
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
