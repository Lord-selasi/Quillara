import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Sentry } from '@/lib/monitoring'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  isChunkError: boolean
}

// A lazy-loaded route chunk can 404 after a deploy: `aws s3 sync --delete`
// removes the previous build's hashed chunks, but an open tab still holds an
// index.html referencing them. The fix is to reload once to fetch the fresh
// index + chunks — guarded so a genuinely-broken chunk can't loop forever.
const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i

function tryRecoverFromStaleChunk(): boolean {
  const KEY = 'chunk-reload-ts'
  const last = Number(sessionStorage.getItem(KEY) || 0)
  const now = Date.now()
  // Allow a fresh recovery attempt at most once per 10s to avoid reload loops.
  if (now - last > 10_000) {
    sessionStorage.setItem(KEY, String(now))
    window.location.reload()
    return true
  }
  return false
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, isChunkError: false }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, isChunkError: CHUNK_ERROR_RE.test(error?.message ?? '') }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (CHUNK_ERROR_RE.test(error.message)) {
      // Deploy-time stale chunk, not a real bug. Recover silently; only if the
      // reload guard blocks us (repeated failure) do we surface a real error.
      if (tryRecoverFromStaleChunk()) return
      this.setState({ isChunkError: false })
    }
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } })
  }

  render() {
    if (this.state.hasError) {
      // Reloading to pick up the new build — show a neutral loader, not an error.
      if (this.state.isChunkError) {
        return (
          <div className="flex min-h-screen items-center justify-center bg-white dark:bg-slate-950">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-violet-500 dark:border-slate-700 dark:border-t-violet-400" />
          </div>
        )
      }

      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-white dark:bg-slate-950 px-4 text-center">
          <p className="text-lg font-medium text-slate-700 dark:text-slate-200">Something went wrong.</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Please refresh the page to continue.</p>
          <button
            className="mt-6 rounded-md bg-slate-200 dark:bg-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600"
            onClick={() => this.setState({ hasError: false, isChunkError: false })}
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
