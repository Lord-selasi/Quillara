import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useResetPassword } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const schema = z
  .object({
    new_password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be 72 characters or fewer')
      .refine((v) => /\d/.test(v), 'Password must contain at least one number')
      .refine((v) => /[a-zA-Z]/.test(v), 'Password must contain at least one letter'),
    confirm_password: z.string(),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })

type FormValues = z.infer<typeof schema>

export default function ResetPassword() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const resetPassword = useResetPassword()
  const onSubmit = (data: FormValues) => resetPassword.mutate({ token, ...data })

  const shell = (
    <div className="relative flex min-h-screen items-center justify-center bg-white dark:bg-slate-950 px-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-600/10 blur-[120px]" />
      </div>
      <div className="relative w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 shadow-2xl">
          {!token ? (
            <div className="text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">Invalid or missing reset token.</p>
              <Link
                to="/forgot-password"
                className="mt-4 inline-block text-sm font-medium text-violet-400 hover:text-violet-300 transition"
              >
                Request a new link
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-8 text-center">
                <Link to="/" className="font-display text-2xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                  Quillara
                </Link>
                <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">Set new password</h1>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choose a strong password.</p>
              </div>

              {resetPassword.isError && (
                <Alert message={extractErrorMessage(resetPassword.error)} />
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
                <Input
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  error={errors.new_password?.message}
                  {...register('new_password')}
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  error={errors.confirm_password?.message}
                  {...register('confirm_password')}
                />
                <Button type="submit" fullWidth loading={resetPassword.isPending} className="mt-2">
                  Reset password
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )

  return shell
}
