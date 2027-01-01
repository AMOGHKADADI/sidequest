import { NextResponse, type NextRequest } from 'next/server'

import { hitRateLimit } from '@/lib/auth/rate-limit.server'
import { getViewer, refreshSessionCookie } from '@/lib/auth/session.server'
import { createPlannerShare, listPlannerShares, ShareLimitError, ShareValidationError } from '@/lib/share/share.server'

export const dynamic = 'force-dynamic'

const MAX_BODY_CHARS = 120_000

function originOf(request: NextRequest): string {
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || request.headers.get('host') || new URL(request.url).host
  const proto = forwardedProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')
  return `${proto}://${host}`
}

function withUrl<T extends { code: string }>(share: T, origin: string) {
  return { ...share, url: `${origin}/s/${share.code}` }
}

async function activeViewer() {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return null
  if (viewer.renew) await refreshSessionCookie()
  return viewer
}

export async function GET(request: NextRequest) {
  let viewer
  try {
    viewer = await activeViewer()
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
  if (!viewer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  try {
    const origin = originOf(request)
    const shares = await listPlannerShares(viewer.user.id)
    return NextResponse.json(
      { shares: shares.map((share) => withUrl(share, origin)) },
      { headers: { 'cache-control': 'no-store' } },
    )
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}

export async function POST(request: NextRequest) {
  let viewer
  try {
    viewer = await activeViewer()
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
  if (!viewer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const limit = await hitRateLimit(`share-create:${viewer.user.id}`, 30, 10 * 60 * 1000).catch(() => ({
    allowed: true,
    retryAfterSeconds: 0,
  }))
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'rate_limited', message: 'slow down a little — try again in a few minutes.' },
      { status: 429, headers: { 'retry-after': String(limit.retryAfterSeconds) } },
    )
  }

  const raw = await request.text()
  if (raw.length > MAX_BODY_CHARS) return NextResponse.json({ error: 'payload_too_large' }, { status: 413 })

  let parsed: { snapshot?: unknown; expiresInDays?: unknown }
  try {
    parsed = JSON.parse(raw) as { snapshot?: unknown; expiresInDays?: unknown }
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  try {
    const share = await createPlannerShare({
      userId: viewer.user.id,
      snapshot: parsed?.snapshot,
      expiresInDays: parsed?.expiresInDays,
    })
    return NextResponse.json({ share: withUrl(share, originOf(request)) }, { status: 201, headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof ShareValidationError) {
      return NextResponse.json({ error: 'invalid_share', message: error.message }, { status: 400 })
    }
    if (error instanceof ShareLimitError) {
      return NextResponse.json(
        { error: 'share_limit', message: 'you have 60 live links. turn one off from the list below first.' },
        { status: 409 },
      )
    }
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
