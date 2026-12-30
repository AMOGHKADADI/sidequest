'use client'

import { ArrowRight, ExternalLink, Sparkles } from 'lucide-react'

import { isSafeDestination } from '@/lib/ads/campaigns'
import type { SponsoredCampaign } from '@/lib/ads/types'

import { useAdManager } from './ad-manager'
import { useAdView } from './use-ad-view'

interface SponsoredCollectionProps {
  campaign: SponsoredCampaign
  slotIndex: number
}

/**
 * Labelled sponsored collection for the Quests discovery area. Rendered as a
 * clearly separate module (never interleaved as if it were an organic quest),
 * with the sponsor named before the user taps anything.
 */
export function SponsoredCollection({ campaign, slotIndex }: SponsoredCollectionProps) {
  const ads = useAdManager()
  const ref = useAdView<HTMLElement>('quest_feed_collection', slotIndex, campaign)
  const collection = campaign.collection

  if (!collection) return null
  if (!isSafeDestination(campaign.destinationUrl, ads.config.allowedHosts)) return null
  const sponsor = campaign.sponsor.name

  return (
    <article
      ref={ref}
      data-ad-placement="quest_feed_collection"
      data-ad-slot={slotIndex}
      data-sponsored="true"
      aria-label={`Sponsored collection from ${sponsor}: ${collection.name}`}
      className="sq-rise rounded-card border border-sponsor-line bg-sponsor-bg p-4 text-sponsor-fg sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-lime-ink">
          <Sparkles className="size-3" aria-hidden="true" />
          Sponsored collection
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-sponsor-muted">
          by {sponsor}
        </span>
      </div>

      <h3 className="sq-display mt-3 text-pretty text-xl text-sponsor-fg sm:text-2xl">{collection.name}</h3>
      <p className="mt-1.5 text-pretty text-[13px] leading-relaxed text-sponsor-muted">{collection.summary}</p>

      <ul className="mt-3 flex flex-col gap-1.5">
        {collection.items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-[13px] leading-snug text-sponsor-fg">
            <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-lime" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <a
        href={campaign.destinationUrl}
        target="_blank"
        rel="sponsored nofollow noopener noreferrer"
        onClick={() => ads.trackClick('quest_feed_collection', campaign)}
        aria-label={`Open sponsored collection from ${sponsor}: ${collection.name} (opens in a new tab)`}
        className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-lime px-4 text-xs font-bold uppercase tracking-wide text-lime-ink transition-[filter,transform] hover:brightness-105 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
      >
        {campaign.ctaLabel}
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </article>
  )
}
