import { NextResponse, type NextRequest } from 'next/server'

import { deliverDueEmailJobs } from '@/lib/email/outbox.server'

export const dynamic = 'force-dynamic'

/**
 * Cron entry point for queued email. Requires CRON_SECRET (Authorization: Bearer …) whenever it is
 * set, and refuses to run unauthenticated in production. With no email provider configured it only
 * reports how many jobs are waiting.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim()
  const authorization = request.headers.get('authorization')
  const authorized = secret ? authorization === `Bearer ${secret}` : process.env.NODE_ENV !== 'production'
  if (!authorized) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const summary = await deliverDueEmailJobs()
  return NextResponse.json(summary, { headers: { 'cache-control': 'no-store' } })
}
