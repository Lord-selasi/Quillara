import { Link, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Mail } from 'lucide-react'
import { useResendVerification } from '@/hooks/useAuth'
import { extractErrorMessage } from '@/lib/utils'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Alert from '@/components/ui/Alert'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
})

type FormValues = z.infer<typeof schema>

export default function ResendVerification() {
  const location = useLocation()
  const prefillEmail: string = location.state?.email ?? ''

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: prefillEmail },
  })

  const resend = useResendVerification()
  const onSubmit = (data: FormValues) => resend.mutate(data)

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
            <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-violet-700/40 bg-violet-900/40">
              <Mail className="h-5 w-5 text-violet-400" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Verify your email</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Enter your email and we'll send a new verification link.
            </p>
          </div>

          {resend.isError && (
            <div className="mb-4">
              <Alert message={extractErrorMessage(resend.error)} />
            </div>
          )}

          {resend.isSuccess ? (
            <Alert
              type="success"
              message="If that email is registered and unverified, a new verification link has been sent. Check your inbox."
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
              <Button type="submit" fullWidth loading={resend.isPending}>
                Send verification email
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
