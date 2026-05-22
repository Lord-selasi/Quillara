import { Link, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { MessageSquare, Sparkles, Quote, Search } from 'lucide-react'
import { useLogin } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const schema = z.object({
  username: z.string().min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'),
})

type FormValues = z.infer<typeof schema>

const features = [
  { icon: Sparkles, text: 'AI-powered section summaries for every paper' },
  { icon: MessageSquare, text: 'Research Chat grounded in your own library' },
  { icon: Search, text: 'Gap analysis to find unexplored research angles' },
  { icon: Quote, text: 'One-click citations in 6 academic styles' },
]

export default function Login() {
  const location = useLocation()
  const checkEmail = location.state?.checkEmail === true
  const passwordReset = location.state?.passwordReset === true

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const login = useLogin()
  const onSubmit = (data: FormValues) => login.mutate(data)

  return (
    <div className="flex min-h-screen bg-white dark:bg-slate-950">
      {/* ── Left — form ── */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 sm:px-10 lg:px-16 xl:px-24">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8">
            <Link
              to="/"
              className="font-display text-2xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent"
            >
              Quillara
            </Link>
            <h1 className="mt-6 text-2xl font-bold text-slate-900 dark:text-white">Welcome back</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Sign in to your research workspace</p>
          </div>

          <div className="flex flex-col gap-3 mb-4">
            {checkEmail && (
              <Alert type="success" message="Account created! Check your email to verify your address before logging in." />
            )}
            {passwordReset && (
              <Alert type="success" message="Password reset successfully. You can now log in." />
            )}
            {login.isError && extractErrorMessage(login.error) !== 'email_not_verified' && (
              <Alert message={extractErrorMessage(login.error)} />
            )}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Input
              label="Email or username"
              autoComplete="username"
              placeholder="you@example.com"
              error={errors.username?.message}
              {...register('username')}
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              error={errors.password?.message}
              {...register('password')}
            />
            <Button type="submit" fullWidth loading={login.isPending} className="mt-2">
              Sign in
            </Button>
          </form>

          <p className="mt-4 text-center text-sm">
            <Link to="/forgot-password" className="text-violet-400 hover:text-violet-300 transition">
              Forgot your password?
            </Link>
          </p>
          <p className="mt-3 text-center text-sm text-slate-500">
            No account?{' '}
            <Link to="/register" className="font-medium text-violet-400 hover:text-violet-300 transition">
              Create one free
            </Link>
          </p>
        </div>
      </div>

      {/* ── Right — brand panel (hidden on mobile) ── */}
      <div className="relative hidden lg:flex lg:flex-1 flex-col justify-center border-l border-slate-300 dark:border-slate-800 bg-gradient-to-br from-violet-950/60 via-slate-900 to-slate-950 px-12 xl:px-16">
        {/* Background glow */}
        <div className="pointer-events-none absolute top-1/4 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/10 blur-[100px]" />
        <div className="pointer-events-none absolute bottom-0 right-0 h-[250px] w-[250px] rounded-full bg-cyan-500/5 blur-[80px]" />

        <div className="relative">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
            AI Research Intelligence
          </div>
          <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-white xl:text-4xl">
            From paper stack to{' '}
            <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
              research clarity
            </span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Upload any academic paper, understand it deeply, and engage with your entire library through AI-powered research chat.
          </p>

          <ul className="mt-8 space-y-4">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-violet-700/40 bg-violet-900/40">
                  <Icon size={13} className="text-violet-400" />
                </div>
                <span className="text-sm text-slate-300">{text}</span>
              </li>
            ))}
          </ul>

          <div className="mt-10 rounded-xl border border-slate-700/50 bg-slate-800/40 p-4">
            <p className="text-xs italic leading-relaxed text-slate-400">
              "The research chat alone saves me hours per week. I can ask anything about my papers and get cited answers instantly."
            </p>
            <p className="mt-2 text-xs font-medium text-slate-500">— PhD researcher in computational biology</p>
          </div>
        </div>
      </div>
    </div>
  )
}
