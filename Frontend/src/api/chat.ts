import api from './axios'
import type { ChatSession, ChatSessionDetail, CreateSessionRequest } from '@/types/chat'

const BASE = `${import.meta.env.VITE_API_BASE_URL ?? ''}/api/v1/chat/sessions`

export const chatApi = {
  async createSession(data: CreateSessionRequest): Promise<ChatSession> {
    const res = await api.post<ChatSession>('/chat/sessions', data)
    return res.data
  },

  async listSessions(): Promise<ChatSession[]> {
    const res = await api.get<ChatSession[]>('/chat/sessions')
    return res.data
  },

  async getSession(id: number, params?: { before_id?: number }): Promise<ChatSessionDetail> {
    const res = await api.get<ChatSessionDetail>(`/chat/sessions/${id}`, { params })
    return res.data
  },

  async deleteSession(id: number): Promise<void> {
    await api.delete(`/chat/sessions/${id}`)
  },

  async updateTitle(id: number, title: string): Promise<ChatSession> {
    const res = await api.patch<ChatSession>(`/chat/sessions/${id}`, { title })
    return res.data
  },

  /**
   * Stream a message via SSE (fetch + ReadableStream — EventSource only supports GET).
   * Calls onDelta for each streamed token, onDone when complete.
   */
  async *streamMessage(
    sessionId: number,
    content: string,
  ): AsyncGenerator<{ type: 'delta'; content: string } | { type: 'done'; message_id: number; message_count: number } | { type: 'error'; message: string }> {
    const csrfToken = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)?.[1]
    const res = await fetch(`${BASE}/${sessionId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': decodeURIComponent(csrfToken) } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ content }),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => 'Unknown error')
      yield { type: 'error', message: text }
      return
    }

    const reader = res.body!.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        try {
          const payload = JSON.parse(line.slice(6))
          yield payload
        } catch {
          // malformed line — skip
        }
      }
    }
  },
}
