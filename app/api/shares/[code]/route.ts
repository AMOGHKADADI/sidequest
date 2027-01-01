import { NextResponse, type NextRequest } from 'next/server'

import { getViewer } from '@/lib/auth/session.server'
import { revokePlannerShare } from '@/lib/share/share.server'

export const dynamic = 'force-dynamic'

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  let viewer
  try {
    viewer = await getViewer()
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
  if (viewer.status !== 'active') return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { code } = await params
  try {
    const revoked = await revokePlannerShare(viewer.user.id, code)
    if (!revoked) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    return NextResponse.json({ ok: true }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 })
  }
}
