import { Navigate, Outlet } from 'react-router-dom'
import { tokenStore } from '@/store/auth'
import Navbar from './Navbar'
import Footer from './Footer'

export default function ProtectedRoute() {
  if (!tokenStore.isAuthenticated()) {
    return <Navigate to="/login" replace />
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
