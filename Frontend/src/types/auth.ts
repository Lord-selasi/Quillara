export interface User {
  id: number
  email: string
  username: string
  is_active: boolean
  is_premium: boolean
  is_admin: boolean
  email_verified: boolean
  created_at: string
}

export interface RegisterPayload {
  email: string
  username: string
  password: string
}

export interface LoginPayload {
  username: string
  password: string
}

export interface ChangePasswordPayload {
  old_password: string
  new_password: string
  confirm_password: string
}

export interface ForgotPasswordPayload {
  email: string
}

export interface ResetPasswordPayload {
  token: string
  new_password: string
  confirm_password: string
}

export interface ResendVerificationPayload {
  email: string
}

export interface VerifyCodePayload {
  email: string
  code: string
}

export interface ApiError {
  detail: string | { msg: string; type: string }[]
}
