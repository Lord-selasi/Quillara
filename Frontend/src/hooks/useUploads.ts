import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { uploadsApi } from '@/api/uploads'
import type { CitationUpdate, Document } from '@/types/document'

const QUERY_KEY = ['uploads']

// Stop polling a processing document after 10 minutes — worker jobs time out at 15 min
// and Railway deployments can drop queued jobs. Avoids infinite polling on stuck docs.
const PROCESSING_POLL_LIMIT_MS = 10 * 60 * 1000

export function useDocuments() {
  return useQuery<Document[]>({
    queryKey: QUERY_KEY,
    queryFn: () => uploadsApi.list(),
    refetchInterval: (query) => {
      const docs: Document[] = query.state.data ?? []
      const now = Date.now()
      const hasActiveProcessing = docs.some((d) => {
        if (d.status !== 'processing' && d.status !== 'pending') return false
        return now - new Date(d.created_at).getTime() < PROCESSING_POLL_LIMIT_MS
      })
      return hasActiveProcessing ? 4000 : false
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

export function useRelatedPapers(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...QUERY_KEY, id, 'related-papers'],
    queryFn: () => uploadsApi.getRelatedPapers(id),
    enabled,
    staleTime: 30 * 60 * 1000, // mirror the 30-min server-side cache
    retry: false,
  })
}
