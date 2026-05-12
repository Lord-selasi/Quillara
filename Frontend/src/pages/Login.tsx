import { Link, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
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

export default function Login() {
  const location = useLocation()
  const justRegistered = location.state?.registered === true
  const passwordReset = location.state?.passwordReset === true

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const login = useLogin()
  const onSubmit = (data: FormValues) => login.mutate(data)

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <Link to="/" className="font-display text-2xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
              StudyAid
            </Link>
            <h1 className="mt-4 text-2xl font-bold text-white">Welcome back</h1>
            <p className="mt-1 text-sm text-slate-400">Sign in to your account</p>
          </div>

          <div className="flex flex-col gap-3">
            {justRegistered && (
              <Alert type="success" message="Account created. You can now log in." />
            )}
            {passwordReset && (
              <Alert type="success" message="Password reset successfully. You can now log in." />
            )}
            {login.isError && (
              <Alert message={extractErrorMessage(login.error)} />
            )}
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-4 flex flex-col gap-4">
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
          <p className="mt-2 text-center text-sm text-slate-500">
            No account?{' '}
            <Link to="/register" className="font-medium text-violet-400 hover:text-violet-300 transition">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
