import { NextResponse } from 'next/server'

import { getViewer, refreshSessionCookie } from '@/lib/auth/session.server'
import { toPublicUser } from '@/lib/auth/users.server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const viewer = await getViewer()
  if (viewer.status !== 'active') {
    return NextResponse.json({ user: null }, { headers: { 'cache-control': 'no-store' } })
  }
  if (viewer.renew) await refreshSessionCookie()
  return NextResponse.json({ user: toPublicUser(viewer.user) }, { headers: { 'cache-control': 'no-store' } })
}
