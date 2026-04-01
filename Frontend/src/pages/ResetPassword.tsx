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

  const onSubmit = (data: FormValues) =>
    resetPassword.mutate({ token, ...data })

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-sm border border-gray-100 text-center">
          <p className="text-sm text-gray-500">Invalid or missing reset token.</p>
          <Link to="/forgot-password" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500">
            Request a new link
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="rounded-2xl bg-white p-8 shadow-sm border border-gray-100">
          <div className="mb-8 text-center">
            <Link to="/" className="text-2xl font-bold text-indigo-600">StudyAid</Link>
            <h1 className="mt-4 text-2xl font-bold text-gray-900">Set new password</h1>
            <p className="mt-1 text-sm text-gray-500">Choose a strong password.</p>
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
        </div>
      </div>
    </div>
  )
}
