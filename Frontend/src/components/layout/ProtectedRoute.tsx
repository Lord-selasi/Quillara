import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useCurrentUser } from '@/hooks/useAuth'
import Navbar from './Navbar'
import Footer from './Footer'
import MobileNav from './MobileNav'

export default function ProtectedRoute() {
  const location = useLocation()
  const { data: user, isLoading, isError } = useCurrentUser()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white dark:bg-slate-950">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 dark:border-slate-600 border-t-slate-600 dark:border-t-slate-200" />
      </div>
    )
  }

  if (isError || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <Navbar />
      <MobileNav />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-24 sm:pb-8 sm:px-6 lg:px-8">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <Outlet />
        </motion.div>
      </main>
      <Footer />
    </div>
  )
}
