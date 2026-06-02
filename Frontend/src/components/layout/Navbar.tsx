import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Menu, X, Sun, Moon } from 'lucide-react'
import { useCurrentUser, useLogout } from '@/hooks/useAuth'
import { useTheme } from '@/context/ThemeContext'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm transition ${isActive ? 'text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`

export default function Navbar() {
  const { data: user } = useCurrentUser()
  const logout = useLogout()
  const [mobileOpen, setMobileOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  return (
    <nav className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-8">
            <NavLink
              to="/dashboard"
              className="font-display text-lg font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent"
            >
              Quillara
            </NavLink>
            <div className="hidden items-center gap-6 sm:flex">
              <NavLink to="/dashboard" className={navLinkClass}>Dashboard</NavLink>
              <NavLink to="/uploads" className={navLinkClass}>My Papers</NavLink>
              <NavLink to="/chat" className={navLinkClass}>Research Chat</NavLink>
              <NavLink to="/citation-graph" className={navLinkClass}>Citation Map</NavLink>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <>
                <div className="hidden items-center gap-2 sm:flex">
                  <span className="text-sm text-slate-500 dark:text-slate-400">{user.username}</span>
                  {user.is_premium && (
                    <span className="rounded-full bg-violet-900/50 border border-violet-700/50 px-2 py-0.5 text-xs font-medium text-violet-300">
                      Premium
                    </span>
                  )}
                </div>
                {user.is_admin && (
                  <NavLink to="/admin" className={navLinkClass}>Monitor</NavLink>
                )}
                <NavLink to="/billing" className={`hidden sm:block ${navLinkClass({ isActive: false })}`}>Billing</NavLink>
                <NavLink to="/settings" className={`hidden sm:block ${navLinkClass({ isActive: false })}`}>Settings</NavLink>
                <button
                  onClick={logout}
                  className="hidden sm:block text-sm text-slate-500 dark:text-slate-500 transition hover:text-slate-900 dark:hover:text-white"
                >
                  Log out
                </button>
              </>
            )}

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Mobile hamburger */}
            <button
              className="sm:hidden p-2 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile dropdown */}
      {mobileOpen && (
        <div className="sm:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-1">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            onClick={() => setMobileOpen(false)}
          >
            Dashboard
          </NavLink>
          <NavLink
            to="/uploads"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            onClick={() => setMobileOpen(false)}
          >
            My Papers
          </NavLink>
          <NavLink
            to="/chat"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            onClick={() => setMobileOpen(false)}
          >
            Research Chat
          </NavLink>
          <NavLink
            to="/citation-graph"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            onClick={() => setMobileOpen(false)}
          >
            Citation Map
          </NavLink>
          <NavLink
            to="/billing"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            onClick={() => setMobileOpen(false)}
          >
            Billing
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'}`}
            onClick={() => setMobileOpen(false)}
          >
            Settings
          </NavLink>
          {user && (
            <button
              onClick={() => { setMobileOpen(false); logout() }}
              className="block w-full text-left px-3 py-2 rounded-md text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
            >
              Log out
            </button>
          )}
          <div className="pt-1 pb-1 px-3">
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          </div>
        </div>
      )}
    </nav>
  )
}
