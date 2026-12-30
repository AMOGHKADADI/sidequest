'use client'

import { useEffect, type ReactNode } from 'react'

import { isSafeDestination } from '@/lib/ads/campaigns'
import type { AppSurface, RenderPlacementId, SponsoredCampaign } from '@/lib/ads/types'

import { useAdManager } from './ad-manager'
import { AdErrorBoundary } from './ad-error-boundary'
import { AdFallback } from './ad-fallback'

interface AdSlotProps {
  placement: RenderPlacementId
  /** The surface this slot is mounted on. Protected/unknown surfaces get nothing. */
  surface: AppSurface
  /** 1-based slot index; also the key used for per-session frequency caps. */
  slotIndex: number
  /** Number of organic items rendered so far (feed placements only). */
  organicCount?: number
  children: (campaign: SponsoredCampaign) => ReactNode
}

function AdContent({
  placement,
  slotIndex,
  campaign,
  children,
}: {
  placement: RenderPlacementId
  slotIndex: number
  campaign: SponsoredCampaign
  children: (campaign: SponsoredCampaign) => ReactNode
}) {
  const ads = useAdManager()
  useEffect(() => {
    ads.markRendered(placement, slotIndex, campaign)
  }, [ads, placement, slotIndex, campaign])
  return <>{children(campaign)}</>
}

function AdRejected({
  placement,
  slotIndex,
  campaign,
}: {
  placement: RenderPlacementId
  slotIndex: number
  campaign: SponsoredCampaign
}) {
  const ads = useAdManager()
  useEffect(() => {
    ads.markFailed(placement, slotIndex, campaign, 'unsafe_destination')
  }, [ads, placement, slotIndex, campaign])
  return <AdFallback />
}

/**
 * The only supported way to mount a sponsored placement.
 *
 * Returns null unless every policy gate passes (global switch, provider,
 * placement flag, allowed surface, consent, spacing, frequency caps, campaign
 * eligibility). Rendering errors are contained and collapse the slot.
 */
export function AdSlot({
  placement,
  surface,
  slotIndex,
  organicCount = 0,
  children,
}: AdSlotProps) {
  const ads = useAdManager()
  const campaign = ads.resolveSlot(placement, surface, slotIndex, organicCount)
  if (!campaign) return null

  if (!isSafeDestination(campaign.destinationUrl, ads.config.allowedHosts)) {
    return <AdRejected placement={placement} slotIndex={slotIndex} campaign={campaign} />
  }

  return (
    <AdErrorBoundary
      fallback={<AdFallback />}
      onError={() => ads.markFailed(placement, slotIndex, campaign, 'render_error')}
    >
      <AdContent placement={placement} slotIndex={slotIndex} campaign={campaign}>
        {children}
      </AdContent>
    </AdErrorBoundary>
  )
}
