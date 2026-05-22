import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useForgotPassword } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
})

type FormValues = z.infer<typeof schema>

export default function ForgotPassword() {
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const forgotPassword = useForgotPassword()
  const onSubmit = (data: FormValues) => forgotPassword.mutate(data)

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-white dark:bg-slate-950 px-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/10 blur-[120px]" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-2xl">
          <div className="mb-8 text-center">
            <Link to="/" className="font-display text-2xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
              Quillara
            </Link>
            <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">Forgot password</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Enter your email and we'll send you a reset link.
            </p>
          </div>

          {forgotPassword.isError && (
            <Alert message={extractErrorMessage(forgotPassword.error)} />
          )}

          {forgotPassword.isSuccess ? (
            <Alert
              type="success"
              message="If that email is registered, a reset link has been sent. Check your inbox."
            />
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
              <Input
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                error={errors.email?.message}
                {...register('email')}
              />
              <Button type="submit" fullWidth loading={forgotPassword.isPending}>
                Send reset link
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-slate-500">
            <Link to="/login" className="font-medium text-violet-400 hover:text-violet-300 transition">
              Back to login
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
