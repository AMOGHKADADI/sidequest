import { NextResponse, type NextRequest } from 'next/server'

import { getViewer, refreshSessionCookie } from '@/lib/auth/session.server'
import { getAppState, saveAppState } from '@/lib/auth/users.server'

export const dynamic = 'force-dynamic'

const MAX_BODY_CHARS = 512_000

async function activeViewer() {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return null
  if (viewer.renew) await refreshSessionCookie()
  return viewer
}

export async function GET() {
  const viewer = await activeViewer()
  if (!viewer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const stored = getAppState(viewer.user.id)
  let state: unknown = null
  if (stored) {
    try {
      state = JSON.parse(stored.data)
    } catch {
      state = null
    }
  }
  return NextResponse.json({ state, updatedAt: stored?.updatedAt ?? null }, { headers: { 'cache-control': 'no-store' } })
}

export async function PUT(request: NextRequest) {
  const viewer = await activeViewer()
  if (!viewer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const raw = await request.text()
  if (raw.length > MAX_BODY_CHARS) return NextResponse.json({ error: 'payload too large' }, { status: 413 })

  let parsed: { data?: unknown }
  try {
    parsed = JSON.parse(raw) as { data?: unknown }
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 })
  }

  const data = parsed?.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return NextResponse.json({ error: 'invalid state' }, { status: 400 })
  }
  if ((data as { version?: unknown }).version !== 3) {
    return NextResponse.json({ error: 'unsupported state version' }, { status: 400 })
  }

  // The writer is always the signed-in account — a request can never choose whose row it writes.
  try {
    saveAppState(viewer.user.id, data)
  } catch {
    return NextResponse.json({ error: 'could not save' }, { status: 413 })
  }
  return NextResponse.json({ ok: true })
}
