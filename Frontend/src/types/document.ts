export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed'

export interface Document {
  id: number
  original_filename: string
  mime_type: string
  size_bytes: number
  status: DocumentStatus
  failure_reason: string | null
  created_at: string
}

export interface DocumentDetail extends Document {
  download_url: string
}

export interface DocumentSummary {
  document_id: number
  summary: string
  model: string
  created_at: string
}

export interface UploadResponse {
  message: string
  document: Document
}
