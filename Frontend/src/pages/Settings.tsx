import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useCurrentUser, useChangePassword } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const schema = z
  .object({
    old_password: z.string().min(8, 'Current password must be at least 8 characters'),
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

export default function Settings() {
  const { data: user } = useCurrentUser()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const changePassword = useChangePassword()

  const onSubmit = (data: FormValues) => {
    changePassword.mutate(data, { onSuccess: () => reset() })
  }

  return (
    <div className="max-w-2xl">
      <h1 className="mb-8 text-2xl font-bold text-gray-900">Settings</h1>

      {/* Account info */}
      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="mb-4 font-semibold text-gray-900">Account</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
              Email
            </p>
            <p className="mt-1 text-sm text-gray-900">{user?.email}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
              Username
            </p>
            <p className="mt-1 text-sm text-gray-900">{user?.username}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
              Plan
            </p>
            <p className="mt-1 text-sm text-gray-900">
              {user?.is_premium ? 'Premium' : 'Free'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
              Member since
            </p>
            <p className="mt-1 text-sm text-gray-900">
              {user?.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Change password */}
      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <h2 className="mb-4 font-semibold text-gray-900">Change password</h2>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          {changePassword.isError && (
            <Alert message={extractErrorMessage(changePassword.error)} />
          )}
          {changePassword.isSuccess && (
            <Alert type="success" message="Password updated successfully." />
          )}

          <Input
            label="Current password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            error={errors.old_password?.message}
            {...register('old_password')}
          />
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

          <div className="mt-2">
            <Button type="submit" loading={changePassword.isPending}>
              Update password
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
