import axios from 'axios'
import { tokenStore } from '@/store/auth'

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete'])

function getCsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_BASE_URL ?? ''}/api/v1`,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  if (MUTATING_METHODS.has(config.method?.toLowerCase() ?? '')) {
    const csrf = getCsrfToken()
    if (csrf) config.headers['X-CSRF-Token'] = csrf
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const url: string = error.config?.url ?? ''
      // Auth endpoints return 401 for bad credentials — don't redirect, let the
      // component show the error. Only redirect when an authenticated session expires.
      const isAuthEndpoint = url.includes('/auth/')
      if (!isAuthEndpoint) {
        tokenStore.clear()
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export default api
