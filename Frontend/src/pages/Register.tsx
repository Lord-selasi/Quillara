import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Upload, Sparkles, MessageSquare, Quote } from 'lucide-react'
import { useRegister } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const schema = z
  .object({
    email: z.string().email('Enter a valid email address'),
    username: z
      .string()
      .min(3, 'Username must be at least 3 characters')
      .max(50, 'Username must be 50 characters or fewer')
      .regex(
        /^[a-zA-Z0-9_-]+$/,
        'Username may only contain letters, numbers, underscores, and hyphens'
      ),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be 72 characters or fewer')
      .refine((v) => /\d/.test(v), 'Password must contain at least one number')
      .refine((v) => /[a-zA-Z]/.test(v), 'Password must contain at least one letter'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

type FormValues = z.infer<typeof schema>

const highlights = [
  { icon: Upload, title: 'Upload or import', desc: 'PDF, DOCX, arXiv, DOI — any format' },
  { icon: Sparkles, title: 'AI section summaries', desc: 'Every section summarised individually' },
  { icon: MessageSquare, title: 'Research Chat', desc: 'Chat, gap analysis, AI mentoring' },
  { icon: Quote, title: 'Instant citations', desc: 'APA, MLA, Chicago, Harvard, IEEE, Vancouver' },
]

export default function Register() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const registerMutation = useRegister()
  const onSubmit = ({ email, username, password }: FormValues) =>
    registerMutation.mutate({ email, username, password })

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
            <h1 className="mt-6 text-2xl font-bold text-slate-900 dark:text-white">Create your account</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Free to start. No credit card required.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            {registerMutation.isError && (
              <Alert message={extractErrorMessage(registerMutation.error)} />
            )}
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Username"
              autoComplete="username"
              placeholder="johndoe"
              error={errors.username?.message}
              {...register('username')}
            />
            <div>
              <Input
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="••••••••"
                error={errors.password?.message}
                {...register('password')}
              />
              <p className="mt-1 text-xs text-slate-500">Min 8 characters, at least one letter and one number</p>
            </div>
            <Input
              label="Confirm password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <Button type="submit" fullWidth loading={registerMutation.isPending} className="mt-2">
              Create account
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-violet-400 hover:text-violet-300 transition">
              Sign in
            </Link>
          </p>
        </div>
      </div>

      {/* ── Right — brand panel (hidden on mobile) ── */}
      <div className="relative hidden lg:flex lg:flex-1 flex-col justify-center border-l border-slate-300 dark:border-slate-800 bg-gradient-to-br from-violet-950/60 via-slate-900 to-slate-950 px-12 xl:px-16">
        <div className="pointer-events-none absolute top-1/4 left-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/10 blur-[100px]" />

        <div className="relative">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
            Free to get started
          </div>
          <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-white xl:text-4xl">
            Everything you need to{' '}
            <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
              research smarter
            </span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Join researchers who use Quillara to move from a pile of papers to a clear, citable argument — faster than any other workflow.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3">
            {highlights.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-xl border border-slate-700/50 bg-slate-800/60 p-4"
              >
                <div className="mb-2.5 flex h-7 w-7 items-center justify-center rounded-lg border border-violet-700/40 bg-violet-900/40">
                  <Icon size={14} className="text-violet-400" />
                </div>
                <p className="text-sm font-semibold text-white">{title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{desc}</p>
              </div>
            ))}
          </div>

          <p className="mt-8 text-xs text-slate-600">
            Free plan includes 5 papers. No payment info needed.
          </p>
        </div>
      </div>
    </div>
  )
}
