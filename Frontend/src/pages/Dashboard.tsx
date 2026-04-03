import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/hooks/useAuth'

const features = [
  {
    icon: '📄',
    title: 'Upload Documents',
    description: 'Upload PDFs, slides, or notes.',
    href: '/uploads',
    live: true,
  },
  {
    icon: '✨',
    title: 'Summarize',
    description: 'AI-generated summaries of your material.',
    href: null,
    live: false,
  },
  {
    icon: '❓',
    title: 'Practice Questions',
    description: 'Auto-generated questions to test your knowledge.',
    href: null,
    live: false,
  },
  {
    icon: '📚',
    title: 'Resources',
    description: 'Curated external resources for deeper learning.',
    href: null,
    live: false,
  },
]

export default function Dashboard() {
  const { data: user } = useCurrentUser()

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.username}
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Here's what you can do with StudyAid.
        </p>
      </div>

      {/* Free tier banner */}
      {!user?.is_premium && (
        <div className="mb-8 flex items-center justify-between rounded-xl bg-indigo-50 px-6 py-4">
          <div>
            <p className="font-medium text-indigo-900">You're on the Free plan</p>
            <p className="text-sm text-indigo-600">
              5 document uploads included.
            </p>
          </div>
          <span className="rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white opacity-60 cursor-not-allowed">
            Upgrade (coming soon)
          </span>
        </div>
      )}

      {/* Feature cards */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) =>
          f.live && f.href ? (
            <Link
              key={f.title}
              to={f.href}
              className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm hover:border-indigo-300 hover:shadow-md transition"
            >
              <div className="mb-3 text-3xl">{f.icon}</div>
              <h3 className="font-semibold text-gray-900">{f.title}</h3>
              <p className="mt-1 text-sm text-gray-500">{f.description}</p>
              <span className="mt-4 inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-700">
                Open
              </span>
            </Link>
          ) : (
            <div
              key={f.title}
              className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
            >
              <div className="mb-3 text-3xl">{f.icon}</div>
              <h3 className="font-semibold text-gray-900">{f.title}</h3>
              <p className="mt-1 text-sm text-gray-500">{f.description}</p>
              <span className="mt-4 inline-block rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-500">
                Coming soon
              </span>
            </div>
          )
        )}
      </div>
    </div>
  )
}
