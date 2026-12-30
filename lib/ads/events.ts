import {
  AD_EVENT_TYPES,
  RENDER_PLACEMENTS,
  type AdEventPayload,
  type AdEventType,
  type AdPlacementId,
} from './types'

/**
 * Ad analytics is a strict allow-list. Only these keys are read from inbound
 * payloads; anything else (including accidental user content) is dropped.
 * There is deliberately no free-text field beyond a short enumerated reason.
 */
export const AD_EVENT_ALLOWED_KEYS = [
  'type',
  'placement',
  'campaignId',
  'sponsor',
  'provider',
  'reason',
  'viewport',
] as const

export const MAX_EVENTS_PER_REQUEST = 20

const REASON = /^[a-z0-9_]{1,40}$/
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i
const LABEL = /^[\w .,&'+-]{1,60}$/
const VIEWPORTS = ['mobile', 'tablet', 'desktop'] as const
const ALLOWED_PLACEMENTS: readonly AdPlacementId[] = [...RENDER_PLACEMENTS, 'rewarded_cosmetic']

function cleanString(value: unknown, pattern: RegExp, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > max || !pattern.test(trimmed)) return undefined
  return trimmed
}

/** Returns a clean event with whitelisted fields, or null if invalid. */
export function normalizeAdEvent(raw: unknown): AdEventPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const input = raw as Record<string, unknown>

  const type = input.type
  if (typeof type !== 'string' || !AD_EVENT_TYPES.includes(type as AdEventType)) return null

  const placement = input.placement
  if (typeof placement !== 'string' || !ALLOWED_PLACEMENTS.includes(placement as AdPlacementId)) {
    return null
  }

  const event: AdEventPayload = {
    type: type as AdEventType,
    placement: placement as AdPlacementId,
  }

  // Optional fields are all-or-nothing: if one is supplied but malformed the
  // whole event is rejected rather than silently trimmed.
  const campaignId = cleanString(input.campaignId, ID, 64)
  if (input.campaignId !== undefined && input.campaignId !== null && !campaignId) return null
  if (campaignId) event.campaignId = campaignId

  const sponsor = cleanString(input.sponsor, LABEL, 60)
  if (input.sponsor !== undefined && input.sponsor !== null && !sponsor) return null
  if (sponsor) event.sponsor = sponsor

  const provider = cleanString(input.provider, ID, 40)
  if (input.provider !== undefined && input.provider !== null && !provider) return null
  if (provider) event.provider = provider

  const reason = cleanString(input.reason, REASON, 40)
  if (input.reason !== undefined && input.reason !== null && !reason) return null
  if (reason) event.reason = reason

  if (input.viewport !== undefined && input.viewport !== null) {
    if (typeof input.viewport !== 'string' || !VIEWPORTS.includes(input.viewport as (typeof VIEWPORTS)[number])) {
      return null
    }
    event.viewport = input.viewport as AdEventPayload['viewport']
  }

  return event
}

export function normalizeAdEventBatch(raw: unknown): AdEventPayload[] {
  if (!raw || typeof raw !== 'object') return []
  const list = (raw as { events?: unknown }).events
  if (!Array.isArray(list)) return []
  return list
    .slice(0, MAX_EVENTS_PER_REQUEST)
    .map(normalizeAdEvent)
    .filter((event): event is AdEventPayload => event !== null)
}
