import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { useVerifyEmail } from '@/hooks/useAuth'

export default function VerifyEmail() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const verify = useVerifyEmail()

  useEffect(() => {
    if (token) verify.mutate(token)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-white dark:bg-slate-950 px-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-2xl text-center">
          <Link to="/" className="font-display text-2xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
            Quillara
          </Link>

          <div className="mt-8">
            {!token && (
              <>
                <XCircle className="mx-auto h-12 w-12 text-red-400" />
                <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Invalid link</h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  This verification link is missing a token. Please use the link from your email.
                </p>
              </>
            )}

            {token && verify.isPending && (
              <>
                <Loader2 className="mx-auto h-12 w-12 text-violet-400 animate-spin" />
                <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Verifying your email…</h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Just a moment.</p>
              </>
            )}

            {verify.isSuccess && (
              <>
                <CheckCircle className="mx-auto h-12 w-12 text-green-400" />
                <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Email verified!</h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Your account is now active. You can sign in.
                </p>
                <Link
                  to="/login"
                  className="mt-6 inline-block rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition"
                >
                  Sign in
                </Link>
              </>
            )}

            {verify.isError && (
              <>
                <XCircle className="mx-auto h-12 w-12 text-red-400" />
                <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Verification failed</h1>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  This link is invalid or has expired. Request a new one below.
                </p>
                <Link
                  to="/resend-verification"
                  className="mt-6 inline-block rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition"
                >
                  Resend verification email
                </Link>
              </>
            )}
          </div>

          <p className="mt-8 text-sm text-slate-500 dark:text-slate-500">
            <Link to="/login" className="text-violet-400 hover:text-violet-300 transition">
              Back to login
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
