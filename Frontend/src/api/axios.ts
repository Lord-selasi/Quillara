import axios from 'axios'
import { tokenStore } from '@/store/auth'

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_BASE_URL ?? ''}/api/v1`,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only redirect on 401 if a token existed — that means the session expired.
    // A 401 with no token is a failed login attempt; let React Query surface it.
    if (error.response?.status === 401 && tokenStore.get()) {
      tokenStore.clear()
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default api
