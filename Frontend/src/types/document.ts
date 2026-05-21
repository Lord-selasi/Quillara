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

export interface DocumentSection {
  id: number
  document_id: number
  section_index: number
  title: string
  summary: string | null
  model: string | null
  created_at: string
}

export interface UploadResponse {
  message: string
  document: Document
}

export interface CitationMetadata {
  document_id: number
  authors: string | null
  title: string | null
  year: string | null
  institution: string | null
  thesis_type: string | null
  doi: string | null
  url: string | null
  source: 'extracted' | 'manual'
}

export interface CitationUpdate {
  authors?: string | null
  title?: string | null
  year?: string | null
  institution?: string | null
  thesis_type?: string | null
  doi?: string | null
  url?: string | null
}

export interface RelatedPaper {
  paper_id: string
  title: string
  authors: string[]
  year: number | null
  abstract: string | null
  citation_count: number
  open_access_url: string | null
  doi: string | null
  arxiv_id: string | null
  relation: 'reference' | 'citation' | 'recommendation'
}
