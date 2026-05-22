import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 py-5 sm:flex-row">
          <Link to="/dashboard" className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Quillara
          </Link>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-500">
            <Link to="/dashboard" className="transition hover:text-slate-600 dark:hover:text-slate-300">Dashboard</Link>
            <Link to="/uploads" className="transition hover:text-slate-600 dark:hover:text-slate-300">My Papers</Link>
            <Link to="/settings" className="transition hover:text-slate-600 dark:hover:text-slate-300">Settings</Link>
          </nav>
          <p className="text-xs text-slate-400 dark:text-slate-600">
            © {new Date().getFullYear()} Quillara. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
