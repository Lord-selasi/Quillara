import { Navigate, Outlet } from 'react-router-dom'
import { tokenStore } from '@/store/auth'
import Navbar from './Navbar'

export default function ProtectedRoute() {
  if (!tokenStore.isAuthenticated()) {
    return <Navigate to="/login" replace />
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  )
}
