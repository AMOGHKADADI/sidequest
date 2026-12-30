'use client'

import { useEffect, useRef } from 'react'

import type { RenderPlacementId, SponsoredCampaign } from '@/lib/ads/types'

import { useAdManager } from './ad-manager'

const VIEW_THRESHOLD = 0.5
const VIEW_DWELL_MS = 1000

/**
 * Reports `ad_viewed` once the creative has been at least 50% visible for a
 * full second. Teams with stricter viewability standards should swap in the
 * provider's own measurement instead of counting this as a billable view.
 */
export function useAdView<T extends HTMLElement>(
  placement: RenderPlacementId,
  slotIndex: number,
  campaign: SponsoredCampaign,
) {
  const ads = useAdManager()
  const ref = useRef<T | null>(null)

  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return

    let dwellTimer: number | undefined
    const clearDwell = () => {
      if (dwellTimer !== undefined) {
        window.clearTimeout(dwellTimer)
        dwellTimer = undefined
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= VIEW_THRESHOLD) {
            if (dwellTimer === undefined) {
              dwellTimer = window.setTimeout(() => {
                ads.markViewed(placement, slotIndex, campaign)
                dwellTimer = undefined
              }, VIEW_DWELL_MS)
            }
          } else {
            clearDwell()
          }
        }
      },
      { threshold: [0, VIEW_THRESHOLD, 1] },
    )

    observer.observe(element)
    return () => {
      clearDwell()
      observer.disconnect()
    }
  }, [ads, placement, slotIndex, campaign])

  return ref
}
