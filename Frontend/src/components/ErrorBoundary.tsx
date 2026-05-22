import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Sentry } from '@/lib/monitoring'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-white dark:bg-slate-950 px-4 text-center">
          <p className="text-lg font-medium text-slate-700 dark:text-slate-200">Something went wrong.</p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Please refresh the page to continue.</p>
          <button
            className="mt-6 rounded-md bg-slate-200 dark:bg-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600"
            onClick={() => this.setState({ hasError: false })}
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
