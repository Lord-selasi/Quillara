import { Sparkles } from 'lucide-react'
import { useUpgrade } from '@/hooks/useBilling'
import Button from './Button'

interface UpgradeGateProps {
  title: string
  description: string
}

export default function UpgradeGate({ title, description }: UpgradeGateProps) {
  const upgrade = useUpgrade()

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-violet-800/40 bg-violet-950/20 px-5 py-5 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-700/40 bg-violet-900/40">
        <Sparkles size={16} className="text-violet-400" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <Button
        loading={upgrade.isPending}
        onClick={() => upgrade.mutate()}
        className="mt-1 text-xs px-4 py-1.5"
      >
        Upgrade to Pro
      </Button>
    </div>
  )
}
