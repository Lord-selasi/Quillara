import api from './axios'
import type { Document, DocumentDetail, UploadResponse } from '@/types/document'

export const uploadsApi = {
  async upload(file: File): Promise<UploadResponse> {
    const form = new FormData()
    form.append('file', file)
    const res = await api.post<UploadResponse>('/uploads', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return res.data
  },

  async list(): Promise<Document[]> {
    const res = await api.get<Document[]>('/uploads')
    return res.data
  },

  async get(id: number): Promise<DocumentDetail> {
    const res = await api.get<DocumentDetail>(`/uploads/${id}`)
    return res.data
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/uploads/${id}`)
  },
}
