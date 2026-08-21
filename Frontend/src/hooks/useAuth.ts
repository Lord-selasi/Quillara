import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { AxiosError } from 'axios'
import { authApi } from '@/api/auth'
import { tokenStore } from '@/store/auth'
import type { RegisterPayload, LoginPayload, ChangePasswordPayload, ForgotPasswordPayload, ResetPasswordPayload, ResendVerificationPayload, VerifyCodePayload } from '@/types/auth'

export function useCurrentUser() {
  return useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
    retry: false,
    staleTime: 1000 * 60 * 5,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: (data: LoginPayload) => authApi.login(data),
    onSuccess: () => {
      tokenStore.setAuthenticated(true)
      queryClient.invalidateQueries({ queryKey: ['me'] })
      navigate('/dashboard')
    },
    onError: (error: Error, variables) => {
      if (error instanceof AxiosError && error.response?.status === 403 && error.response?.data?.detail === 'email_not_verified') {
        navigate('/resend-verification', { state: { email: variables.username } })
      }
    },
  })
}

export function useRegister() {
  const navigate = useNavigate()

  return useMutation({
    mutationFn: (data: RegisterPayload) => authApi.register(data),
    onSuccess: (_data, variables) => {
      navigate('/verify-code', { state: { email: variables.email } })
    },
  })
}

export function useVerifyCode() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    // On success the server has set the auth cookies — treat as logged in.
    mutationFn: (data: VerifyCodePayload) => authApi.verifyCode(data),
    onSuccess: () => {
      tokenStore.setAuthenticated(true)
      queryClient.invalidateQueries({ queryKey: ['me'] })
      navigate('/dashboard')
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return async () => {
    try {
      await authApi.logout()
    } finally {
      tokenStore.clear()
      queryClient.clear()
      navigate('/login')
    }
  }
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (data: ChangePasswordPayload) => authApi.changePassword(data),
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (data: ForgotPasswordPayload) => authApi.forgotPassword(data),
  })
}

export function useResetPassword() {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: (data: ResetPasswordPayload) => authApi.resetPassword(data),
    onSuccess: () => navigate('/login', { state: { passwordReset: true } }),
  })
}

export function useVerifyEmail() {
  return useMutation({
    mutationFn: (token: string) => authApi.verifyEmail(token),
  })
}

export function useResendVerification() {
  return useMutation({
    mutationFn: (data: ResendVerificationPayload) => authApi.resendVerification(data),
  })
}
