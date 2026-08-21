import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnimatePresence } from 'framer-motion'
import { Toaster } from 'sonner'
import ErrorBoundary from '@/components/ErrorBoundary'
import ProtectedRoute from '@/components/layout/ProtectedRoute'
import { useCurrentUser } from '@/hooks/useAuth'
import { identifyUser, resetUser, capturePageview } from '@/lib/monitoring'
import { ThemeProvider, useTheme } from '@/context/ThemeContext'

// Lazy-load every route so the entry bundle no longer ships React Flow,
// the full chat/upload UI, and all pages a visitor may never reach.
// Each route becomes its own chunk, fetched on first navigation.
const Landing = lazy(() => import('@/pages/Landing'))
const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Uploads = lazy(() => import('@/pages/Uploads'))
const Chat = lazy(() => import('@/pages/Chat'))
const Settings = lazy(() => import('@/pages/Settings'))
const Billing = lazy(() => import('@/pages/Billing'))
const Admin = lazy(() => import('@/pages/Admin'))
const CitationGraph = lazy(() => import('@/pages/CitationGraph'))
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'))
const ResetPassword = lazy(() => import('@/pages/ResetPassword'))
const VerifyEmail = lazy(() => import('@/pages/VerifyEmail'))
const ResendVerification = lazy(() => import('@/pages/ResendVerification'))
const VerifyCode = lazy(() => import('@/pages/VerifyCode'))

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white dark:bg-slate-950">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-violet-500 dark:border-slate-700 dark:border-t-violet-400" />
    </div>
  )
}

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
    <Suspense fallback={<PageLoader />}>
      <AnimatePresence mode="wait" initial={false}>
        <Routes location={location} key={location.pathname}>
          {/* Public */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/verify-code" element={<VerifyCode />} />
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
    </Suspense>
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
