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
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="rounded-2xl bg-white p-8 shadow-sm border border-gray-100">
          <div className="mb-8 text-center">
            <Link to="/" className="text-2xl font-bold text-indigo-600">StudyAid</Link>
            <h1 className="mt-4 text-2xl font-bold text-gray-900">Forgot password</h1>
            <p className="mt-1 text-sm text-gray-500">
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

          <p className="mt-6 text-center text-sm text-gray-500">
            <Link to="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
              Back to login
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
