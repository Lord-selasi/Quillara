export interface User {
  id: number
  email: string
  username: string
  is_active: boolean
  is_premium: boolean
  is_admin: boolean
  created_at: string
}

export interface Token {
  access_token: string
  token_type: string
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

export interface ApiError {
  detail: string | { msg: string; type: string }[]
}
