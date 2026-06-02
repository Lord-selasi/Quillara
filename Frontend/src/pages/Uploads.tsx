import { useRef, useState, useEffect, DragEvent, ChangeEvent } from 'react'
import { toast } from 'sonner'
import { Upload, Loader2, ChevronLeft, ChevronRight, Copy, Check, ExternalLink, Trash2, FileText, Link2, BookOpen, ArrowDownToLine, RotateCcw, Sparkles } from 'lucide-react'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  useDocuments,
  useUploadDocument,
  useDeleteDocument,
  useImportFromUrl,
  useDocumentDetail,
  useDocumentSections,
  useDocumentCitation,
  useUpdateCitation,
  useRelatedPapers,
} from '@/hooks/useUploads'
import { useCurrentUser } from '@/hooks/useAuth'
import { useBillingStatus, useUpgrade } from '@/hooks/useBilling'
import Alert from '@/components/ui/Alert'
import Button from '@/components/ui/Button'
import type { Document, DocumentStatus, RelatedPaper } from '@/types/document'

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
      const words = t.split(/\s+/)
      return { last: words[words.length - 1], firsts: words.slice(0, -1).join(' ') }
    })
    .filter((a): a is ParsedAuthor => a !== null && a.last.length > 0)
}

function dotInitials(firsts: string): string {
  return firsts.split(/\s+/).filter(Boolean).map((n) => `${n[0]}.`).join(' ')
}

function bareInitials(firsts: string): string {
  return firsts.split(/\s+/).filter(Boolean).map((n) => n[0]).join('')
}

function formatCitation(meta: CitationMeta, style: CitationStyle): string {
  const { author, title, year, institution, thesisType, url } = meta
  if (!author.trim() || !title.trim() || !year.trim() || !institution.trim()) return ''

  const authors = parseAuthors(author)
  if (!authors.length) return ''

  const label = THESIS_LABELS[thesisType]
  const urlPart = url.trim() ? ` ${url.trim()}` : ''

  switch (style) {
    case 'APA': {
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
        authorStr = fmt.slice(0, 19).join(', ') + ', . . . ' + fmt[fmt.length - 1]
      }
      return `${authorStr} (${year}). ${title} [${label.apa}, ${institution}].${urlPart}`
    }

    case 'MLA': {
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
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-900/40 border border-emerald-700/40 px-2 py-0.5 text-xs font-medium text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Ready
      </span>
    )
  if (status === 'failed')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-900/40 border border-red-700/40 px-2 py-0.5 text-xs font-medium text-red-400">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Failed
      </span>
    )
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-900/40 border border-violet-700/40 px-2 py-0.5 text-xs font-medium text-violet-400">
      <Loader2 size={10} className="animate-spin" />
      Processing
    </span>
  )
}

const inputCls = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500/30'

function ChaptersTab({ doc }: { doc: Document }) {
  const [chapterIndex, setChapterIndex] = useState(0)
  const isReady = doc.status === 'ready'
  const { data: sections, isFetching } = useDocumentSections(doc.id, isReady)

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Loader2 size={22} className="mb-3 animate-spin text-violet-400" />
        <p className="text-sm text-slate-500 dark:text-slate-400">Processing document…</p>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">Chapters appear once processing completes.</p>
      </div>
    )
  }

  if (isFetching) {
    return <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">Loading chapters…</div>
  }

  if (!sections || sections.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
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
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 transition hover:border-violet-600 hover:text-violet-400 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Previous chapter"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="text-xs font-medium text-slate-500">
          Section {chapterIndex + 1} of {total}
        </span>
        <button
          onClick={() => setChapterIndex((i) => Math.min(total - 1, i + 1))}
          disabled={chapterIndex === total - 1}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 transition hover:border-violet-600 hover:text-violet-400 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Next chapter"
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {current.title && (
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-violet-400">
          {current.title}
        </p>
      )}
      {current.summary ? (
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{current.summary}</p>
      ) : (
        <p className="text-sm italic text-slate-500">Summary not available for this section.</p>
      )}

      <p className="mt-5 text-[11px] text-slate-500 dark:text-slate-600">
        AI-generated summary — may contain inaccuracies. Verify against the original paper before use.
      </p>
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
    toast.success('Citation copied to clipboard')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Loader2 size={22} className="mb-3 animate-spin text-violet-400" />
        <p className="text-sm text-slate-500 dark:text-slate-400">Processing document…</p>
      </div>
    )
  }

  if (isLoading) {
    return <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">Loading citation data…</div>
  }

  return (
    <div className="space-y-5">
      {saved?.source === 'extracted' && (
        <div className="flex items-start gap-2 rounded-lg border border-violet-800/40 bg-violet-900/20 px-3 py-2">
          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-400">
            <svg fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20A10 10 0 0012 2z" />
            </svg>
          </div>
          <p className="text-xs text-violet-300">
            Metadata auto-extracted from your document. Review and edit any field before copying.
          </p>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-slate-500">Citation style</p>
        <div className="flex flex-wrap gap-2">
          {CITATION_STYLES.map((s) => (
            <button
              key={s}
              onClick={() => setStyle(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                style === s
                  ? 'bg-violet-600 text-white shadow-lg shadow-violet-900/30'
                  : 'border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:border-violet-600 hover:text-violet-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-500">Author(s)</label>
          <input
            value={meta.author}
            onChange={update('author')}
            onBlur={handleBlur}
            placeholder="e.g. Smith, Jane and Doe, John"
            className={inputCls}
          />
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-500">Title</label>
          <input
            value={meta.title}
            onChange={update('title')}
            onBlur={handleBlur}
            placeholder="Paper title"
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Year</label>
          <input
            value={meta.year}
            onChange={update('year')}
            onBlur={handleBlur}
            placeholder="2024"
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-500">Thesis type</label>
          <select
            value={meta.thesisType}
            onChange={update('thesisType')}
            onBlur={handleBlur}
            className={inputCls}
          >
            {THESIS_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-500">Institution</label>
          <input
            value={meta.institution}
            onChange={update('institution')}
            onBlur={handleBlur}
            placeholder="e.g. University of Oxford"
            className={inputCls}
          />
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-500">URL (optional)</label>
          <input
            value={meta.url}
            onChange={update('url')}
            onBlur={handleBlur}
            placeholder="https://…"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        {citation ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-widest text-slate-500">{style} citation</p>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-violet-400 transition hover:bg-violet-900/30"
              >
                {copied ? (
                  <><Check size={13} />Copied</>
                ) : (
                  <><Copy size={13} />Copy</>
                )}
              </button>
            </div>
            <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/60 px-4 py-3 font-mono text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {citation}
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 py-3 text-center text-sm text-slate-500">
            Fill in author, title, year, and institution to generate a citation.
          </div>
        )}
      </div>
    </div>
  )
}

const RELATION_LABELS: Record<RelatedPaper['relation'], string> = {
  reference: 'Referenced by',
  citation: 'Cites',
  recommendation: 'Similar',
}

const RELATION_COLORS: Record<RelatedPaper['relation'], string> = {
  reference: 'bg-sky-900/40 border-sky-700/40 text-sky-400',
  citation: 'bg-emerald-900/40 border-emerald-700/40 text-emerald-400',
  recommendation: 'bg-violet-900/40 border-violet-700/40 text-violet-400',
}

function PaperCard({ paper, onImport, importing }: {
  paper: RelatedPaper
  onImport: (url: string) => void
  importing: boolean
}) {
  const s2Url = `https://www.semanticscholar.org/paper/${paper.paper_id}`
  const authorStr = paper.authors.length
    ? paper.authors.slice(0, 3).join(', ') + (paper.authors.length > 3 ? ' et al.' : '')
    : 'Unknown authors'

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-4 transition hover:border-slate-300 dark:hover:border-slate-700">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${RELATION_COLORS[paper.relation]}`}>
          {RELATION_LABELS[paper.relation]}
        </span>
        {paper.open_access_url && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-700/40 bg-emerald-900/30 px-2 py-0.5 text-xs font-medium text-emerald-400">
            <BookOpen size={10} />
            Open access
          </span>
        )}
        {paper.year && (
          <span className="text-xs text-slate-500">{paper.year}</span>
        )}
        {paper.citation_count > 0 && (
          <span className="text-xs text-slate-500">{paper.citation_count.toLocaleString()} citations</span>
        )}
      </div>

      <p className="mb-1 text-sm font-semibold leading-snug text-slate-700 dark:text-slate-200">{paper.title}</p>
      <p className="mb-3 text-xs text-slate-500">{authorStr}</p>

      {paper.abstract && (
        <p className="mb-3 line-clamp-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{paper.abstract}</p>
      )}

      <div className="flex items-center gap-3">
        <a
          href={s2Url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 transition hover:text-violet-400"
        >
          <ExternalLink size={12} />
          Semantic Scholar
        </a>
        {paper.open_access_url && (
          <button
            onClick={() => onImport(paper.open_access_url!)}
            disabled={importing}
            className="flex items-center gap-1 text-xs text-violet-400 transition hover:text-violet-300 disabled:opacity-50"
          >
            {importing ? <Loader2 size={12} className="animate-spin" /> : <ArrowDownToLine size={12} />}
            Import
          </button>
        )}
      </div>
    </div>
  )
}

function DiscoverTab({ doc }: { doc: Document }) {
  const isReady = doc.status === 'ready'
  const [enabled, setEnabled] = useState(false)
  const { data: papers, isFetching, isError, error } = useRelatedPapers(doc.id, enabled)
  const importUrl = useImportFromUrl()
  const [importingId, setImportingId] = useState<string | null>(null)
  const [filter, setFilter] = useState<RelatedPaper['relation'] | 'all'>('all')
  const [sortBy, setSortBy] = useState<'citations' | 'year'>('citations')
  const [page, setPage] = useState(1)

  function changeFilter(f: RelatedPaper['relation'] | 'all') { setFilter(f); setPage(1) }
  function toggleSort() { setSortBy(s => s === 'citations' ? 'year' : 'citations'); setPage(1) }

  function handleImport(paper: RelatedPaper) {
    if (!paper.open_access_url) return
    setImportingId(paper.paper_id)
    importUrl.mutate(paper.open_access_url, {
      onSuccess: (data) => {
        toast.success(data.message.toLowerCase().includes('already') ? data.message : `Importing "${paper.title.slice(0, 40)}…"`)
        setImportingId(null)
      },
      onError: (err: any) => {
        const detail = err?.response?.data?.detail
        toast.error(typeof detail === 'string' ? detail : 'Failed to import paper.')
        setImportingId(null)
      },
    })
  }

  if (!isReady) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Loader2 size={22} className="mb-3 animate-spin text-violet-400" />
        <p className="text-sm text-slate-500 dark:text-slate-400">Processing document…</p>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">Discovery is available once processing completes.</p>
      </div>
    )
  }

  if (!enabled) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
          <BookOpen size={20} className="text-violet-400" />
        </div>
        <p className="mb-1 text-sm font-medium text-slate-600 dark:text-slate-300">Find related papers</p>
        <p className="mb-5 text-xs text-slate-500">
          Search Semantic Scholar for references, citing papers, and similar work.
        </p>
        <button
          onClick={() => setEnabled(true)}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-500"
        >
          Discover
        </button>
      </div>
    )
  }

  if (isFetching) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-4">
            <Skeleton className="mb-2 h-3 w-1/4" />
            <Skeleton className="mb-1.5 h-4 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        ))}
      </div>
    )
  }

  if (isError) {
    const detail = (error as any)?.response?.data?.detail
    return (
      <div className="rounded-xl border border-red-800/40 bg-red-900/20 px-4 py-5 text-center">
        <p className="text-sm font-medium text-red-400">Discovery failed</p>
        <p className="mt-1 text-xs text-slate-500">
          {typeof detail === 'string' ? detail : 'Could not reach Semantic Scholar. Try again later.'}
        </p>
        <button
          onClick={() => setEnabled(false)}
          className="mt-3 text-xs text-slate-500 dark:text-slate-400 underline hover:text-slate-700 dark:hover:text-slate-200"
        >
          Reset
        </button>
      </div>
    )
  }

  if (!papers || papers.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        No related papers found on Semantic Scholar.
      </div>
    )
  }

  const filtered = papers
    .filter(p => filter === 'all' || p.relation === filter)
    .sort((a, b) =>
      sortBy === 'citations'
        ? (b.citation_count ?? 0) - (a.citation_count ?? 0)
        : (b.year ?? 0) - (a.year ?? 0),
    )

  const counts = {
    all: papers.length,
    reference: papers.filter(p => p.relation === 'reference').length,
    citation: papers.filter(p => p.relation === 'citation').length,
    recommendation: papers.filter(p => p.relation === 'recommendation').length,
  }

  const filterTabs: { key: RelatedPaper['relation'] | 'all'; label: string }[] = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'reference', label: `References (${counts.reference})` },
    { key: 'citation', label: `Cited by (${counts.citation})` },
    { key: 'recommendation', label: `Similar (${counts.recommendation})` },
  ]

  return (
    <div className="space-y-3">
      {/* Filter tabs */}
      <div className="flex flex-wrap gap-1.5">
        {filterTabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => changeFilter(tab.key)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              filter === tab.key
                ? 'border-violet-600 bg-violet-950/60 text-violet-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <span className="text-xs text-slate-500">Sort:</span>
          <button
            onClick={toggleSort}
            className="rounded-full border border-slate-300 dark:border-slate-700 px-3 py-1 text-xs text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600 hover:text-slate-700 dark:hover:text-slate-200 transition"
          >
            {sortBy === 'citations' ? 'Citations' : 'Year'}
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">No papers match this filter.</p>
      ) : (
        <>
          {filtered.slice(0, page * 5).map(paper => (
            <PaperCard
              key={paper.paper_id}
              paper={paper}
              onImport={() => handleImport(paper)}
              importing={importingId === paper.paper_id}
            />
          ))}
          {page * 5 < filtered.length && (
            <button
              onClick={() => setPage(p => p + 1)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 py-2.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:border-violet-500 hover:text-violet-400 transition"
            >
              Load more ({filtered.length - page * 5} remaining)
            </button>
          )}
        </>
      )}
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
      className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 transition hover:text-violet-400 disabled:opacity-50"
    >
      {isFetching ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
      Open
    </button>
  )
}

function DocumentDetail({ doc, onDelete }: { doc: Document; onDelete: () => void }) {
  const [activeTab, setActiveTab] = useState<'chapters' | 'cite' | 'discover'>('chapters')
  const deleteDoc = useDeleteDocument()
  const [confirmDelete, setConfirmDelete] = useState(false)

  function handleDelete() {
    if (deleteDoc.isPending) return
    deleteDoc.mutate(doc.id, {
      onSuccess: () => { toast.success('Document deleted'); onDelete() },
      onError: () => { toast.error('Failed to delete document'); setConfirmDelete(false) },
    })
  }

  return (
    <div className="flex flex-col">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white" title={doc.original_filename}>
            {doc.original_filename}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge status={doc.status} />
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {mimeLabel(doc.mime_type)}
            </span>
            <span className="text-xs text-slate-500">{formatBytes(doc.size_bytes)}</span>
            <span className="text-xs text-slate-500">{formatDate(doc.created_at)}</span>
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
                disabled={deleteDoc.isPending}
                onClick={() => setConfirmDelete(false)}
                className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition disabled:opacity-40"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              disabled={deleteDoc.isPending}
              onClick={() => setConfirmDelete(true)}
              className="flex items-center gap-1 text-xs text-slate-500 transition hover:text-red-400 disabled:opacity-40"
            >
              <Trash2 size={13} />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="mb-5 flex border-b border-slate-200 dark:border-slate-800">
        {(['chapters', 'cite', 'discover'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium capitalize transition ${
              activeTab === tab
                ? 'border-violet-500 text-violet-400'
                : 'border-transparent text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            {tab === 'chapters' ? 'Chapters' : tab === 'cite' ? 'Cite' : 'Discover'}
          </button>
        ))}
      </div>

      {activeTab === 'chapters' && <ChaptersTab doc={doc} />}
      {activeTab === 'cite' && <CitationTab doc={doc} />}
      {activeTab === 'discover' && <DiscoverTab doc={doc} />}
    </div>
  )
}

function UrlImportPanel({
  isPro,
  billing,
  urlInput,
  setUrlInput,
  handleUrlImport,
  importUrl,
  atQuota,
  upgrade,
  inputCls,
}: {
  isPro: boolean
  billing: import('@/api/billing').BillingStatus | undefined
  urlInput: string
  setUrlInput: (v: string) => void
  handleUrlImport: () => void
  importUrl: { isPending: boolean }
  atQuota: boolean
  upgrade: { isPending: boolean; mutate: () => void }
  inputCls: string
}) {
  const urlTrialUsed = billing?.trial?.url_imports_used ?? 0
  const urlTrialLimit = billing?.trial?.url_imports_limit ?? 1
  const urlTrialLeft = urlTrialLimit - urlTrialUsed
  const urlTrialExhausted = urlTrialLeft <= 0

  if (isPro || !urlTrialExhausted) {
    return (
      <div className="space-y-2">
        {!isPro && urlTrialLeft > 0 && (
          <p className="rounded-lg border border-emerald-800/40 bg-emerald-950/20 px-3 py-2 text-center text-xs text-emerald-400">
            {urlTrialLeft} free import remaining — try it before you upgrade
          </p>
        )}
        <input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleUrlImport()}
          placeholder="arXiv, DOI, or direct PDF link…"
          disabled={importUrl.isPending || atQuota}
          className={inputCls}
        />
        <Button
          fullWidth
          onClick={handleUrlImport}
          loading={importUrl.isPending}
          disabled={!urlInput.trim() || atQuota}
        >
          Import paper
        </Button>
        <p className="text-center text-xs text-slate-400 dark:text-slate-600">
          arxiv.org · doi.org · direct .pdf links
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-violet-800/40 bg-violet-950/20 px-5 py-6 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-700/40 bg-violet-900/40">
        <Sparkles size={16} className="text-violet-400" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">Trial used</p>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          You've used your free import. Upgrade to Pro for unlimited URL imports.
        </p>
      </div>
      <Button
        loading={upgrade.isPending}
        onClick={() => upgrade.mutate()}
        className="mt-1 text-xs px-4 py-1.5"
      >
        Upgrade to Pro
      </Button>
    </div>
  )
}

export default function Uploads() {
  const { data: user } = useCurrentUser()
  const { data: documents = [], isLoading, isError } = useDocuments()
  const uploadDoc = useUploadDocument()
  const importUrl = useImportFromUrl()

  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [clientError, setClientError] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [urlMode, setUrlMode] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [lastFile, setLastFile] = useState<File | null>(null)

  const { data: billing } = useBillingStatus()
  const upgrade = useUpgrade()
  const isPro = billing?.plan === 'pro'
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
    if (err) { setClientError(err); return }
    setLastFile(file)
    uploadDoc.mutate(file, { onSuccess: () => setLastFile(null) })
  }

  function handleRetry() {
    if (!lastFile || uploadDoc.isPending) return
    uploadDoc.mutate(lastFile, { onSuccess: () => setLastFile(null) })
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
  const importMessage = importUrl.data?.message ?? ''

  useEffect(() => {
    if (uploadDoc.isSuccess && uploadMessage) {
      uploadMessage.toLowerCase().includes('already')
        ? toast.info(uploadMessage)
        : toast.success(uploadMessage)
    }
  }, [uploadDoc.isSuccess, uploadMessage])

  useEffect(() => {
    if (importUrl.isSuccess && importMessage) {
      importMessage.toLowerCase().includes('already')
        ? toast.info(importMessage)
        : toast.success(importMessage)
      setUrlInput('')
      setUrlMode(false)
    }
  }, [importUrl.isSuccess, importMessage])

  useEffect(() => {
    if (importUrl.isError) {
      const err = importUrl.error as any
      const detail = err?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'Failed to import paper. Check the URL and try again.')
    }
  }, [importUrl.isError, importUrl.error])

  function handleUrlImport() {
    if (!urlInput.trim() || importUrl.isPending) return
    importUrl.mutate(urlInput.trim())
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Papers</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Upload or import papers, read AI summaries, generate citations, and discover related work.
        </p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
        {/* Left panel */}
        <div className="w-full shrink-0 space-y-4 lg:w-80 xl:w-96">
          {/* Mode toggle */}
          <div className="flex rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/60 p-0.5">
            <button
              onClick={() => setUrlMode(false)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                !urlMode ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white shadow' : 'text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              <Upload size={12} />
              File
            </button>
            <button
              onClick={() => setUrlMode(true)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                urlMode ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white shadow' : 'text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              <Link2 size={12} />
              Import URL
            </button>
          </div>

          {urlMode ? (
            <UrlImportPanel isPro={isPro} billing={billing} urlInput={urlInput} setUrlInput={setUrlInput} handleUrlImport={handleUrlImport} importUrl={importUrl} atQuota={atQuota} upgrade={upgrade} inputCls={inputCls} />
          ) : (
            /* File drop zone */
            <div
              onDrop={onDrop}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onClick={() => !atQuota && inputRef.current?.click()}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-10 transition ${
                atQuota
                  ? 'cursor-not-allowed border-slate-300 dark:border-slate-800 bg-slate-100/50 dark:bg-slate-900/50'
                  : dragOver
                    ? 'cursor-copy border-violet-500 bg-violet-900/20'
                    : 'cursor-pointer border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/60 hover:border-violet-600 hover:bg-violet-900/10'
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
              <div className={`mb-3 flex h-11 w-11 items-center justify-center rounded-xl border ${
                atQuota ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800' : dragOver ? 'border-violet-500 bg-violet-900/40' : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800'
              }`}>
                {uploadDoc.isPending
                  ? <Loader2 size={20} className="animate-spin text-violet-400" />
                  : <Upload size={20} className={atQuota ? 'text-slate-400 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'} />
                }
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {uploadDoc.isPending ? 'Uploading…' : atQuota ? `Quota reached (${uploadLimit})` : 'Drop file or click to browse'}
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-600">PDF, DOCX, TXT — 25 MB max</p>
            </div>
          )}

          {/* Quota bar */}
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-400 dark:text-slate-600">
              <span>{activeCount} of {uploadLimit} used</span>
              {!user?.is_premium && <span className="text-violet-500">Free plan</span>}
            </div>
            <div className="h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-1 rounded-full transition-all ${atQuota ? 'bg-red-500' : 'bg-violet-600'}`}
                style={{ width: `${Math.min((activeCount / uploadLimit) * 100, 100)}%` }}
              />
            </div>
          </div>

          {/* Alerts */}
          {(clientError || apiErrorMessage()) && (
            <Alert message={clientError || apiErrorMessage()} type="error" />
          )}
          {uploadDoc.isError && lastFile && (
            <button
              onClick={handleRetry}
              disabled={uploadDoc.isPending}
              className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 transition hover:text-violet-400 disabled:opacity-50"
            >
              {uploadDoc.isPending ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
              Retry {lastFile.name}
            </button>
          )}

          {isError && (
            <Alert message="Failed to load documents. Please refresh." type="error" />
          )}

          {/* Document list */}
          {isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
                  <Skeleton className="h-4 w-3/4 mb-2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              ))}
            </div>
          ) : documents.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No papers yet. Upload one above.
            </div>
          ) : (
            <div className="space-y-1.5">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => setSelectedId(doc.id)}
                  className={`w-full rounded-xl border p-3.5 text-left transition ${
                    selectedId === doc.id
                      ? 'border-violet-600/50 bg-violet-900/20 ring-1 ring-violet-700/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <FileText size={14} className={`mt-0.5 shrink-0 ${selectedId === doc.id ? 'text-violet-400' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-700 dark:text-slate-200" title={doc.original_filename}>
                        {doc.original_filename}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <StatusBadge status={doc.status} />
                        <span className="text-xs text-slate-500">{formatDate(doc.created_at)}</span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right panel */}
        <div className="min-w-0 flex-1">
          {selectedDoc ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 shadow-xl">
              <DocumentDetail
                key={selectedDoc.id}
                doc={selectedDoc}
                onDelete={() => setSelectedId(null)}
              />
            </div>
          ) : (
            <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-center px-8">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-800/60">
                <FileText size={22} className="text-slate-400 dark:text-slate-600" />
              </div>
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">No paper selected</p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-600 max-w-xs">Select a paper from the list to view its AI summaries, generate citations, and discover related work.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
