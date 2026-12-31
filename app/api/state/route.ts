import { NextResponse, type NextRequest } from 'next/server'

import { hitRateLimit } from '@/lib/auth/rate-limit.server'
import { getViewer, refreshSessionCookie } from '@/lib/auth/session.server'
import { getAppState, saveAppState } from '@/lib/auth/users.server'
import { qualifyReferralForUser } from '@/lib/referral/referral.server'
import { validateSideQuestState } from '@/lib/sidequest/state-validation.server'

export const dynamic = 'force-dynamic'

const MAX_BODY_CHARS = 512_000

async function activeViewer() {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return null
  if (viewer.renew) await refreshSessionCookie()
  return viewer
}

function unavailable() {
  return NextResponse.json({ error: 'unavailable', message: 'saved data is temporarily unreachable' }, { status: 503 })
}

export async function GET() {
  let viewer
  try {
    viewer = await activeViewer()
  } catch {
    return unavailable()
  }
  if (!viewer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  try {
    const stored = await getAppState(viewer.user.id)
    let state: unknown = null
    if (stored) {
      try {
        state = JSON.parse(stored.data)
      } catch {
        state = null
      }
    }
    return NextResponse.json(
      { state, updatedAt: stored?.updatedAt ?? null },
      { headers: { 'cache-control': 'no-store' } },
    )
  } catch {
    return unavailable()
  }
}

export async function PUT(request: NextRequest) {
  let viewer
  try {
    viewer = await activeViewer()
  } catch {
    return unavailable()
  }
  if (!viewer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const limit = await hitRateLimit(`state-save:${viewer.user.id}`, 300, 5 * 60 * 1000).catch(() => ({
    allowed: true,
    retryAfterSeconds: 0,
  }))
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds },
      { status: 429, headers: { 'retry-after': String(limit.retryAfterSeconds) } },
    )
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_CHARS) return NextResponse.json({ error: 'payload too large' }, { status: 413 })

  let parsed: { data?: unknown }
  try {
    parsed = JSON.parse(raw) as { data?: unknown }
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 })
  }

  const validation = validateSideQuestState(parsed?.data)
  if (!validation.ok) return NextResponse.json({ error: 'invalid state', message: validation.error }, { status: 400 })

  // The writer is always the signed-in account — a request can never choose whose row it writes.
  try {
    const saved = await saveAppState(viewer.user.id, validation.value)

    // Activation is decided server-side: a completed 2027 onboarding with at least one real goal.
    const goals = (validation.value.goals as unknown[]) ?? []
    if (validation.value.onboarded === true && goals.length > 0) {
      try {
        await qualifyReferralForUser(viewer.user.id)
      } catch (error) {
        console.log('[v0] referral qualification failed:', error instanceof Error ? error.message : error)
      }
    }

    return NextResponse.json({ ok: true, updatedAt: saved.updatedAt, revision: saved.revision }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message.includes('too large') || /exceeds|payload/i.test(message)) {
      return NextResponse.json({ error: 'payload too large' }, { status: 413 })
    }
    return unavailable()
  }
}
