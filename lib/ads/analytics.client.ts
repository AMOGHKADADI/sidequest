'use client'

import { normalizeAdEvent } from './events'
import type { AdEventPayload } from './types'

export type ViewportBucket = 'mobile' | 'tablet' | 'desktop'

export function getViewportBucket(): ViewportBucket {
  if (typeof window === 'undefined') return 'desktop'
  const width = window.innerWidth
  if (width < 640) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

/**
 * Sends a single, whitelisted ad event to SideQuest's own first-party endpoint.
 * Callers must have already checked ad consent; this function never reads app
 * state and never attaches identifiers, notes, goals or financial data.
 */
export function trackAdEvent(event: AdEventPayload): void {
  const clean = normalizeAdEvent(event)
  if (!clean) return
  if (typeof window === 'undefined') return

  const body = JSON.stringify({ events: [clean] })
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && document.visibilityState === 'hidden') {
      navigator.sendBeacon('/api/ads/events', new Blob([body], { type: 'application/json' }))
      return
    }
    void fetch('/api/ads/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
      cache: 'no-store',
    }).catch(() => {
      // Analytics failures are invisible to the user and never retried in a loop.
    })
  } catch {
    // Ignore transport errors: ads must work even when analytics does not.
  }
}
