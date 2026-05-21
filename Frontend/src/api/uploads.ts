import api from './axios'
import type { CitationMetadata, CitationUpdate, Document, DocumentDetail, DocumentSection, DocumentSummary, RelatedPaper, UploadResponse } from '@/types/document'

export const uploadsApi = {
  async upload(file: File): Promise<UploadResponse> {
    const form = new FormData()
    form.append('file', file)
    const res = await api.post<UploadResponse>('/uploads', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return res.data
  },

  async list(limit = 50, offset = 0): Promise<Document[]> {
    const res = await api.get<Document[]>('/uploads', { params: { limit, offset } })
    return res.data
  },

  async get(id: number): Promise<DocumentDetail> {
    const res = await api.get<DocumentDetail>(`/uploads/${id}`)
    return res.data
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/uploads/${id}`)
  },

  async getSummary(id: number): Promise<DocumentSummary> {
    const res = await api.get<DocumentSummary>(`/uploads/${id}/summary`)
    return res.data
  },

  async getSections(id: number): Promise<DocumentSection[]> {
    const res = await api.get<DocumentSection[]>(`/uploads/${id}/sections`)
    return res.data
  },

  async getCitation(id: number): Promise<CitationMetadata> {
    const res = await api.get<CitationMetadata>(`/uploads/${id}/citation`)
    return res.data
  },

  async updateCitation(id: number, data: CitationUpdate): Promise<CitationMetadata> {
    const res = await api.patch<CitationMetadata>(`/uploads/${id}/citation`, data)
    return res.data
  },

  async fromUrl(url: string): Promise<UploadResponse> {
    const res = await api.post<UploadResponse>('/uploads/from-url', { url })
    return res.data
  },

  async getRelatedPapers(id: number): Promise<RelatedPaper[]> {
    const res = await api.get<RelatedPaper[]>(`/uploads/${id}/related-papers`)
    return res.data
  },
}
