import { Link } from 'react-router-dom'

export default function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 py-6 sm:flex-row">
          <Link to="/dashboard" className="text-sm font-semibold text-indigo-600">
            StudyAid
          </Link>

          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-gray-400">
            <Link to="/dashboard" className="transition hover:text-gray-700">Dashboard</Link>
            <Link to="/uploads" className="transition hover:text-gray-700">My Papers</Link>
            <Link to="/settings" className="transition hover:text-gray-700">Settings</Link>
          </nav>

          <p className="text-xs text-gray-400">
            © {year} StudyAid. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
