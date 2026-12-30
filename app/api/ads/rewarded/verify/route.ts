import { NextResponse, type NextRequest } from 'next/server'

import { getPublicAdsConfig } from '@/lib/ads/config.server'
import { getRewardedAdapter } from '@/lib/ads/rewarded'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Server-side verification endpoint for optional rewarded cosmetics.
 *
 * No rewarded provider is configured in this build, so this endpoint fails
 * closed with 503 and never grants anything. A future adapter must verify the
 * provider completion server-to-server before issuing a cosmetic reward.
 */
export async function POST(request: NextRequest) {
  const config = getPublicAdsConfig()
  const adapter = getRewardedAdapter()

  if (!config.enabled || !config.rewarded.enabled || !adapter) {
    return NextResponse.json(
      {
        error: 'rewarded_unavailable',
        detail:
          'Rewarded ads are not enabled. They require a provider with server-side completion verification and ADS_REWARDED_ENABLED=true.',
      },
      { status: 503 },
    )
  }

  let body: { providerId?: unknown; token?: unknown }
  try {
    body = (await request.json()) as { providerId?: unknown; token?: unknown }
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  if (
    typeof body.providerId !== 'string' ||
    body.providerId !== adapter.id ||
    typeof body.token !== 'string' ||
    body.token.length === 0 ||
    body.token.length > 4096
  ) {
    return NextResponse.json({ error: 'invalid_proof' }, { status: 400 })
  }

  const verification = await adapter.verifyCompletion({ providerId: adapter.id, token: body.token }, process.env)
  if (!verification.valid || !verification.rewardId) {
    return NextResponse.json({ valid: false, reason: verification.reason }, { status: 200 })
  }

  return NextResponse.json({ valid: true, rewardId: verification.rewardId }, { status: 200 })
}
