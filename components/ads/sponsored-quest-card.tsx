'use client'

import { ArrowUpRight } from 'lucide-react'

import { isSafeDestination } from '@/lib/ads/campaigns'
import type { SponsoredCampaign } from '@/lib/ads/types'

import { useAdManager } from './ad-manager'
import { useAdView } from './use-ad-view'

interface SponsoredQuestCardProps {
  campaign: SponsoredCampaign
  slotIndex: number
}

/**
 * Direct-sold sponsored card for the Quest Feed. Same geometry as an organic
 * QuestCard (radius, padding, horizontal rhythm) so the feed does not jump,
 * but visually distinct: ink surface, lime "SPONSORED SIDE QUEST" chip,
 * sponsor name, and an external-link affordance. Never disguised as editorial
 * content.
 */
export function SponsoredQuestCard({ campaign, slotIndex }: SponsoredQuestCardProps) {
  const ads = useAdManager()
  const ref = useAdView<HTMLElement>('quest_feed_card', slotIndex, campaign)

  if (!isSafeDestination(campaign.destinationUrl, ads.config.allowedHosts)) return null
  const sponsor = campaign.sponsor.name

  return (
    <article
      ref={ref}
      data-ad-placement="quest_feed_card"
      data-ad-slot={slotIndex}
      data-sponsored="true"
      aria-label={`Sponsored quest from ${sponsor}`}
      className="sq-rise relative flex items-stretch gap-3 rounded-card bg-sponsor-bg p-4 text-sponsor-fg"
    >
      <div aria-hidden="true" className="flex w-[54px] shrink-0 items-center justify-center self-center">
        <span className="flex size-12 items-center justify-center rounded-tile bg-sponsor-plate font-display text-base tracking-tight text-lime">
          {campaign.sponsor.name
            .replace(/[^\p{L}\p{N}\s]/gu, ' ')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((word) => word[0]?.toUpperCase() ?? '')
            .join('') || 'S'}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="inline-flex w-fit items-center rounded-full bg-lime px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-lime-ink">
          Sponsored Side Quest
        </span>
        <h3 className="sq-display mt-2 line-clamp-2 text-pretty text-[17px] leading-[1.06] text-sponsor-fg">{campaign.title}</h3>
        <p className="mt-1 line-clamp-2 text-pretty text-[12.5px] font-medium leading-snug text-sponsor-muted">
          {campaign.premise} <span aria-hidden="true">·</span> Partnered with {sponsor}
        </p>
        <a
          href={campaign.destinationUrl}
          target="_blank"
          rel="sponsored nofollow noopener noreferrer"
          onClick={() => ads.trackClick('quest_feed_card', campaign)}
          aria-label={`Open sponsored offer from ${sponsor}: ${campaign.title} (opens in a new tab)`}
          className="mt-2.5 inline-flex min-h-9 w-fit items-center gap-1 rounded-full bg-lime px-3 text-[12.5px] font-bold text-lime-ink transition hover:brightness-105 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
        >
          {campaign.ctaLabel}
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    </article>
  )
}
