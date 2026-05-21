export type ChatMode = 'chat' | 'gap_analysis' | 'research'
export type MessageRole = 'user' | 'assistant'

export interface ChatSession {
  id: number
  title: string
  mode: ChatMode
  document_ids: number[]
  created_at: string
  updated_at: string
  message_count: number
}

export interface ChatMessage {
  id: number
  role: MessageRole
  content: string
  created_at: string
}

export interface ChatSessionDetail extends ChatSession {
  messages: ChatMessage[]
  has_more: boolean
  total_message_count: number
}

export interface CreateSessionRequest {
  title?: string
  mode: ChatMode
  document_ids: number[]
}
