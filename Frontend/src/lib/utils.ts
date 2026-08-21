import { AxiosError } from 'axios'
import type { ApiError } from '@/types/auth'

export function extractErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as ApiError | undefined
    if (!data) return 'An unexpected error occurred'
    if (typeof data.detail === 'string') return data.detail
    if (Array.isArray(data.detail)) return data.detail[0]?.msg ?? 'Validation error'
    if (data.detail && typeof data.detail === 'object' && 'reason' in data.detail) {
      return String((data.detail as { reason: unknown }).reason)
    }
  }
  return 'An unexpected error occurred'
}
