import { Link } from 'react-router-dom'
import { useCurrentUser } from '@/hooks/useAuth'
import { useDocuments } from '@/hooks/useUploads'
import type { Document } from '@/types/document'

function StatusDot({ status }: { status: Document['status'] }) {
  if (status === 'ready')
    return <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-500" />
  if (status === 'failed')
    return <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
  return (
    <svg className="h-3 w-3 animate-spin text-indigo-500" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function Dashboard() {
  const { data: user } = useCurrentUser()
  const { data: documents = [] } = useDocuments()

  const ready = documents.filter((d) => d.status === 'ready').length
  const processing = documents.filter((d) => d.status === 'processing' || d.status === 'pending').length
  const uploadLimit = user?.is_premium ? 50 : 5
  const recent = [...documents]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Welcome back, {user?.username}</h1>
        <p className="mt-1 text-sm text-gray-500">Here's an overview of your thesis library.</p>
      </div>

      {!user?.is_premium && (
        <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-6 py-4">
          <div>
            <p className="font-medium text-indigo-900">Free plan</p>
            <p className="text-sm text-indigo-600">
              {ready} of {uploadLimit} papers used
            </p>
          </div>
          <span className="cursor-not-allowed rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white opacity-50">
            Upgrade (coming soon)
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Ready', value: ready, color: 'text-green-600' },
          { label: 'Processing', value: processing, color: 'text-indigo-600' },
          { label: 'Total', value: documents.length, color: 'text-gray-900' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <p className="text-sm text-gray-500">{label}</p>
            <p className={`mt-1 text-3xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Recent papers</h2>
          <Link to="/uploads" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
            View all
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 py-12 text-center">
            <p className="text-sm text-gray-400">No papers yet.</p>
            <Link
              to="/uploads"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              Upload your first paper
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white shadow-sm">
            {recent.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 px-4 py-3">
                <StatusDot status={doc.status} />
                <span
                  className="flex-1 truncate text-sm text-gray-900"
                  title={doc.original_filename}
                >
                  {doc.original_filename}
                </span>
                <span className="whitespace-nowrap text-xs text-gray-400">
                  {formatDate(doc.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Link
        to="/uploads"
        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
        </svg>
        Upload a paper
      </Link>
    </div>
  )
}
