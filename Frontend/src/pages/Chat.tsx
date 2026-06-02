import { useCallback, useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus,
  Send,
  Trash2,
  MessageSquare,
  Search,
  Microscope,
  BookOpen,
  X,
  ChevronDown,
  Sparkles,
  FileText,
  PanelLeft,
} from 'lucide-react'
import { toast } from 'sonner'
import { chatApi } from '@/api/chat'
import { useDocuments } from '@/hooks/useUploads'
import {
  useChatSessions,
  useChatSession,
  useCreateSession,
  useDeleteSession,
} from '@/hooks/useChat'
import type { ChatMessage, ChatMode, ChatSessionDetail } from '@/types/chat'
import { useQueryClient } from '@tanstack/react-query'
import { useBillingStatus, useUpgrade } from '@/hooks/useBilling'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MODE_META: Record<ChatMode, { label: string; icon: React.ComponentType<{ className?: string }>; description: string; color: string }> = {
  chat: {
    label: 'Chat',
    icon: MessageSquare,
    description: 'Ask questions answered by your papers',
    color: 'text-violet-400 bg-violet-950/60 border-violet-800/60',
  },
  gap_analysis: {
    label: 'Gap Analysis',
    icon: Search,
    description: 'Find research gaps across selected papers',
    color: 'text-amber-400 bg-amber-950/60 border-amber-800/60',
  },
  research: {
    label: 'Research Mentor',
    icon: Microscope,
    description: 'Guided support through your research journey',
    color: 'text-emerald-400 bg-emerald-950/60 border-emerald-800/60',
  },
}

// ---------------------------------------------------------------------------
// Subcomponents
// ---------------------------------------------------------------------------

function ModeBadge({ mode }: { mode: ChatMode }) {
  const { label, icon: Icon, color } = MODE_META[mode]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${color}`}>
      <Icon className="h-3 w-3" />
      {label}
    </span>
  )
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="block h-2 w-2 rounded-full bg-violet-400"
          animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.18, ease: 'easeInOut' }}
        />
      ))}
    </div>
  )
}

function MessageBubble({ msg }: { msg: ChatMessage | { id: string; role: 'assistant'; content: string; streaming: true } }) {
  const isUser = msg.role === 'user'
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'} mb-4`}
    >
      {!isUser && (
        <div className="mr-2 mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-900/60 ring-1 ring-violet-700/50">
          <Sparkles className="h-3.5 w-3.5 text-violet-300" />
        </div>
      )}
      <div
        className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? 'rounded-tr-sm bg-violet-600 text-white'
            : 'rounded-tl-sm bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 ring-1 ring-slate-200/60 dark:ring-slate-700/60'
        }`}
      >
        {'streaming' in msg && msg.streaming && msg.content === '' ? (
          <TypingDots />
        ) : isUser ? (
          <p className="whitespace-pre-wrap">{msg.content}</p>
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
              strong: ({ children }) => <strong className="font-semibold text-slate-900 dark:text-white">{children}</strong>,
              ul: ({ children }) => <ul className="my-2 space-y-1 pl-4 list-disc marker:text-slate-400 dark:marker:text-slate-500">{children}</ul>,
              ol: ({ children }) => <ol className="my-2 space-y-1 pl-4 list-decimal marker:text-slate-400 dark:marker:text-slate-500">{children}</ol>,
              li: ({ children }) => <li className="leading-relaxed">{children}</li>,
              code: ({ children }) => <code className="rounded bg-slate-200/60 dark:bg-slate-700/60 px-1 py-0.5 text-xs font-mono text-violet-600 dark:text-violet-300">{children}</code>,
              pre: ({ children }) => <pre className="my-2 overflow-x-auto rounded-lg bg-slate-200 dark:bg-slate-900 p-3 text-xs font-mono text-slate-700 dark:text-slate-300 ring-1 ring-slate-300 dark:ring-slate-700">{children}</pre>,
              a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-violet-400 underline underline-offset-2 hover:text-violet-300">{children}</a>,
              h1: ({ children }) => <p className="mb-1 font-semibold text-slate-900 dark:text-white">{children}</p>,
              h2: ({ children }) => <p className="mb-1 font-semibold text-slate-900 dark:text-white">{children}</p>,
              h3: ({ children }) => <p className="mb-1 font-medium text-slate-700 dark:text-slate-200">{children}</p>,
              hr: () => <hr className="my-3 border-slate-300 dark:border-slate-700" />,
              blockquote: ({ children }) => <blockquote className="border-l-2 border-violet-700 pl-3 text-slate-500 dark:text-slate-400 italic">{children}</blockquote>,
            }}
          >
            {msg.content}
          </ReactMarkdown>
        )}
      </div>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// New session modal
// ---------------------------------------------------------------------------

interface NewSessionModalProps {
  onClose: () => void
  onCreated: (id: number) => void
}

const PRO_MODES = new Set<ChatMode>(['gap_analysis', 'research'])

function NewSessionModal({ onClose, onCreated }: NewSessionModalProps) {
  const { data: documents = [] } = useDocuments()
  const { data: billing } = useBillingStatus()
  const upgrade = useUpgrade()
  const isPro = billing?.plan === 'pro'
  const ready = documents.filter((d) => d.status === 'ready')
  const [mode, setMode] = useState<ChatMode>('chat')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [title, setTitle] = useState('')
  const createSession = useCreateSession()

  function toggleDoc(id: number) {
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  async function handleCreate() {
    if (selected.size === 0) {
      toast.error('Select at least one paper')
      return
    }
    try {
      const session = await createSession.mutateAsync({
        title: title.trim() || undefined,
        mode,
        document_ids: Array.from(selected),
      })
      onCreated(session.id)
    } catch {
      toast.error('Failed to create chat session')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 8 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="w-full max-w-lg rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <h2 className="font-semibold text-slate-900 dark:text-white">New Research Chat</h2>
          <button onClick={onClose} className="text-slate-500 transition hover:text-slate-900 dark:hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Optional title */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Title <span className="text-slate-400 dark:text-slate-600">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. ResNet gap analysis"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 outline-none focus:border-violet-600 focus:ring-1 focus:ring-violet-600/40"
            />
          </div>

          {/* Mode picker */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-500 dark:text-slate-400">Mode</label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.entries(MODE_META) as [ChatMode, typeof MODE_META[ChatMode]][]).map(([m, meta]) => {
                const Icon = meta.icon
                const active = mode === m

                let trialLeft: number | null = null
                let trialExhausted = false
                if (!isPro && m === 'gap_analysis' && billing?.trial) {
                  trialLeft = billing.trial.gap_sessions_limit - billing.trial.gap_sessions_used
                  trialExhausted = trialLeft <= 0
                }
                if (!isPro && m === 'research' && billing?.trial) {
                  trialLeft = billing.trial.mentor_sessions_limit - billing.trial.mentor_sessions_used
                  trialExhausted = trialLeft <= 0
                }
                const locked = trialExhausted

                return (
                  <button
                    key={m}
                    onClick={() => locked ? upgrade.mutate() : setMode(m)}
                    className={`relative flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition ${
                      locked
                        ? 'border-slate-300/50 dark:border-slate-700/50 bg-slate-100/30 dark:bg-slate-800/30 text-slate-500 cursor-pointer'
                        : active
                          ? 'border-violet-600 bg-violet-950/40 text-white'
                          : 'border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active && !locked ? 'text-violet-400' : ''}`} />
                    <span className="text-xs font-medium">{meta.label}</span>
                    {!isPro && PRO_MODES.has(m) && (
                      <span className={`absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold border ${
                        trialExhausted
                          ? 'bg-violet-900/60 border-violet-700/40 text-violet-400'
                          : 'bg-emerald-900/60 border-emerald-700/40 text-emerald-400'
                      }`}>
                        {trialExhausted ? 'Pro' : `${trialLeft} left`}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {!isPro && PRO_MODES.has(mode) && (() => {
                const t = billing?.trial
                if (!t) return MODE_META[mode].description
                const used = mode === 'gap_analysis' ? t.gap_sessions_used : t.mentor_sessions_used
                const limit = mode === 'gap_analysis' ? t.gap_sessions_limit : t.mentor_sessions_limit
                if (used >= limit) return 'Trial used — upgrade to Pro to continue'
                return `${limit - used} free ${limit - used === 1 ? 'session' : 'sessions'} remaining`
              })()}
              {(isPro || !PRO_MODES.has(mode)) && MODE_META[mode].description}
            </p>
          </div>

          {/* Document selector */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Papers to include ({selected.size} selected)
              </label>
              <span className="text-[10px] text-slate-400 dark:text-slate-600">Select multiple to compare</span>
            </div>
            {ready.length === 0 ? (
              <p className="text-sm text-slate-500">No ready papers. Upload some first.</p>
            ) : (
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-slate-800/50 p-2">
                {ready.map((doc) => (
                  <label
                    key={doc.id}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition hover:bg-slate-200/50 dark:hover:bg-slate-700/50"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(doc.id)}
                      onChange={() => toggleDoc(doc.id)}
                      className="h-4 w-4 accent-violet-600"
                    />
                    <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="truncate text-sm text-slate-700 dark:text-slate-200">{doc.original_filename}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-slate-500 dark:text-slate-400 transition hover:text-slate-900 dark:hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={createSession.isPending || selected.size === 0}
            className="rounded-lg bg-violet-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            {createSession.isPending ? 'Creating…' : 'Start Chat'}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Chat page
// ---------------------------------------------------------------------------

type StreamingMessage = { id: string; role: 'assistant'; content: string; streaming: true }

const MSG_WARN = 400
const MSG_LIMIT = 500

function draftKey(sessionId: number) { return `chat:draft:${sessionId}` }

export default function Chat() {
  const { data: sessions = [], isLoading: sessionsLoading } = useChatSessions()
  const [activeId, setActiveId] = useState<number | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const { data: sessionDetail } = useChatSession(activeId)
  const deleteSession = useDeleteSession()
  const queryClient = useQueryClient()

  const [showNewModal, setShowNewModal] = useState(false)
  const [streamingMsg, setStreamingMsg] = useState<StreamingMessage | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  const [extraMessages, setExtraMessages] = useState<ChatMessage[]>([])
  const [hasMoreAbove, setHasMoreAbove] = useState<boolean | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const [sessionMsgCount, setSessionMsgCount] = useState(0)
  const atLimit = sessionMsgCount >= MSG_LIMIT
  const nearLimit = sessionMsgCount >= MSG_WARN && !atLimit

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setExtraMessages([])
    setHasMoreAbove(null)
    setSessionMsgCount(0)
    if (activeId !== null) {
      setInput(localStorage.getItem(draftKey(activeId)) ?? '')
    } else {
      setInput('')
    }
  }, [activeId])

  useEffect(() => {
    if (sessionDetail?.total_message_count) {
      setSessionMsgCount(sessionDetail.total_message_count)
    }
  }, [sessionDetail?.total_message_count])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [sessionDetail?.messages, streamingMsg?.content])

  function resizeTextarea() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }

  async function loadEarlier() {
    if (!activeId || loadingMore) return
    setLoadingMore(true)
    try {
      const oldestId = extraMessages[0]?.id ?? sessionDetail?.messages[0]?.id
      const page = await chatApi.getSession(activeId, oldestId ? { before_id: oldestId } : undefined)
      setExtraMessages((prev) => [...page.messages, ...prev])
      setHasMoreAbove(page.has_more)
    } catch {
      toast.error('Failed to load earlier messages')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleSend = useCallback(async () => {
    if (!input.trim() || !activeId || sending || atLimit) return
    const content = input.trim()
    setInput('')
    if (activeId) localStorage.removeItem(draftKey(activeId))
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    setSending(true)

    const userMsg: ChatMessage = {
      id: `temp-${Date.now()}` as unknown as number,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    }
    queryClient.setQueryData<ChatSessionDetail>(['chat', 'sessions', activeId], (old) =>
      old ? { ...old, messages: [...old.messages, userMsg] } : old
    )

    setStreamingMsg({ id: 'streaming', role: 'assistant', content: '', streaming: true })

    try {
      for await (const event of chatApi.streamMessage(activeId, content)) {
        if (event.type === 'delta') {
          setStreamingMsg((prev) => prev ? { ...prev, content: prev.content + event.content } : prev)
        } else if (event.type === 'done') {
          setSessionMsgCount(event.message_count)
          setStreamingMsg(null)
          queryClient.invalidateQueries({ queryKey: ['chat', 'sessions', activeId] })
          queryClient.invalidateQueries({ queryKey: ['chat', 'sessions'] })
        } else if (event.type === 'error') {
          toast.error(event.message)
          setStreamingMsg(null)
        }
      }
    } catch {
      toast.error('Connection error. Please try again.')
      setStreamingMsg(null)
    } finally {
      setSending(false)
    }
  }, [input, activeId, sending, atLimit, queryClient])

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  async function handleDeleteSession(id: number, e: React.MouseEvent) {
    e.stopPropagation()
    if (confirmDeleteId !== id) { setConfirmDeleteId(id); return }
    setConfirmDeleteId(null)
    try {
      await deleteSession.mutateAsync(id)
      if (activeId === id) setActiveId(null)
      toast.success('Session deleted')
    } catch {
      toast.error('Failed to delete session')
    }
  }

  const showLoadEarlier = hasMoreAbove ?? (sessionDetail?.has_more ?? false)

  const displayMessages: Array<ChatMessage | StreamingMessage> = [
    ...extraMessages,
    ...(sessionDetail?.messages ?? []),
    ...(streamingMsg ? [streamingMsg] : []),
  ]

  const { data: documents = [] } = useDocuments()
  const docMap = Object.fromEntries(documents.map((d) => [d.id, d.original_filename]))

  return (
    <div className="-mx-4 -my-8 flex h-[calc(100vh-4rem)] sm:-mx-6 lg:-mx-8 relative overflow-hidden">
      {/* Mobile overlay backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-10 bg-black/50 sm:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      {/* ------------------------------------------------------------------ */}
      {/* Sidebar                                                             */}
      {/* ------------------------------------------------------------------ */}
      <aside className={`
        absolute sm:relative z-20 sm:z-auto
        flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50
        h-full transition-transform duration-200
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full sm:translate-x-0'}
      `}>
        <div className="border-b border-slate-200 dark:border-slate-800 p-4">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-violet-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Research Chat</span>
          </div>
          <button
            onClick={() => setShowNewModal(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {sessionsLoading && (
            <div className="space-y-2 p-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
              ))}
            </div>
          )}

          {!sessionsLoading && sessions.length === 0 && (
            <div className="mt-8 px-3 text-center">
              <MessageSquare className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
              <p className="text-xs text-slate-500">No chats yet</p>
            </div>
          )}

          <AnimatePresence>
            {sessions.map((s) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.15 }}
              >
                <button
                  onClick={() => setActiveId(s.id)}
                  className={`group relative w-full rounded-lg p-3 text-left transition ${
                    activeId === s.id
                      ? 'bg-slate-200 dark:bg-slate-800 ring-1 ring-slate-300 dark:ring-slate-700'
                      : 'hover:bg-slate-100/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">{s.title}</p>
                    {confirmDeleteId === s.id ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          onClick={(e) => handleDeleteSession(s.id, e)}
                          aria-label="Confirm delete"
                          className="rounded px-1.5 py-0.5 text-xs font-medium text-red-400 hover:bg-red-900/30 transition"
                        >
                          Delete
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(null) }}
                          aria-label="Cancel delete"
                          className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={(e) => handleDeleteSession(s.id, e)}
                        aria-label="Delete session"
                        className="shrink-0 text-slate-400 dark:text-slate-600 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <ModeBadge mode={s.mode} />
                    <span className="text-xs text-slate-400 dark:text-slate-600">
                      {new Date(s.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </aside>

      {/* ------------------------------------------------------------------ */}
      {/* Main chat area                                                      */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        {!activeId ? (
          /* Empty state */
          <div className="flex flex-1 flex-col items-center justify-center gap-5 p-8 text-center relative">
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sessions sidebar"
              className="absolute top-3 left-3 sm:hidden p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <div className="rounded-2xl bg-violet-900/30 p-4 ring-1 ring-violet-700/40">
              <Sparkles className="mx-auto h-9 w-9 text-violet-400" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Your AI Research Assistant</h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Choose a mode below to start a new chat session backed by your uploaded papers.
              </p>
            </div>

            <div className="mt-1 grid max-w-md w-full gap-2.5">
              {(Object.entries(MODE_META) as [ChatMode, typeof MODE_META[ChatMode]][]).map(([m, meta]) => {
                const Icon = meta.icon
                return (
                  <button
                    key={m}
                    onClick={() => setShowNewModal(true)}
                    className="group flex items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 px-4 py-3.5 text-left transition hover:border-violet-700/50 hover:bg-violet-900/10"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 transition group-hover:border-violet-600 group-hover:bg-violet-900/40">
                      <Icon className="h-4 w-4 text-violet-400" />
                    </div>
                    <div className="min-w-0 text-left">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{meta.label}</p>
                      <p className="text-xs text-slate-500">{meta.description}</p>
                    </div>
                    <ChevronDown className="ml-auto h-4 w-4 -rotate-90 shrink-0 text-slate-400 dark:text-slate-600 transition group-hover:text-violet-400" />
                  </button>
                )
              })}
            </div>

            <button
              onClick={() => setShowNewModal(true)}
              className="mt-1 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              New Chat Session
            </button>
          </div>
        ) : (
          <>
            {/* Session header */}
            {sessionDetail && (
              <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 px-3 py-3 sm:px-5">
                <button
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open sessions sidebar"
                  className="sm:hidden shrink-0 p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-800 transition"
                >
                  <PanelLeft className="h-4 w-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{sessionDetail.title}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <ModeBadge mode={sessionDetail.mode} />
                    {sessionDetail.document_ids.map((id) => (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/60 px-2 py-0.5 text-xs text-slate-500 dark:text-slate-400"
                      >
                        <FileText className="h-2.5 w-2.5" />
                        {docMap[id] ?? `Document ${id}`}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* AI disclaimer */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-2 text-[11px] text-amber-700 dark:text-amber-500/80">
              AI responses may contain errors or hallucinations. Always verify claims against the original source material before academic use.
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {/* Load earlier button */}
              {showLoadEarlier && (
                <div className="mb-4 flex justify-center">
                  <button
                    onClick={loadEarlier}
                    disabled={loadingMore}
                    className="flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/60 px-4 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 transition hover:border-slate-400 dark:hover:border-slate-600 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-50"
                  >
                    <ChevronDown className="h-3 w-3 rotate-180" />
                    {loadingMore ? 'Loading…' : 'Load earlier messages'}
                  </button>
                </div>
              )}

              {displayMessages.length === 0 && !sending && (
                <div className="flex h-full items-center justify-center">
                  <p className="text-sm text-slate-400 dark:text-slate-600">Send a message to start the conversation.</p>
                </div>
              )}
              {displayMessages.map((msg) => (
                <MessageBubble key={msg.id} msg={msg} />
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Message limit banners */}
            {nearLimit && (
              <div className="mx-4 mb-1 rounded-lg border border-amber-800/40 bg-amber-950/30 px-4 py-2 text-xs text-amber-400">
                This session is approaching the {MSG_LIMIT}-message limit ({sessionMsgCount}/{MSG_LIMIT}). Consider starting a new chat soon.
              </div>
            )}
            {atLimit && (
              <div className="mx-4 mb-1 rounded-lg border border-red-800/40 bg-red-950/30 px-4 py-2 text-xs text-red-400">
                This session has reached the {MSG_LIMIT}-message limit. Start a new chat to continue.
              </div>
            )}

            {/* Input */}
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 p-4">
              <div className={`flex items-end gap-3 rounded-xl border bg-slate-100/60 dark:bg-slate-800/60 px-4 py-3 transition ${atLimit ? 'border-slate-300 dark:border-slate-700 opacity-50' : 'border-slate-300 dark:border-slate-700 focus-within:border-violet-600/60 focus-within:ring-1 focus-within:ring-violet-600/20'}`}>
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value)
                    resizeTextarea()
                    if (activeId) localStorage.setItem(draftKey(activeId), e.target.value)
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={atLimit ? 'Message limit reached — start a new chat' : 'Ask a question, request gap analysis…'}
                  disabled={sending || atLimit}
                  className="flex-1 resize-none bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder-slate-500 outline-none disabled:opacity-50"
                  style={{ maxHeight: 160 }}
                />
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || sending || atLimit}
                  aria-label="Send message"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white transition hover:bg-violet-500 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-center text-xs text-slate-400 dark:text-slate-600">
                Shift + Enter for new line
              </p>
            </div>
          </>
        )}
      </div>

      {/* New session modal */}
      <AnimatePresence>
        {showNewModal && (
          <NewSessionModal
            onClose={() => setShowNewModal(false)}
            onCreated={(id) => {
              setActiveId(id)
              setShowNewModal(false)
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
