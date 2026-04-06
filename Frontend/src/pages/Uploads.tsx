import { useRef, useState, DragEvent, ChangeEvent } from 'react'
import { useDocuments, useUploadDocument, useDeleteDocument, useDocumentDetail, useDocumentSummary } from '@/hooks/useUploads'
import { useCurrentUser } from '@/hooks/useAuth'
import Alert from '@/components/ui/Alert'
import Button from '@/components/ui/Button'
import type { Document, DocumentStatus } from '@/types/document'

const ACCEPTED_TYPES = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
const ACCEPTED_EXTENSIONS = ['.pdf', '.txt', '.docx']
const MAX_SIZE_BYTES = 25 * 1024 * 1024

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

function mimeLabel(mime: string): string {
  if (mime === 'application/pdf') return 'PDF'
  if (mime === 'text/plain') return 'TXT'
  if (mime.includes('wordprocessingml')) return 'DOCX'
  return mime
}

function StatusBadge({ status, failureReason }: { status: DocumentStatus; failureReason: string | null }) {
  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
        <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
        Ready
      </span>
    )
  }
  if (status === 'processing' || status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-600">
        <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        Processing
      </span>
    )
  }
  if (status === 'failed') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600 cursor-default"
        title={failureReason ?? 'Processing failed'}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Failed
      </span>
    )
  }
  return null
}

// Validates the file client-side before sending to avoid a round-trip
function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return `Unsupported file type. Accepted: PDF, TXT, DOCX.`
  }
  if (file.size > MAX_SIZE_BYTES) {
    return `File too large. Maximum size is 25 MB.`
  }
  return null
}

function DownloadButton({ doc }: { doc: Document }) {
  const { refetch, isFetching } = useDocumentDetail(doc.id)

  async function handleOpen() {
    const result = await refetch()
    if (result.data?.download_url) {
      window.open(result.data.download_url, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <Button variant="secondary" loading={isFetching} onClick={handleOpen} className="text-xs px-3 py-1.5">
      Open
    </Button>
  )
}

function DocumentRow({ doc }: { doc: Document }) {
  const deleteDoc = useDeleteDocument()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showSummary, setShowSummary] = useState(false)
  const isReady = doc.status === 'ready'

  const { data: summaryData, isFetching: summaryLoading } = useDocumentSummary(
    doc.id,
    isReady && showSummary,
  )

  return (
    <>
      <tr className="border-t border-gray-100 hover:bg-gray-50">
        <td className="py-3 px-4 text-sm text-gray-900 max-w-xs truncate" title={doc.original_filename}>
          {doc.original_filename}
        </td>
        <td className="py-3 px-4 text-sm text-gray-500">
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium">
            {mimeLabel(doc.mime_type)}
          </span>
        </td>
        <td className="py-3 px-4 text-sm text-gray-500">{formatBytes(doc.size_bytes)}</td>
        <td className="py-3 px-4 text-sm text-gray-500">{formatDate(doc.created_at)}</td>
        <td className="py-3 px-4">
          <StatusBadge status={doc.status} failureReason={doc.failure_reason} />
        </td>
        <td className="py-3 px-4">
          <div className="flex items-center gap-2">
            {isReady && (
              <button
                onClick={() => setShowSummary((v) => !v)}
                className="text-xs text-indigo-500 hover:text-indigo-700"
              >
                {showSummary ? 'Hide summary' : 'Summary'}
              </button>
            )}
            {isReady && <DownloadButton doc={doc} />}
            {confirmDelete ? (
              <>
                <Button
                  variant="danger"
                  loading={deleteDoc.isPending}
                  onClick={() => deleteDoc.mutate(doc.id)}
                  className="text-xs px-3 py-1.5"
                >
                  Confirm
                </Button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-gray-500 hover:text-gray-700"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                onClick={() => setConfirmDelete(true)}
                className="text-xs text-red-500 hover:text-red-700"
              >
                Delete
              </button>
            )}
          </div>
        </td>
      </tr>
      {showSummary && isReady && (
        <tr className="border-t border-gray-100 bg-indigo-50">
          <td colSpan={6} className="px-4 py-3">
            {summaryLoading ? (
              <p className="text-xs text-gray-400">Loading summary...</p>
            ) : summaryData ? (
              <p className="text-sm text-gray-700 leading-relaxed">{summaryData.summary}</p>
            ) : (
              <p className="text-xs text-gray-400">Summary not available.</p>
            )}
          </td>
        </tr>
      )}
    </>
  )
}

export default function Uploads() {
  const { data: user } = useCurrentUser()
  const { data: documents = [], isLoading, isError } = useDocuments()
  const uploadDoc = useUploadDocument()

  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [clientError, setClientError] = useState('')

  const uploadLimit = user?.is_premium ? 50 : 5
  // Quota is enforced server-side on 'ready' docs only.
  // Count ready+processing here so the bar reflects in-flight uploads too.
  const activeCount = documents.filter((d) => d.status === 'ready' || d.status === 'processing').length
  const readyCount = documents.filter((d) => d.status === 'ready').length
  const atQuota = readyCount >= uploadLimit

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

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragOver(true)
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
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Documents</h1>
          <p className="mt-1 text-sm text-gray-500">
            {activeCount} / {uploadLimit} documents used
          </p>
        </div>
      </div>

      {/* Quota bar */}
      <div className="mb-6">
        <div className="h-1.5 w-full rounded-full bg-gray-100">
          <div
            className={`h-1.5 rounded-full transition-all ${atQuota ? 'bg-red-500' : 'bg-indigo-500'}`}
            style={{ width: `${Math.min((activeCount / uploadLimit) * 100, 100)}%` }}
          />
        </div>
      </div>

      {/* Upload zone */}
      <div
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={() => setDragOver(false)}
        onClick={() => !atQuota && inputRef.current?.click()}
        className={`mb-6 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 transition
          ${atQuota
            ? 'border-gray-200 bg-gray-50 cursor-not-allowed'
            : dragOver
              ? 'border-indigo-400 bg-indigo-50 cursor-copy'
              : 'border-gray-300 bg-white hover:border-indigo-400 hover:bg-indigo-50 cursor-pointer'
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
        <div className="mb-3 text-4xl text-gray-300">
          {uploadDoc.isPending ? (
            <svg className="animate-spin h-10 w-10 text-indigo-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <svg className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
            </svg>
          )}
        </div>
        {atQuota ? (
          <p className="text-sm text-gray-400">
            Upload quota reached ({uploadLimit} documents).{' '}
            {!user?.is_premium && <span className="text-indigo-500">Upgrade for more.</span>}
          </p>
        ) : (
          <>
            <p className="text-sm font-medium text-gray-700">
              {uploadDoc.isPending ? 'Uploading...' : 'Drop a file here or click to browse'}
            </p>
            <p className="mt-1 text-xs text-gray-400">PDF, TXT, DOCX — max 25 MB</p>
          </>
        )}
      </div>

      {/* Feedback */}
      {(clientError || apiErrorMessage()) && (
        <div className="mb-4">
          <Alert message={clientError || apiErrorMessage()} type="error" />
        </div>
      )}
      {uploadDoc.isSuccess && uploadMessage && (
        <div className="mb-4">
          <Alert message={uploadMessage} type={uploadAlertType} />
        </div>
      )}

      {/* Document list */}
      {isError && (
        <Alert message="Failed to load documents. Please refresh." type="error" />
      )}
      {isLoading ? (
        <div className="py-12 text-center text-sm text-gray-400">Loading...</div>
      ) : documents.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-400">
          No documents yet. Upload one above.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full">
            <thead className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wide text-gray-500">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Size</th>
                <th className="py-3 px-4">Uploaded</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <DocumentRow key={doc.id} doc={doc} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
