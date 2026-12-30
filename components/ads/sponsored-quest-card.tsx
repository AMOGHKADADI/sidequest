'use client'

import { ArrowUpRight, Sparkles } from 'lucide-react'

import { isSafeDestination } from '@/lib/ads/campaigns'
import type { SponsoredCampaign } from '@/lib/ads/types'

import { useAdManager } from './ad-manager'
import { useAdView } from './use-ad-view'

function sponsorInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return 'S'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0]}${words[1][0]}`.toUpperCase()
}

interface SponsoredQuestCardProps {
  campaign: SponsoredCampaign
  slotIndex: number
}

/**
 * Direct-sold sponsored card for the Quest Feed. Same geometry as an organic
 * QuestCard (min height, radius, horizontal rhythm) so the feed does not jump,
 * but visually distinct: ink surface, lime SPONSORED chip, sponsor name, and
 * an external-link affordance. Never disguised as editorial content.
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
      className="sq-rise sq-card-shadow flex min-h-[116px] items-stretch gap-3 rounded-card border border-sponsor-line bg-sponsor-bg p-3.5 text-sponsor-fg sm:gap-4 sm:p-4"
    >
      <div
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center self-start rounded-tile bg-sponsor-plate font-display text-base tracking-tight text-lime"
      >
        {sponsorInitials(sponsor)}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-lime-ink">
          <Sparkles className="size-3" aria-hidden="true" />
          Sponsored
        </span>
        <h3 className="sq-display mt-2 line-clamp-2 text-pretty text-[16px] leading-[1.02] text-sponsor-fg sm:text-lg">
          {campaign.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-pretty text-[12.5px] leading-snug text-sponsor-muted">
          {campaign.premise} <span aria-hidden="true">·</span> Partnered with {sponsor}
        </p>
      </div>

      <a
        href={campaign.destinationUrl}
        target="_blank"
        rel="sponsored nofollow noopener noreferrer"
        onClick={() => ads.trackClick('quest_feed_card', campaign)}
        aria-label={`Open sponsored offer from ${sponsor}: ${campaign.title} (opens in a new tab)`}
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 self-end rounded-full bg-lime px-3 text-xs font-bold uppercase tracking-wide text-lime-ink transition-[filter,transform] hover:brightness-105 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
      >
        <span className="hidden min-[420px]:inline">{campaign.ctaLabel}</span>
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </a>
    </article>
  )
}
