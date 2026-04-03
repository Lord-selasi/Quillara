import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { uploadsApi } from '@/api/uploads'

const QUERY_KEY = ['uploads']

export function useDocuments() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: uploadsApi.list,
  })
}

export function useDocumentDetail(id: number) {
  return useQuery({
    queryKey: [...QUERY_KEY, id],
    queryFn: () => uploadsApi.get(id),
    // Presigned URLs expire — don't serve stale ones from cache
    staleTime: 0,
  })
}

export function useUploadDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => uploadsApi.upload(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
  })
}

export function useDeleteDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => uploadsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
  })
}
