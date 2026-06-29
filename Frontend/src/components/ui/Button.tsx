import { ButtonHTMLAttributes } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean
  variant?: 'primary' | 'secondary' | 'accent' | 'danger'
  fullWidth?: boolean
}

const variants = {
  primary:
    'bg-primary text-primary-fg shadow-warm-sm hover:bg-primary-hover focus:ring-accent',
  secondary:
    'border border-border bg-surface text-fg hover:bg-surface-hover hover:border-border-strong focus:ring-accent',
  // Reserve for the single highest-value CTA per screen.
  accent:
    'bg-accent text-accent-fg shadow-warm-sm hover:brightness-110 focus:ring-accent',
  danger: 'bg-danger text-white hover:brightness-110 focus:ring-danger',
}

export default function Button({
  children,
  loading = false,
  variant = 'primary',
  fullWidth = false,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && (
        <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  )
}
