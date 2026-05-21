import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { chatApi } from '@/api/chat'
import type { CreateSessionRequest } from '@/types/chat'

const SESSIONS_KEY = ['chat', 'sessions']
const sessionKey = (id: number) => ['chat', 'sessions', id]

export function useChatSessions() {
  return useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: chatApi.listSessions,
  })
}

export function useChatSession(id: number | null) {
  return useQuery({
    queryKey: sessionKey(id!),
    queryFn: () => chatApi.getSession(id!),
    enabled: id !== null,
    staleTime: 0,
  })
}

export function useCreateSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateSessionRequest) => chatApi.createSession(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SESSIONS_KEY })
    },
  })
}

export function useDeleteSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => chatApi.deleteSession(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: SESSIONS_KEY })
    },
  })
}

export function useUpdateSessionTitle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, title }: { id: number; title: string }) =>
      chatApi.updateTitle(id, title),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: SESSIONS_KEY })
      queryClient.invalidateQueries({ queryKey: sessionKey(updated.id) })
    },
  })
}
