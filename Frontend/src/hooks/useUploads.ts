import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { uploadsApi } from '@/api/uploads'
import type { CitationUpdate, Document } from '@/types/document'

const QUERY_KEY = ['uploads']

export function useDocuments() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: uploadsApi.list,
    // Poll every 4 seconds while any document is still being processed.
    // Once all are ready/failed the interval stops.
    refetchInterval: (query) => {
      const docs: Document[] = query.state.data ?? []
      const hasProcessing = docs.some(
        (d) => d.status === 'processing' || d.status === 'pending',
      )
      return hasProcessing ? 4000 : false
    },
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

export function useImportFromUrl() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (url: string) => uploadsApi.fromUrl(url),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
  })
}

export function useDocumentSummary(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEY, id, 'summary'],
    queryFn: () => uploadsApi.getSummary(id),
    enabled,
    // Summaries don't change once generated — cache indefinitely
    staleTime: Infinity,
  })
}

export function useDocumentSections(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEY, id, 'sections'],
    queryFn: () => uploadsApi.getSections(id),
    enabled,
    staleTime: Infinity,
  })
}

export function useDocumentCitation(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEY, id, 'citation'],
    queryFn: () => uploadsApi.getCitation(id),
    enabled,
    staleTime: Infinity,
  })
}

export function useUpdateCitation(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CitationUpdate) => uploadsApi.updateCitation(id, data),
    onSuccess: (updated) => {
      queryClient.setQueryData([...QUERY_KEY, id, 'citation'], updated)
    },
  })
}
