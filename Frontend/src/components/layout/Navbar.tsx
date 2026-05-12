import { NavLink } from 'react-router-dom'
import { useCurrentUser, useLogout } from '@/hooks/useAuth'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm transition ${isActive ? 'text-white font-medium' : 'text-slate-400 hover:text-white'}`

export default function Navbar() {
  const { data: user } = useCurrentUser()
  const logout = useLogout()

  return (
    <nav className="border-b border-slate-800 bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-8">
            <NavLink
              to="/dashboard"
              className="font-display text-lg font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent"
            >
              StudyAid
            </NavLink>
            <div className="hidden items-center gap-6 sm:flex">
              <NavLink to="/dashboard" className={navLinkClass}>Dashboard</NavLink>
              <NavLink to="/uploads" className={navLinkClass}>My Papers</NavLink>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <>
                <div className="hidden items-center gap-2 sm:flex">
                  <span className="text-sm text-slate-400">{user.username}</span>
                  {user.is_premium && (
                    <span className="rounded-full bg-violet-900/50 border border-violet-700/50 px-2 py-0.5 text-xs font-medium text-violet-300">
                      Premium
                    </span>
                  )}
                </div>
                {user.is_admin && (
                  <NavLink to="/admin" className={navLinkClass}>Monitor</NavLink>
                )}
                <NavLink to="/settings" className={navLinkClass}>Settings</NavLink>
                <button
                  onClick={logout}
                  className="text-sm text-slate-500 transition hover:text-white"
                >
                  Log out
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
