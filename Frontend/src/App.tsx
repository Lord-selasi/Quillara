import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnimatePresence } from 'framer-motion'
import { Toaster } from 'sonner'
import ErrorBoundary from '@/components/ErrorBoundary'
import ProtectedRoute from '@/components/layout/ProtectedRoute'
import Landing from '@/pages/Landing'
import Login from '@/pages/Login'
import Register from '@/pages/Register'
import Dashboard from '@/pages/Dashboard'
import Uploads from '@/pages/Uploads'
import Chat from '@/pages/Chat'
import Settings from '@/pages/Settings'
import Billing from '@/pages/Billing'
import Admin from '@/pages/Admin'
import CitationGraph from '@/pages/CitationGraph'
import ForgotPassword from '@/pages/ForgotPassword'
import ResetPassword from '@/pages/ResetPassword'
import VerifyEmail from '@/pages/VerifyEmail'
import ResendVerification from '@/pages/ResendVerification'
import { useCurrentUser } from '@/hooks/useAuth'
import { identifyUser, resetUser, capturePageview } from '@/lib/monitoring'
import { ThemeProvider, useTheme } from '@/context/ThemeContext'

function AdminRoute() {
  const { data: user, isLoading } = useCurrentUser()
  if (isLoading) return null
  if (!user?.is_admin) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

function MonitoringSync() {
  const { data: user } = useCurrentUser()
  useEffect(() => {
    if (user) {
      identifyUser(user.id, user.username)
    } else {
      resetUser()
    }
  }, [user?.id])
  return null
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: false,
    },
  },
})

function AnimatedRoutes() {
  const location = useLocation()

  useEffect(() => {
    capturePageview()
  }, [location.pathname])

  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={location.pathname}>
        {/* Public */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/resend-verification" element={<ResendVerification />} />

        {/* Protected */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/uploads" element={<Uploads />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/citation-graph" element={<CitationGraph />} />
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<Admin />} />
          </Route>
        </Route>

        {/* 404 */}
        <Route path="*" element={
          <div className="min-h-screen bg-white dark:bg-slate-950 flex items-center justify-center">
            <div className="text-center">
              <h1 className="text-6xl font-bold text-slate-800 dark:text-slate-100 mb-4">404</h1>
              <p className="text-slate-500 dark:text-slate-400 mb-6">Page not found</p>
              <a href="/" className="text-indigo-400 hover:text-indigo-300 underline text-sm">Go home</a>
            </div>
          </div>
        } />
      </Routes>
    </AnimatePresence>
  )
}

function AppInner() {
  const { theme } = useTheme()
  const toastStyle = theme === 'dark'
    ? { background: '#1e293b', border: '1px solid #334155', color: '#e2e8f0' }
    : { background: '#ffffff', border: '1px solid #e2e8f0', color: '#0f172a' }

  return (
    <>
      <Toaster
        theme={theme}
        position="bottom-right"
        richColors
        toastOptions={{ style: toastStyle }}
      />
      <ErrorBoundary>
        <MonitoringSync />
        <AnimatedRoutes />
      </ErrorBoundary>
    </>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BrowserRouter>
          <AppInner />
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
