import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useVerifyCode, useResendVerification } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const RESEND_COOLDOWN = 60

export default function VerifyCode() {
  const location = useLocation()
  const navigate = useNavigate()
  const email: string = location.state?.email ?? ''
  // Arriving from a login attempt by an unverified user — no fresh code exists yet.
  const autoSend: boolean = location.state?.autoSend ?? false

  const [code, setCode] = useState('')
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN)

  const verify = useVerifyCode()
  const resend = useResendVerification()
  const autoSentRef = useRef(false)

  // No email in navigation state → they didn't arrive from signup; fall back.
  useEffect(() => {
    if (!email) navigate('/resend-verification', { replace: true })
  }, [email, navigate])

  // From login (not signup): send a fresh code once on arrival.
  useEffect(() => {
    if (autoSend && email && !autoSentRef.current) {
      autoSentRef.current = true
      resend.mutate({ email })
    }
  }, [autoSend, email, resend])

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => c - 1), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (code.length === 6) verify.mutate({ email, code })
  }

  function handleResend() {
    if (cooldown > 0 || resend.isPending) return
    resend.mutate({ email })
    setCooldown(RESEND_COOLDOWN)
    setCode('')
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-white dark:bg-slate-950 px-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <Link to="/" className="font-display text-2xl font-semibold tracking-tight text-fg">
              Quillara
            </Link>
            <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-accent/40 bg-accent/10">
              <ShieldCheck className="h-5 w-5 text-accent" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Enter your code</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              We sent a 6-digit code to{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">{email}</span>. It expires in 10 minutes.
            </p>
          </div>

          {verify.isError && (
            <div className="mb-4">
              <Alert message={extractErrorMessage(verify.error)} />
            </div>
          )}
          {resend.isSuccess && !verify.isError && (
            <div className="mb-4">
              <Alert type="success" message="A new code is on its way. Check your inbox." />
            </div>
          )}

          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="000000"
              aria-label="6-digit verification code"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 py-3 text-center font-mono text-2xl tracking-[0.5em] text-slate-900 dark:text-white outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
            <Button type="submit" fullWidth loading={verify.isPending} disabled={code.length !== 6}>
              Verify &amp; continue
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Didn't get it?{' '}
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || resend.isPending}
              className="font-medium text-accent transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
