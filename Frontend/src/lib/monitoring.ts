import * as Sentry from '@sentry/react'
import posthog from 'posthog-js'

export function initMonitoring() {
  const sentryDsn = import.meta.env.VITE_SENTRY_DSN
  if (sentryDsn) {
    Sentry.init({
      dsn: sentryDsn,
      integrations: [Sentry.browserTracingIntegration()],
      tracesSampleRate: import.meta.env.PROD ? 0.1 : 0,
      environment: import.meta.env.PROD ? 'production' : 'development',
      enabled: import.meta.env.PROD,
    })
  }

  const posthogKey = import.meta.env.VITE_POSTHOG_KEY
  if (posthogKey) {
    // Defer analytics init off the critical path so it doesn't compete with
    // first paint / time-to-interactive. Sentry stays eager above to preserve
    // load-phase error capture. requestIdleCallback is absent in older Safari.
    const initPosthog = () =>
      posthog.init(posthogKey, {
        api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com',
        capture_pageview: false,
        capture_pageleave: true,
        persistence: 'localStorage',
        loaded: (ph) => {
          if (import.meta.env.DEV) ph.debug()
        },
      })

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(initPosthog, { timeout: 2000 })
    } else {
      setTimeout(initPosthog, 1)
    }
  }
}

export function identifyUser(id: number, username: string) {
  Sentry.setUser({ id: String(id), username })
  posthog.identify(String(id), { username })
}

export function resetUser() {
  Sentry.setUser(null)
  posthog.reset()
}

export function capturePageview() {
  posthog.capture('$pageview', { $current_url: window.location.href })
}

export { Sentry }
