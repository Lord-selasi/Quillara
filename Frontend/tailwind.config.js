/** @type {import('tailwindcss').Config} */

// ── Quillara "Archival Intelligence" palette ───────────────────────────────
// Pine (primary), Antique Gold (accent), Stone (warm neutral).
// See docs/design/design-system.md for the full spec and usage rules.
const pine = {
  50:  '#EDF4EF', 100: '#D2E5D9', 200: '#A6C9B4', 300: '#74A98D', 400: '#4A8768',
  500: '#2E6A4D', 600: '#225740', 700: '#1B4332', 800: '#143026', 900: '#0D211A', 950: '#07130D',
}
const gold = {
  50:  '#FBF7EA', 100: '#F5EBC8', 200: '#EAD592', 300: '#DBBE5C', 400: '#CDAA3D',
  500: '#B98F2E', 600: '#9A7324', 700: '#6F521C', 800: '#4F3A15', 900: '#33260E',
}
const stone = {
  50:  '#FAF8F3', 100: '#F2EDE4', 200: '#E6DCCD', 300: '#D3C6B2', 400: '#B3A691',
  500: '#8A7E6B', 600: '#6A6051', 700: '#4C463A', 800: '#332F28', 900: '#221F1A', 950: '#15120E',
}

const semantic = {
  bg: 'rgb(var(--bg) / <alpha-value>)',
  surface: {
    DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
    elevated: 'rgb(var(--bg-elevated) / <alpha-value>)',
    hover: 'rgb(var(--surface-hover) / <alpha-value>)',
  },
  fg: {
    DEFAULT: 'rgb(var(--fg) / <alpha-value>)',
    muted: 'rgb(var(--fg-muted) / <alpha-value>)',
    subtle: 'rgb(var(--fg-subtle) / <alpha-value>)',
  },
  border: {
    DEFAULT: 'rgb(var(--border) / <alpha-value>)',
    strong: 'rgb(var(--border-strong) / <alpha-value>)',
  },
  primary: {
    DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
    fg: 'rgb(var(--primary-fg) / <alpha-value>)',
    hover: 'rgb(var(--primary-hover) / <alpha-value>)',
  },
  accent: {
    DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
    fg: 'rgb(var(--accent-fg) / <alpha-value>)',
  },
  success: 'rgb(var(--success) / <alpha-value>)',
  warning: 'rgb(var(--warning) / <alpha-value>)',
  danger: 'rgb(var(--danger) / <alpha-value>)',
  // Functional-accent spectrum for category coding (see design-system.md).
  cat: {
    pine:   'rgb(var(--cat-pine) / <alpha-value>)',
    gold:   'rgb(var(--cat-gold) / <alpha-value>)',
    clay:   'rgb(var(--cat-clay) / <alpha-value>)',
    sienna: 'rgb(var(--cat-sienna) / <alpha-value>)',
    olive:  'rgb(var(--cat-olive) / <alpha-value>)',
    plum:   'rgb(var(--cat-plum) / <alpha-value>)',
  },
}

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans:    ['Inter', 'system-ui', 'sans-serif'],
        display: ['Fraunces', 'Georgia', 'serif'],
        serif:   ['Fraunces', 'Georgia', 'serif'],
        mono:    ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // Semantic tokens — prefer these going forward (see design-system.md).
        ...semantic,
        // Raw brand scales for fine-grained control.
        pine,
        gold,
        stone,
        brand: pine,
        // Reskin remap: existing slate/violet/cyan classes inherit the new identity
        // so the whole app recolours without per-component edits. New code should
        // use the semantic tokens above instead of these.
        slate: stone,
        violet: pine,
        cyan: gold,
      },
      boxShadow: {
        // Warm-tinted shadows (never cold black/blue).
        'warm-sm': '0 1px 2px rgb(20 18 14 / 0.20)',
        'warm':    '0 4px 16px -2px rgb(20 18 14 / 0.18)',
        'warm-lg': '0 12px 40px -8px rgb(20 18 14 / 0.30)',
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'fade-up': {
          '0%':   { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%':      { transform: 'translateY(-12px)' },
        },
        'pulse-slow': {
          '0%, 100%': { opacity: '0.5' },
          '50%':      { opacity: '0.9' },
        },
      },
      animation: {
        'fade-up':    'fade-up 0.7s ease-out forwards',
        'fade-in':    'fade-in 0.5s ease-out forwards',
        float:        'float 6s ease-in-out infinite',
        'pulse-slow': 'pulse-slow 5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
