import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Upload, FileText, CheckCircle2, Loader2, BookMarked, MessageSquare, ArrowRight, Sparkles } from 'lucide-react'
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
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5">
      <Skeleton className="h-4 w-20 mb-4" />
      <Skeleton className="h-8 w-12" />
    </div>
  )
}

function RecentRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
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

  const stats = [
    {
      label: 'Ready',
      value: ready,
      color: 'text-emerald-400',
      iconBg: 'bg-emerald-900/30 border-emerald-700/30',
      icon: <CheckCircle2 size={18} className="text-emerald-400" />,
    },
    {
      label: 'Processing',
      value: processing,
      color: 'text-violet-400',
      iconBg: 'bg-violet-900/30 border-violet-700/30',
      icon: <Loader2 size={18} className="text-violet-400" />,
    },
    {
      label: 'Total papers',
      value: documents.length,
      color: 'text-slate-900 dark:text-white',
      iconBg: 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700',
      icon: <BookMarked size={18} className="text-slate-500 dark:text-slate-400" />,
    },
  ]

  return (
    <div className="space-y-8">
      {/* Header */}
      <motion.div custom={0} variants={fadeUp} initial="hidden" animate="show">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Welcome back,{' '}
          {user?.username
            ? <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">{user.username}</span>
            : <span className="inline-block w-28 h-6 bg-slate-200 dark:bg-slate-700 rounded animate-pulse align-middle" />
          }
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your AI research workspace — upload, analyse, chat, and cite.
        </p>
      </motion.div>

      {/* Free plan banner */}
      {!user?.is_premium && (
        <motion.div custom={1} variants={fadeUp} initial="hidden" animate="show"
          className="flex items-center justify-between rounded-xl border border-violet-800/40 bg-violet-900/10 px-5 py-3.5"
        >
          <div>
            <p className="text-sm font-medium text-violet-200">Free plan</p>
            <p className="text-xs text-violet-400 mt-0.5">{ready} of {uploadLimit} papers used</p>
          </div>
          <div className="h-1.5 w-32 rounded-full bg-violet-900/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-violet-500 transition-all"
              style={{ width: `${Math.min((ready / uploadLimit) * 100, 100)}%` }}
            />
          </div>
        </motion.div>
      )}

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        {isLoading
          ? [0, 1, 2].map((i) => <StatCardSkeleton key={i} />)
          : stats.map(({ label, value, color, icon, iconBg }, i) => (
            <motion.div
              key={label}
              custom={i + 2}
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5"
            >
              <div className="flex items-center justify-between mb-4">
                <p className="text-xs font-medium uppercase tracking-widest text-slate-500">{label}</p>
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg border ${iconBg}`}>
                  {icon}
                </div>
              </div>
              <p className={`text-3xl font-bold ${color}`}>{value}</p>
            </motion.div>
          ))
        }
      </div>

      {/* Quick actions */}
      <motion.div custom={5} variants={fadeUp} initial="hidden" animate="show">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">Quick actions</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            to="/uploads"
            className="group flex items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 transition hover:border-violet-700/50 hover:bg-violet-900/10"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-violet-400 transition group-hover:border-violet-600 group-hover:bg-violet-900/40">
              <Upload size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Upload a paper</p>
              <p className="text-xs text-slate-500">PDF, DOCX, TXT or import via URL</p>
            </div>
            <ArrowRight size={15} className="ml-auto shrink-0 text-slate-400 dark:text-slate-600 transition group-hover:text-violet-400" />
          </Link>

          <Link
            to="/chat"
            className="group flex items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 transition hover:border-violet-700/50 hover:bg-violet-900/10"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-violet-400 transition group-hover:border-violet-600 group-hover:bg-violet-900/40">
              <MessageSquare size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Start a research chat</p>
              <p className="text-xs text-slate-500">Chat, gap analysis, or AI mentor</p>
            </div>
            <ArrowRight size={15} className="ml-auto shrink-0 text-slate-400 dark:text-slate-600 transition group-hover:text-violet-400" />
          </Link>
        </div>
      </motion.div>

      {/* Chat nudge — only shown when user has ready papers */}
      {!isLoading && ready > 0 && (
        <motion.div custom={6} variants={fadeUp} initial="hidden" animate="show">
          <div className="flex items-center gap-4 rounded-xl border border-cyan-800/30 bg-cyan-900/10 px-5 py-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-900/40 border border-cyan-700/40">
              <Sparkles size={16} className="text-cyan-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-cyan-200">
                {ready} {ready === 1 ? 'paper is' : 'papers are'} ready to chat with
              </p>
              <p className="text-xs text-cyan-400/70 mt-0.5">
                Ask questions, surface research gaps, or get mentored — backed by your own library.
              </p>
            </div>
            <Link
              to="/chat"
              className="shrink-0 rounded-lg bg-cyan-700/50 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-600/60 whitespace-nowrap"
            >
              Open Chat →
            </Link>
          </div>
        </motion.div>
      )}

      {/* Recent papers */}
      <motion.div custom={7} variants={fadeUp} initial="hidden" animate="show">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Recent papers</p>
          <Link to="/uploads" className="text-xs font-medium text-violet-400 hover:text-violet-300 transition">
            View all →
          </Link>
        </div>

        {isLoading ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            {[0, 1, 2, 3].map((i) => <RecentRowSkeleton key={i} />)}
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-800 py-14 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              <FileText size={20} className="text-slate-400 dark:text-slate-600" />
            </div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">No papers yet</p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">Upload your first paper to get started.</p>
            <Link
              to="/uploads"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-900/30 transition hover:bg-violet-500"
            >
              <Upload size={14} />
              Upload a paper
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-hidden">
            {recent.map((doc) => (
              <Link
                key={doc.id}
                to="/uploads"
                className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-100/40 dark:hover:bg-slate-800/40"
              >
                <StatusDot status={doc.status} />
                <span className="flex-1 truncate text-sm text-slate-700 dark:text-slate-200" title={doc.original_filename}>
                  {doc.original_filename}
                </span>
                <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(doc.created_at)}</span>
              </Link>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  )
}
