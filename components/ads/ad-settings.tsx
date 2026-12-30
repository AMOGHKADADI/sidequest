'use client'

import { Ban, Check, ShieldCheck } from 'lucide-react'

import { cn } from '@/lib/utils'

import { useAdManager } from './ad-manager'

const NEVER_LIST = [
  'Inside notes, money, mood, focus timer or recap export',
  'Personalised or targeted using your private data',
  'Between quests on your Home task list',
  'Shown as fake sponsors, fake users or fake earnings',
]

/**
 * User-facing ad preferences, mounted inside Settings (a protected surface).
 * When ads are disabled in configuration this panel simply explains that
 * nothing ad-related is loaded — it never offers to turn ads on.
 */
export function AdSettings() {
  const ads = useAdManager()
  const { config } = ads
  const feed = config.placements.quest_feed_card

  return (
    <section
      aria-labelledby="ad-prefs-title"
      data-surface="settings"
      className="rounded-tile border border-card-line bg-card p-4 text-card-foreground"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-4 text-lime-ink dark:text-lime" aria-hidden="true" />
        <h3 id="ad-prefs-title" className="text-sm font-bold">
          Ad preferences
        </h3>
      </div>

      {!config.enabled ? (
        <div className="mt-2 space-y-2">
          <p className="inline-flex items-center gap-2 rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-foreground">
            <Ban className="size-3" aria-hidden="true" />
            Ads are off
          </p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Advertising is disabled right now. No ad scripts load, no sponsored cards appear, and no ad
            analytics are sent. There is nothing to opt out of.
          </p>
        </div>
      ) : ads.privacySignal ? (
        <div className="mt-2 space-y-2">
          <p className="inline-flex items-center gap-2 rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]">
            <Ban className="size-3" aria-hidden="true" />
            Opt-out signal detected
          </p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Your browser is sending Global Privacy Control or Do Not Track, so ads stay off here. We
            won&apos;t ask again or override it.
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Ads here are contextual only: clearly labelled sponsored cards in the Quest Feed, never
            personalised.
          </p>
          <div role="radiogroup" aria-labelledby="ad-prefs-title" className="flex flex-col gap-2">
            <button
              type="button"
              role="radio"
              aria-checked={ads.consent === 'contextual_ok'}
              onClick={() => ads.setConsent('contextual_ok')}
              className={cn(
                'flex min-h-11 items-start gap-2.5 rounded-tile border px-3 py-2.5 text-left transition',
                ads.consent === 'contextual_ok'
                  ? 'border-card-line bg-primary/40'
                  : 'border-border bg-background hover:bg-muted',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex size-4 items-center justify-center rounded-full border border-card-line',
                  ads.consent === 'contextual_ok' && 'bg-primary text-primary-foreground',
                )}
              >
                {ads.consent === 'contextual_ok' && <Check className="size-3" />}
              </span>
              <span>
                <span className="block text-[13px] font-bold">Contextual ads on</span>
                <span className="block text-[12px] leading-snug text-muted-foreground">
                  Labelled sponsored cards in the Quest Feed only. A coarse daily cap is stored on this
                  device.
                </span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={ads.consent === 'essential_only' || ads.consent === 'undecided'}
              onClick={() => ads.setConsent('essential_only')}
              className={cn(
                'flex min-h-11 items-start gap-2.5 rounded-tile border px-3 py-2.5 text-left transition',
                ads.consent === 'essential_only'
                  ? 'border-card-line bg-primary/40'
                  : 'border-border bg-background hover:bg-muted',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex size-4 items-center justify-center rounded-full border border-card-line',
                  ads.consent === 'essential_only' && 'bg-primary text-primary-foreground',
                )}
              >
                {ads.consent === 'essential_only' && <Check className="size-3" />}
              </span>
              <span>
                <span className="block text-[13px] font-bold">Essential only</span>
                <span className="block text-[12px] leading-snug text-muted-foreground">
                  No ads and no ad storage at all.
                </span>
              </span>
            </button>
          </div>
          <p className="rounded-tile bg-muted px-3 py-2 text-[12px] leading-snug text-foreground">
            Frequency caps: at most {feed.maxPerSession} sponsored card{feed.maxPerSession === 1 ? '' : 's'} per
            visit, one after every {feed.everyNOrganicCards} organic quests, {feed.maxPerDay} per day. Ads
            never appear on protected screens.
          </p>
          <button
            type="button"
            onClick={ads.clearAdData}
            className="min-h-11 rounded-btn border border-card-line bg-background px-4 text-xs font-bold uppercase tracking-wide transition hover:bg-muted"
          >
            Clear ad data on this device
          </button>
        </div>
      )}

      <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
        {NEVER_LIST.map((item) => (
          <li key={item} className="flex items-start gap-2 text-[12px] leading-snug text-muted-foreground">
            <Ban className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
