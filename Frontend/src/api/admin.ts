import api from './axios'
import type { MetricsSnapshot } from '@/types/admin'

export const adminApi = {
  async getMetrics(): Promise<MetricsSnapshot> {
    const res = await api.get<MetricsSnapshot>('/admin/metrics')
    return res.data
  },
}
