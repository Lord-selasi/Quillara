import api from './axios'

export interface TrialUsage {
  url_imports_used: number
  url_imports_limit: number
  gap_sessions_used: number
  gap_sessions_limit: number
  mentor_sessions_used: number
  mentor_sessions_limit: number
}

export interface BillingStatus {
  plan: 'free' | 'pro'
  status: string | null
  current_period_end: string | null
  trial: TrialUsage
}

export const billingApi = {
  async getStatus(): Promise<BillingStatus> {
    const res = await api.get<BillingStatus>('/billing/status')
    return res.data
  },

  async createCheckout(): Promise<{ checkout_url: string }> {
    const res = await api.post<{ checkout_url: string }>('/billing/checkout')
    return res.data
  },

  async createPortal(): Promise<{ portal_url: string }> {
    const res = await api.post<{ portal_url: string }>('/billing/portal')
    return res.data
  },
}
