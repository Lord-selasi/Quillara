import { Link } from 'react-router-dom'
import { useCurrentUser, useLogout } from '@/hooks/useAuth'
import Button from '@/components/ui/Button'

export default function Navbar() {
  const { data: user } = useCurrentUser()
  const logout = useLogout()

  return (
    <nav className="border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link to="/dashboard" className="text-xl font-bold text-indigo-600">
            StudyAid
          </Link>

          <div className="flex items-center gap-4">
            {user && (
              <>
                <span className="text-sm text-gray-600">
                  {user.username}
                  {user.is_premium && (
                    <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                      Premium
                    </span>
                  )}
                </span>
                {user.is_admin && (
                  <Link
                    to="/admin"
                    className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
                  >
                    Monitor
                  </Link>
                )}
                <Link
                  to="/settings"
                  className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
                >
                  Settings
                </Link>
                <Button variant="secondary" onClick={logout}>
                  Log out
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
