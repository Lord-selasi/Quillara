import api from './axios'
import type {
  User,
  RegisterPayload,
  LoginPayload,
  ChangePasswordPayload,
  ForgotPasswordPayload,
  ResetPasswordPayload,
  ResendVerificationPayload,
  VerifyCodePayload,
} from '@/types/auth'

export const authApi = {
  async register(data: RegisterPayload): Promise<User> {
    const res = await api.post<User>('/auth/register', data)
    return res.data
  },

  async login(data: LoginPayload): Promise<{ message: string }> {
    // FastAPI's OAuth2PasswordRequestForm requires form-encoded body.
    // The server sets an httpOnly cookie — no token in the response body.
    const form = new URLSearchParams()
    form.append('username', data.username)
    form.append('password', data.password)
    const res = await api.post<{ message: string }>('/auth/login', form, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    return res.data
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout')
  },

  async me(): Promise<User> {
    const res = await api.get<User>('/auth/me')
    return res.data
  },

  async changePassword(data: ChangePasswordPayload): Promise<{ message: string }> {
    const res = await api.post<{ message: string }>('/auth/change-password', data)
    return res.data
  },

  async forgotPassword(data: ForgotPasswordPayload): Promise<{ message: string }> {
    const res = await api.post<{ message: string }>('/auth/forgot-password', data)
    return res.data
  },

  async resetPassword(data: ResetPasswordPayload): Promise<{ message: string }> {
    const res = await api.post<{ message: string }>('/auth/reset-password', data)
    return res.data
  },

  async verifyEmail(token: string): Promise<{ message: string }> {
    const res = await api.get<{ message: string }>('/auth/verify-email', { params: { token } })
    return res.data
  },

  async resendVerification(data: ResendVerificationPayload): Promise<{ message: string }> {
    const res = await api.post<{ message: string }>('/auth/resend-verification', data)
    return res.data
  },

  async verifyCode(data: VerifyCodePayload): Promise<{ message: string }> {
    // On success the server sets the auth cookies (logs the user in).
    const res = await api.post<{ message: string }>('/auth/verify-code', data)
    return res.data
  },
}
