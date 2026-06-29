import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Menu, X, Sun, Moon } from 'lucide-react'
import { useCurrentUser, useLogout } from '@/hooks/useAuth'
import { useTheme } from '@/context/ThemeContext'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm transition ${isActive ? 'text-accent font-medium' : 'text-fg-muted hover:text-fg'}`

export default function Navbar() {
  const { data: user } = useCurrentUser()
  const logout = useLogout()
  const [mobileOpen, setMobileOpen] = useState(false)
  const { theme, toggleTheme } = useTheme()

  return (
    <nav className="border-b border-border bg-surface-elevated">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-8">
            <NavLink
              to="/dashboard"
              className="font-display text-xl font-semibold tracking-tight text-fg"
            >
              Quillara<span className="text-accent">.</span>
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
                  <span className="text-sm text-fg-muted">{user.username}</span>
                  {user.is_premium && (
                    <span className="rounded-full bg-accent/15 border border-accent/40 px-2 py-0.5 text-xs font-medium text-accent">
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
                  className="hidden sm:block text-sm text-fg-muted transition hover:text-fg"
                >
                  Log out
                </button>
              </>
            )}

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-md text-fg-muted hover:text-fg hover:bg-surface-hover transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Mobile hamburger */}
            <button
              className="sm:hidden p-2 rounded-md text-fg-muted hover:text-fg hover:bg-surface-hover transition"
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
        <div className="sm:hidden border-t border-border bg-surface-elevated px-4 py-3 space-y-1">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-surface-hover text-fg font-medium border-l-2 border-accent' : 'text-fg-muted hover:text-fg hover:bg-surface-hover'}`}
            onClick={() => setMobileOpen(false)}
          >
            Dashboard
          </NavLink>
          <NavLink
            to="/uploads"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-surface-hover text-fg font-medium border-l-2 border-accent' : 'text-fg-muted hover:text-fg hover:bg-surface-hover'}`}
            onClick={() => setMobileOpen(false)}
          >
            My Papers
          </NavLink>
          <NavLink
            to="/chat"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-surface-hover text-fg font-medium border-l-2 border-accent' : 'text-fg-muted hover:text-fg hover:bg-surface-hover'}`}
            onClick={() => setMobileOpen(false)}
          >
            Research Chat
          </NavLink>
          <NavLink
            to="/citation-graph"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-surface-hover text-fg font-medium border-l-2 border-accent' : 'text-fg-muted hover:text-fg hover:bg-surface-hover'}`}
            onClick={() => setMobileOpen(false)}
          >
            Citation Map
          </NavLink>
          <NavLink
            to="/billing"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-surface-hover text-fg font-medium border-l-2 border-accent' : 'text-fg-muted hover:text-fg hover:bg-surface-hover'}`}
            onClick={() => setMobileOpen(false)}
          >
            Billing
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => `block px-3 py-2 rounded-md text-sm ${isActive ? 'bg-surface-hover text-fg font-medium border-l-2 border-accent' : 'text-fg-muted hover:text-fg hover:bg-surface-hover'}`}
            onClick={() => setMobileOpen(false)}
          >
            Settings
          </NavLink>
          {user && (
            <button
              onClick={() => { setMobileOpen(false); logout() }}
              className="block w-full text-left px-3 py-2 rounded-md text-sm text-fg-muted hover:text-fg hover:bg-surface-hover transition"
            >
              Log out
            </button>
          )}
          <div className="pt-1 pb-1 px-3">
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex items-center gap-2 text-sm text-fg-muted hover:text-fg transition"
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
