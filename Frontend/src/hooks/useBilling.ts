import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { billingApi } from '@/api/billing'

export function useBillingStatus() {
  return useQuery({
    queryKey: ['billing-status'],
    queryFn: billingApi.getStatus,
    staleTime: 1000 * 60 * 5,
    retry: false,
  })
}

export function useUpgrade() {
  return useMutation({
    mutationFn: billingApi.createCheckout,
    onSuccess: ({ checkout_url }) => {
      window.location.href = checkout_url
    },
  })
}

export function useManageBilling() {
  return useMutation({
    mutationFn: billingApi.createPortal,
    onSuccess: ({ portal_url }) => {
      window.location.href = portal_url
    },
  })
}
