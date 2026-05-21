interface AlertProps {
  message: string
  type?: 'error' | 'success' | 'info'
}

const styles = {
  error: 'bg-red-950/60 border-red-800/70 text-red-300',
  success: 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300',
  info: 'bg-violet-950/60 border-violet-800/70 text-violet-300',
}

export default function Alert({ message, type = 'error' }: AlertProps) {
  if (!message) return null

  return (
    <div
      role="alert"
      aria-live={type === 'error' ? 'assertive' : 'polite'}
      className={`rounded-lg border px-4 py-3 text-sm ${styles[type]}`}
    >
      {message}
    </div>
  )
}
