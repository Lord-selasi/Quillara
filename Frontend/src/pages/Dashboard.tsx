import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Upload, FileText } from 'lucide-react'
import { useCurrentUser } from '@/hooks/useAuth'
import { useDocuments } from '@/hooks/useUploads'
import { Skeleton } from '@/components/ui/Skeleton'
import type { Document } from '@/types/document'

function StatusDot({ status }: { status: Document['status'] }) {
  if (status === 'ready')
    return <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
  if (status === 'failed')
    return <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
  return (
    <svg className="h-3 w-3 animate-spin text-violet-400" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
      <Skeleton className="h-4 w-16 mb-3" />
      <Skeleton className="h-8 w-10" />
    </div>
  )
}

function RecentRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Skeleton className="h-2 w-2 rounded-full shrink-0" />
      <Skeleton className="h-4 flex-1" />
      <Skeleton className="h-3 w-20 shrink-0" />
    </div>
  )
}

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.4, ease: 'easeOut' as const, delay: i * 0.07 },
  }),
}

export default function Dashboard() {
  const { data: user } = useCurrentUser()
  const { data: documents = [], isLoading } = useDocuments()

  const ready = documents.filter((d) => d.status === 'ready').length
  const processing = documents.filter((d) => d.status === 'processing' || d.status === 'pending').length
  const uploadLimit = user?.is_premium ? 50 : 5
  const recent = [...documents]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5)

  return (
    <div className="space-y-8">
      <motion.div custom={0} variants={fadeUp} initial="hidden" animate="show">
        <h1 className="text-2xl font-bold text-white">Welcome back, {user?.username}</h1>
        <p className="mt-1 text-sm text-slate-400">Here's an overview of your thesis library.</p>
      </motion.div>

      {!user?.is_premium && (
        <motion.div custom={1} variants={fadeUp} initial="hidden" animate="show"
          className="flex items-center justify-between rounded-xl border border-violet-800/40 bg-violet-900/20 px-6 py-4"
        >
          <div>
            <p className="font-medium text-violet-200">Free plan</p>
            <p className="text-sm text-violet-400">{ready} of {uploadLimit} papers used</p>
          </div>
          <span className="cursor-not-allowed rounded-full bg-violet-700/50 px-4 py-1.5 text-sm font-medium text-violet-300 opacity-60">
            Upgrade (coming soon)
          </span>
        </motion.div>
      )}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {isLoading ? (
          [0, 1, 2].map((i) => <StatCardSkeleton key={i} />)
        ) : (
          [
            { label: 'Ready', value: ready, color: 'text-emerald-400' },
            { label: 'Processing', value: processing, color: 'text-violet-400' },
            { label: 'Total', value: documents.length, color: 'text-white' },
          ].map(({ label, value, color }, i) => (
            <motion.div
              key={label}
              custom={i + 2}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="rounded-xl border border-slate-800 bg-slate-900 p-6"
            >
              <p className="text-sm text-slate-400">{label}</p>
              <p className={`mt-1 text-3xl font-bold ${color}`}>{value}</p>
            </motion.div>
          ))
        )}
      </div>

      {/* Recent papers */}
      <motion.div custom={5} variants={fadeUp} initial="hidden" animate="show">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">Recent papers</h2>
          <Link to="/uploads" className="text-sm font-medium text-violet-400 hover:text-violet-300 transition">
            View all
          </Link>
        </div>

        {isLoading ? (
          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900">
            {[0, 1, 2, 3].map((i) => <RecentRowSkeleton key={i} />)}
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800">
              <FileText size={24} className="text-slate-600" />
            </div>
            <p className="text-sm font-medium text-slate-400">No papers yet</p>
            <p className="mt-1 text-xs text-slate-600">Upload your first thesis or journal paper to get started.</p>
            <Link
              to="/uploads"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-900/30 transition hover:bg-violet-500"
            >
              <Upload size={14} />
              Upload a paper
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900">
            {recent.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 px-4 py-3">
                <StatusDot status={doc.status} />
                <span className="flex-1 truncate text-sm text-slate-200" title={doc.original_filename}>
                  {doc.original_filename}
                </span>
                <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(doc.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {!isLoading && recent.length > 0 && (
        <motion.div custom={6} variants={fadeUp} initial="hidden" animate="show">
          <Link
            to="/uploads"
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-900/30 transition hover:bg-violet-500"
          >
            <Upload size={16} />
            Upload a paper
          </Link>
        </motion.div>
      )}
    </div>
  )
}
