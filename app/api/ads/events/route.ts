import { NextResponse, type NextRequest } from 'next/server'

import { getPublicAdsConfig } from '@/lib/ads/config.server'
import { normalizeAdEventBatch } from '@/lib/ads/events'
import { recordAdEvents } from '@/lib/ads/events.server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_BODY_BYTES = 8_192

/**
 * First-party endpoint for whitelisted ad events. It accepts no user content
 * and does nothing while advertising is disabled (global switch, provider or
 * placements off).
 */
export async function POST(request: NextRequest) {
  if (!getPublicAdsConfig().enabled) {
    return new NextResponse(null, { status: 204 })
  }

  const declaredLength = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'payload_too_large' }, { status: 413 })
  }

  let text: string
  try {
    text = await request.text()
  } catch {
    return NextResponse.json({ error: 'unreadable_body' }, { status: 400 })
  }
  if (text.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'payload_too_large' }, { status: 413 })
  }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const events = normalizeAdEventBatch(body)
  if (events.length === 0) {
    return NextResponse.json({ error: 'no_valid_events' }, { status: 400 })
  }

  await recordAdEvents(events)
  return NextResponse.json({ accepted: events.length }, { status: 202 })
}
