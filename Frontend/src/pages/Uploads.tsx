import { useRef, useState, useEffect, DragEvent, ChangeEvent } from 'react'
import {
  useDocuments,
  useUploadDocument,
  useDeleteDocument,
  useDocumentDetail,
  useDocumentSections,
  useDocumentCitation,
  useUpdateCitation,
} from '@/hooks/useUploads'
import { useCurrentUser } from '@/hooks/useAuth'
import Alert from '@/components/ui/Alert'
import Button from '@/components/ui/Button'
import type { Document, DocumentStatus } from '@/types/document'

const ACCEPTED_TYPES = [
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]
const ACCEPTED_EXTENSIONS = ['.pdf', '.txt', '.docx']
const MAX_SIZE_BYTES = 25 * 1024 * 1024

type CitationStyle = 'APA' | 'MLA' | 'Chicago' | 'Harvard' | 'IEEE' | 'Vancouver'
type ThesisType = 'PhD' | "Master's" | "Bachelor's"

interface CitationMeta {
  author: string
  title: string
  year: string
  institution: string
  thesisType: ThesisType
  url: string
}

const CITATION_STYLES: CitationStyle[] = ['APA', 'MLA', 'Chicago', 'Harvard', 'IEEE', 'Vancouver']
const THESIS_TYPES: ThesisType[] = ['PhD', "Master's", "Bachelor's"]

// Labels per style per thesis type — sourced from official style guides
const THESIS_LABELS: Record<ThesisType, Record<string, string>> = {
  PhD: {
    apa: 'Doctoral dissertation',
    mla: 'PhD diss.',
    chicago: 'PhD diss.',
    harvard: 'PhD thesis',
    ieee: 'Ph.D. dissertation',
    vancouver: 'dissertation',
  },
  "Master's": {
    apa: "Master's thesis",
    mla: "Master's thesis",
    chicago: "Master's thesis",
    harvard: "Master's thesis",
    ieee: "Master's thesis",
    vancouver: 'thesis',
  },
  "Bachelor's": {
    apa: "Bachelor's thesis",
    mla: "Bachelor's thesis",
    chicago: "Bachelor's thesis",
    harvard: "Bachelor's thesis",
    ieee: "Bachelor's thesis",
    vancouver: 'thesis',
  },
}

// ── Author parsing ──────────────────────────────────────────────────────────
// Accepts "Last, First M." or "First Last" for a single author, and
// "Last, First and Last, First" for multiple (the format the extractor returns).

interface ParsedAuthor { last: string; firsts: string }

function parseAuthors(raw: string): ParsedAuthor[] {
  return raw
    .split(/\s+and\s+/i)
    .map((part) => {
      const t = part.trim()
      if (!t) return null
      const comma = t.indexOf(',')
      if (comma !== -1) {
        return { last: t.slice(0, comma).trim(), firsts: t.slice(comma + 1).trim() }
      }
      // "First Last" fallback
      const words = t.split(/\s+/)
      return { last: words[words.length - 1], firsts: words.slice(0, -1).join(' ') }
    })
    .filter((a): a is ParsedAuthor => a !== null && a.last.length > 0)
}

// "John Andrew" → "J. A."
function dotInitials(firsts: string): string {
  return firsts.split(/\s+/).filter(Boolean).map((n) => `${n[0]}.`).join(' ')
}

// "John Andrew" → "JA"  (Vancouver style)
function bareInitials(firsts: string): string {
  return firsts.split(/\s+/).filter(Boolean).map((n) => n[0]).join('')
}

// ── Formatter ───────────────────────────────────────────────────────────────

function formatCitation(meta: CitationMeta, style: CitationStyle): string {
  const { author, title, year, institution, thesisType, url } = meta
  if (!author.trim() || !title.trim() || !year.trim() || !institution.trim()) return ''

  const authors = parseAuthors(author)
  if (!authors.length) return ''

  const label = THESIS_LABELS[thesisType]
  const urlPart = url.trim() ? ` ${url.trim()}` : ''

  switch (style) {

    case 'APA': {
      // APA 7th ed. (2020): Last, F. M., & Last, F. M. (Year). Title [Type, Institution]. URL
      const fmt = authors.map((a) => {
        const i = dotInitials(a.firsts)
        return i ? `${a.last}, ${i}` : a.last
      })
      let authorStr: string
      if (fmt.length === 1) {
        authorStr = fmt[0]
      } else if (fmt.length <= 20) {
        authorStr = fmt.slice(0, -1).join(', ') + ', & ' + fmt[fmt.length - 1]
      } else {
        // 21+ authors: first 19, ellipsis, last author
        authorStr = fmt.slice(0, 19).join(', ') + ', . . . ' + fmt[fmt.length - 1]
      }
      return `${authorStr} (${year}). ${title} [${label.apa}, ${institution}].${urlPart}`
    }

    case 'MLA': {
      // MLA 9th ed. (2021): Last, First[, and First Last]. "Title." Type, Institution, Year.
      // 3+ authors: first author (inverted) + et al.
      let authorStr: string
      if (authors.length === 1) {
        const a = authors[0]
        authorStr = a.firsts ? `${a.last}, ${a.firsts}` : a.last
      } else if (authors.length === 2) {
        const [a1, a2] = authors
        const s1 = a1.firsts ? `${a1.last}, ${a1.firsts}` : a1.last
        const s2 = a2.firsts ? `${a2.firsts} ${a2.last}` : a2.last
        authorStr = `${s1}, and ${s2}`
      } else {
        const a = authors[0]
        authorStr = (a.firsts ? `${a.last}, ${a.firsts}` : a.last) + ', et al.'
      }
      const mlaAuthor = authorStr.endsWith('.') ? authorStr : `${authorStr}.`
      return `${mlaAuthor} "${title}." ${label.mla}, ${institution}, ${year}.`
    }

    case 'Chicago': {
      // Chicago 17th ed. (2017) bibliography: Last, First[, and First Last]. "Title." Type, Institution, Year.
      // 4+ authors: first author et al.
      let authorStr: string
      if (authors.length === 1) {
        const a = authors[0]
        authorStr = a.firsts ? `${a.last}, ${a.firsts}` : a.last
      } else if (authors.length <= 3) {
        const s1 = authors[0].firsts ? `${authors[0].last}, ${authors[0].firsts}` : authors[0].last
        const rest = authors.slice(1).map((a) => a.firsts ? `${a.firsts} ${a.last}` : a.last)
        authorStr = s1 + ', and ' + rest.join(', and ')
      } else {
        const a = authors[0]
        authorStr = (a.firsts ? `${a.last}, ${a.firsts}` : a.last) + ', et al.'
      }
      const chicagoAuthor = authorStr.endsWith('.') ? authorStr : `${authorStr}.`
      return `${chicagoAuthor} "${title}." ${label.chicago}, ${institution}, ${year}.`
    }

    case 'Harvard': {
      // Harvard: Last, F.[, Last, F. and Last, F.] (Year) Title. Type. Institution.
      const fmt = authors.map((a) => {
        const i = dotInitials(a.firsts)
        return i ? `${a.last}, ${i}` : a.last
      })
      let authorStr: string
      if (fmt.length === 1) {
        authorStr = fmt[0]
      } else {
        authorStr = fmt.slice(0, -1).join(', ') + ' and ' + fmt[fmt.length - 1]
      }
      return `${authorStr} (${year}) ${title}. ${label.harvard}. ${institution}.`
    }

    case 'IEEE': {
      // IEEE Editorial Style Manual: F. M. Last[, F. M. Last, and F. M. Last], "Title," Type, Institution, Year.
      const fmt = authors.map((a) => {
        const i = dotInitials(a.firsts)
        return i ? `${i} ${a.last}` : a.last
      })
      let authorStr: string
      if (fmt.length === 1) {
        authorStr = fmt[0]
      } else if (fmt.length === 2) {
        authorStr = fmt[0] + ' and ' + fmt[1]
      } else {
        authorStr = fmt.slice(0, -1).join(', ') + ', and ' + fmt[fmt.length - 1]
      }
      return `${authorStr}, "${title}," ${label.ieee}, ${institution}, ${year}.`
    }

    case 'Vancouver': {
      // ICMJE Vancouver style: Last AB[, Last AB]. Title [type]. Institution; Year.
      // List up to 6 authors; beyond 6 append "et al."
      const fmt = authors.map((a) => {
        const i = bareInitials(a.firsts)
        return i ? `${a.last} ${i}` : a.last
      })
      const authorStr = fmt.length <= 6
        ? fmt.join(', ')
        : fmt.slice(0, 6).join(', ') + ', et al.'
      return `${authorStr}. ${title} [${label.vancouver}]. ${institution}; ${year}.`
    }
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function mimeLabel(mime: string): string {
  if (mime === 'application/pdf') return 'PDF'
  if (mime === 'text/plain') return 'TXT'
  if (mime.includes('wordprocessingml')) return 'DOCX'
  return mime
}

function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Unsupported type. Accepted: PDF, TXT, DOCX.'
  if (file.size > MAX_SIZE_BYTES) return 'File too large. Maximum size is 25 MB.'
  return null
}

function StatusBadge({ status }: { status: DocumentStatus }) {
  if (status === 'ready')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
        <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
        Ready
      </span>
    )
  if (status === 'failed')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Failed
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-600">
      <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>
      Processing
    </span>
  )
}

function ChaptersTab({ doc }: { doc: Document }) {
  const [chapterIndex, setChapterIndex] = useState(0)
  const isReady = doc.status === 'ready'
  const { data: sections, isFetching } = useDocumentSections(doc.id, isReady)

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <svg
          className="mb-3 h-6 w-6 animate-spin text-indigo-400"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
        <p className="text-sm text-gray-400">Processing document…</p>
        <p className="mt-1 text-xs text-gray-300">Chapters appear once processing completes.</p>
      </div>
    )
  }

  if (isFetching) {
    return <div className="py-12 text-center text-sm text-gray-400">Loading chapters…</div>
  }

  if (!sections || sections.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-gray-400">
        No chapters found for this document.
      </div>
    )
  }

  const total = sections.length
  const current = sections[chapterIndex]

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <button
          onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
          disabled={chapterIndex === 0}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:border-indigo-300 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Previous chapter"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <span className="text-xs font-medium text-gray-400">
          Chapter {chapterIndex + 1} of {total}
        </span>
        <button
          onClick={() => setChapterIndex((i) => Math.min(total - 1, i + 1))}
          disabled={chapterIndex === total - 1}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:border-indigo-300 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Next chapter"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {current.title && (
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-indigo-600">
          {current.title}
        </p>
      )}
      {current.summary ? (
        <p className="text-sm leading-relaxed text-gray-700">{current.summary}</p>
      ) : (
        <p className="text-sm italic text-gray-400">Summary not available for this chapter.</p>
      )}
    </div>
  )
}

function CitationTab({ doc }: { doc: Document }) {
  const isReady = doc.status === 'ready'
  const { data: saved, isLoading } = useDocumentCitation(doc.id, isReady)
  const updateCitation = useUpdateCitation(doc.id)

  const [style, setStyle] = useState<CitationStyle>('APA')
  const [copied, setCopied] = useState(false)
  const [meta, setMeta] = useState<CitationMeta>({
    author: '',
    title: doc.original_filename.replace(/\.[^/.]+$/, ''),
    year: String(new Date().getFullYear()),
    institution: '',
    thesisType: 'PhD',
    url: '',
  })

  // Populate form once server data arrives
  useEffect(() => {
    if (!saved) return
    setMeta({
      author: saved.authors ?? '',
      title: saved.title ?? doc.original_filename.replace(/\.[^/.]+$/, ''),
      year: saved.year ?? String(new Date().getFullYear()),
      institution: saved.institution ?? '',
      thesisType: (saved.thesis_type as ThesisType | null) ?? 'PhD',
      url: saved.url ?? '',
    })
  }, [saved, doc.original_filename])

  function update<K extends keyof CitationMeta>(field: K) {
    return (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setMeta((prev) => ({ ...prev, [field]: e.target.value as CitationMeta[K] }))
    }
  }

  function handleBlur() {
    updateCitation.mutate({
      authors: meta.author || null,
      title: meta.title || null,
      year: meta.year || null,
      institution: meta.institution || null,
      thesis_type: meta.thesisType || null,
      url: meta.url || null,
    })
  }

  const citation = formatCitation(meta, style)

  async function handleCopy() {
    if (!citation) return
    await navigator.clipboard.writeText(citation)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <svg className="mb-3 h-6 w-6 animate-spin text-indigo-400" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <p className="text-sm text-gray-400">Processing document…</p>
      </div>
    )
  }

  if (isLoading) {
    return <div className="py-12 text-center text-sm text-gray-400">Loading citation data…</div>
  }

  return (
    <div className="space-y-5">
      {saved?.source === 'extracted' && (
        <div className="flex items-center gap-2 rounded-md border border-indigo-100 bg-indigo-50 px-3 py-2">
          <svg className="h-3.5 w-3.5 shrink-0 text-indigo-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20A10 10 0 0012 2z" />
          </svg>
          <p className="text-xs text-indigo-700">
            Metadata auto-extracted from your document. Review and edit any field before copying.
          </p>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">Citation style</p>
        <div className="flex flex-wrap gap-2">
          {CITATION_STYLES.map((s) => (
            <button
              key={s}
              onClick={() => setStyle(s)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                style === s
                  ? 'bg-indigo-600 text-white'
                  : 'border border-gray-200 text-gray-600 hover:border-indigo-300 hover:text-indigo-600'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-500">Author(s)</label>
          <input
            value={meta.author}
            onChange={update('author')}
            onBlur={handleBlur}
            placeholder="e.g. Smith, Jane and Doe, John"
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-500">Title</label>
          <input
            value={meta.title}
            onChange={update('title')}
            onBlur={handleBlur}
            placeholder="Paper title"
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Year</label>
          <input
            value={meta.year}
            onChange={update('year')}
            onBlur={handleBlur}
            placeholder="2024"
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Thesis type</label>
          <select
            value={meta.thesisType}
            onChange={update('thesisType')}
            onBlur={handleBlur}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          >
            {THESIS_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-500">Institution</label>
          <input
            value={meta.institution}
            onChange={update('institution')}
            onBlur={handleBlur}
            placeholder="e.g. University of Oxford"
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-500">URL (optional)</label>
          <input
            value={meta.url}
            onChange={update('url')}
            onBlur={handleBlur}
            placeholder="https://…"
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
      </div>

      <div>
        {citation ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{style} citation</p>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50"
              >
                {copied ? (
                  <>
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Copied
                  </>
                ) : (
                  <>
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Copy
                  </>
                )}
              </button>
            </div>
            <div className="rounded-lg border border-gray-100 bg-gray-50 px-4 py-3 font-mono text-sm leading-relaxed text-gray-700">
              {citation}
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-gray-100 bg-gray-50 px-4 py-3 text-center text-sm text-gray-400">
            Fill in author, title, year, and institution to generate a citation.
          </div>
        )}
      </div>
    </div>
  )
}

function OpenButton({ doc }: { doc: Document }) {
  const { refetch, isFetching } = useDocumentDetail(doc.id)

  async function handleOpen() {
    const result = await refetch()
    if (result.data?.download_url) {
      window.open(result.data.download_url, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <button
      onClick={handleOpen}
      disabled={isFetching}
      className="flex items-center gap-1 text-xs text-indigo-500 transition hover:text-indigo-700 disabled:opacity-50"
    >
      {isFetching ? (
        <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      ) : (
        <svg
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
          />
        </svg>
      )}
      Open
    </button>
  )
}

function DocumentDetail({ doc, onDelete }: { doc: Document; onDelete: () => void }) {
  const [activeTab, setActiveTab] = useState<'chapters' | 'cite'>('chapters')
  const deleteDoc = useDeleteDocument()
  const [confirmDelete, setConfirmDelete] = useState(false)

  function handleDelete() {
    deleteDoc.mutate(doc.id, { onSuccess: onDelete })
  }

  return (
    <div className="flex flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900" title={doc.original_filename}>
            {doc.original_filename}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge status={doc.status} />
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-500">
              {mimeLabel(doc.mime_type)}
            </span>
            <span className="text-xs text-gray-400">{formatBytes(doc.size_bytes)}</span>
            <span className="text-xs text-gray-400">{formatDate(doc.created_at)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {doc.status === 'ready' && <OpenButton doc={doc} />}
          {confirmDelete ? (
            <>
              <Button
                variant="danger"
                loading={deleteDoc.isPending}
                onClick={handleDelete}
                className="px-2.5 py-1 text-xs"
              >
                Confirm
              </Button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="text-xs text-gray-400 hover:text-gray-600"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="text-xs text-red-400 hover:text-red-600"
            >
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="mb-5 flex border-b border-gray-200">
        {(['chapters', 'cite'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium capitalize transition ${
              activeTab === tab
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab === 'chapters' ? 'Chapters' : 'Cite'}
          </button>
        ))}
      </div>

      {activeTab === 'chapters' ? <ChaptersTab doc={doc} /> : <CitationTab doc={doc} />}
    </div>
  )
}

export default function Uploads() {
  const { data: user } = useCurrentUser()
  const { data: documents = [], isLoading, isError } = useDocuments()
  const uploadDoc = useUploadDocument()

  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [clientError, setClientError] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const uploadLimit = user?.is_premium ? 50 : 5
  const activeCount = documents.filter(
    (d) => d.status === 'ready' || d.status === 'processing',
  ).length
  const readyCount = documents.filter((d) => d.status === 'ready').length
  const atQuota = readyCount >= uploadLimit

  const selectedDoc = documents.find((d) => d.id === selectedId) ?? null

  useEffect(() => {
    if (selectedId === null && documents.length > 0) {
      setSelectedId(documents[0].id)
    }
  }, [documents, selectedId])

  useEffect(() => {
    if (selectedId !== null && !documents.find((d) => d.id === selectedId)) {
      setSelectedId(documents[0]?.id ?? null)
    }
  }, [documents, selectedId])

  function handleFiles(files: FileList | null) {
    setClientError('')
    if (!files || files.length === 0) return
    const file = files[0]
    const err = validateFile(file)
    if (err) {
      setClientError(err)
      return
    }
    uploadDoc.mutate(file)
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    handleFiles(e.target.files)
    e.target.value = ''
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(false)
    handleFiles(e.dataTransfer.files)
  }

  function apiErrorMessage(): string {
    const err = uploadDoc.error as any
    if (!err) return ''
    const detail = err?.response?.data?.detail
    if (typeof detail === 'string') return detail
    return 'Upload failed. Please try again.'
  }

  const uploadMessage = uploadDoc.data?.message ?? ''
  const uploadAlertType = uploadMessage.toLowerCase().includes('already') ? 'info' : 'success'

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">My Papers</h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload thesis papers, browse per-chapter summaries, and generate citations.
        </p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        {/* Left panel */}
        <div className="w-full shrink-0 space-y-4 lg:w-80 xl:w-96">
          {/* Upload zone */}
          <div
            onDrop={onDrop}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => !atQuota && inputRef.current?.click()}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 transition ${
              atQuota
                ? 'cursor-not-allowed border-gray-200 bg-gray-50'
                : dragOver
                  ? 'cursor-copy border-indigo-400 bg-indigo-50'
                  : 'cursor-pointer border-gray-300 bg-white hover:border-indigo-400 hover:bg-indigo-50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS.join(',')}
              className="hidden"
              onChange={onInputChange}
              disabled={atQuota}
            />
            {uploadDoc.isPending ? (
              <svg
                className="h-6 w-6 animate-spin text-indigo-500"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
            ) : (
              <svg
                className="h-6 w-6 text-gray-400"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                />
              </svg>
            )}
            <p className="mt-2 text-xs font-medium text-gray-700">
              {uploadDoc.isPending
                ? 'Uploading…'
                : atQuota
                  ? `Quota reached (${uploadLimit})`
                  : 'Drop file or click to browse'}
            </p>
            <p className="mt-0.5 text-xs text-gray-400">PDF, DOCX, TXT — 25 MB max</p>
          </div>

          {/* Quota bar */}
          <div>
            <div className="mb-1 flex justify-between text-xs text-gray-400">
              <span>
                {activeCount} of {uploadLimit} used
              </span>
              {!user?.is_premium && <span className="text-indigo-500">Free plan</span>}
            </div>
            <div className="h-1 w-full rounded-full bg-gray-100">
              <div
                className={`h-1 rounded-full transition-all ${atQuota ? 'bg-red-400' : 'bg-indigo-500'}`}
                style={{ width: `${Math.min((activeCount / uploadLimit) * 100, 100)}%` }}
              />
            </div>
          </div>

          {/* Alerts */}
          {(clientError || apiErrorMessage()) && (
            <Alert message={clientError || apiErrorMessage()} type="error" />
          )}
          {uploadDoc.isSuccess && uploadMessage && (
            <Alert message={uploadMessage} type={uploadAlertType} />
          )}
          {isError && (
            <Alert message="Failed to load documents. Please refresh." type="error" />
          )}

          {/* Document list */}
          {isLoading ? (
            <div className="py-8 text-center text-sm text-gray-400">Loading…</div>
          ) : documents.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-400">
              No papers yet. Upload one above.
            </div>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => setSelectedId(doc.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedId === doc.id
                      ? 'border-indigo-200 bg-indigo-50 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-indigo-200 hover:bg-gray-50'
                  }`}
                >
                  <p
                    className="truncate text-sm font-medium text-gray-900"
                    title={doc.original_filename}
                  >
                    {doc.original_filename}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <StatusBadge status={doc.status} />
                    <span className="text-xs text-gray-400">{formatDate(doc.created_at)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right panel */}
        <div className="min-w-0 flex-1">
          {selectedDoc ? (
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <DocumentDetail
                key={selectedDoc.id}
                doc={selectedDoc}
                onDelete={() => setSelectedId(null)}
              />
            </div>
          ) : (
            <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 text-center">
              <svg
                className="mb-3 h-8 w-8 text-gray-200"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"
                />
              </svg>
              <p className="text-sm text-gray-400">Select a paper to view chapters and citations.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
