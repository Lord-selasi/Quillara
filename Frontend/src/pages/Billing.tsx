import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle2, Sparkles, Zap, FileText, MessageSquare, Link2, Search, Microscope, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useBillingStatus, useUpgrade, useManageBilling } from '@/hooks/useBilling'
import Button from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'

const FREE_FEATURES = [
  { icon: FileText, text: '5 papers' },
  { icon: MessageSquare, text: 'Research Chat mode' },
  { icon: CheckCircle2, text: 'AI section summaries' },
  { icon: CheckCircle2, text: 'All 6 citation styles' },
]

const PRO_FEATURES = [
  { icon: FileText, text: '50 papers' },
  { icon: MessageSquare, text: 'All 3 chat modes' },
  { icon: Search, text: 'Gap Analysis' },
  { icon: Microscope, text: 'Research Mentor' },
  { icon: Link2, text: 'URL / DOI / arXiv import' },
  { icon: Zap, text: 'Unlimited chat sessions' },
  { icon: CheckCircle2, text: 'AI section summaries' },
  { icon: CheckCircle2, text: 'All 6 citation styles' },
]

function PlanCard({
  title,
  price,
  period,
  features,
  highlight,
  badge,
  action,
}: {
  title: string
  price: string
  period?: string
  features: { icon: LucideIcon; text: string }[]
  highlight: boolean
  badge?: string
  action?: React.ReactNode
}) {
  return (
    <div
      className={`relative flex flex-col rounded-2xl border p-6 ${
        highlight
          ? 'border-violet-600 bg-violet-950/20 shadow-lg shadow-violet-950/30'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900'
      }`}
    >
      {badge && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full border border-violet-600/60 bg-violet-900 px-3 py-0.5 text-xs font-semibold text-violet-300">
          {badge}
        </span>
      )}
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{title}</p>
        <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
          {price}
          {period && <span className="text-base font-normal text-slate-500 dark:text-slate-400"> {period}</span>}
        </p>
      </div>
      <ul className="mb-6 flex-1 space-y-2.5">
        {features.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
            <Icon size={14} className="shrink-0 text-violet-400" />
            {text}
          </li>
        ))}
      </ul>
      {action}
    </div>
  )
}

export default function Billing() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { data: billing, isLoading } = useBillingStatus()
  const upgrade = useUpgrade()
  const manage = useManageBilling()

  const isPro = billing?.plan === 'pro'

  useEffect(() => {
    if (searchParams.get('upgraded') === 'true') {
      toast.success('Welcome to Pro! Your plan is now active.')
      setSearchParams({}, { replace: true })
    }
  }, [])

  const periodEnd = billing?.current_period_end
    ? new Date(billing.current_period_end).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
      >
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Billing</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Manage your plan and subscription.</p>
      </motion.div>

      {/* Current plan status */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut', delay: 0.05 }}
        className={`flex items-center justify-between rounded-xl border px-5 py-4 ${
          isPro
            ? 'border-violet-700/50 bg-violet-950/20'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
            isPro ? 'border-violet-700/40 bg-violet-900/40' : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800'
          }`}>
            <Sparkles size={15} className={isPro ? 'text-violet-400' : 'text-slate-500'} />
          </div>
          <div>
            {isLoading ? (
              <>
                <Skeleton className="h-4 w-24 mb-1" />
                <Skeleton className="h-3 w-36" />
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isPro ? 'Pro plan' : 'Free plan'}
                  {billing?.status === 'trialing' && (
                    <span className="ml-2 rounded-full bg-cyan-900/40 px-2 py-0.5 text-[10px] font-medium text-cyan-400 border border-cyan-700/40">
                      Trial
                    </span>
                  )}
                  {billing?.status === 'past_due' && (
                    <span className="ml-2 rounded-full bg-red-900/40 px-2 py-0.5 text-[10px] font-medium text-red-400 border border-red-700/40">
                      Payment due
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {isPro && periodEnd ? `Renews ${periodEnd}` : 'Upgrade for more papers and all chat modes'}
                </p>
              </>
            )}
          </div>
        </div>
        {isPro && (
          <Button
            variant="secondary"
            loading={manage.isPending}
            onClick={() => manage.mutate()}
            className="text-xs"
          >
            Manage
          </Button>
        )}
      </motion.div>

      {/* Plan comparison */}
      {!isPro && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut', delay: 0.1 }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <PlanCard
            title="Free"
            price="$0"
            features={FREE_FEATURES}
            highlight={false}
            action={
              <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-slate-800/50 px-4 py-2 text-center text-xs text-slate-500">
                Current plan
              </div>
            }
          />
          <PlanCard
            title="Pro"
            price="$12"
            period="/ month"
            features={PRO_FEATURES}
            highlight
            badge="14-day free trial"
            action={
              <Button
                fullWidth
                loading={upgrade.isPending}
                onClick={() => upgrade.mutate()}
              >
                Start free trial
              </Button>
            }
          />
        </motion.div>
      )}

      {isPro && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut', delay: 0.1 }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6"
        >
          <p className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">Your Pro features</p>
          <ul className="grid grid-cols-2 gap-2.5">
            {PRO_FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Icon size={13} className="shrink-0 text-violet-400" />
                {text}
              </li>
            ))}
          </ul>
        </motion.div>
      )}
    </div>
  )
}
