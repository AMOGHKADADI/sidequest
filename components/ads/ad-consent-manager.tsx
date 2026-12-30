'use client'

import { Megaphone } from 'lucide-react'

import { useAdManager } from './ad-manager'

/**
 * Consent prompt for contextual ads. It only exists while advertising is
 * actually enabled and configured — with the default build nothing renders and
 * no consent banner is shown. It is marked as a protected surface, so no
 * placement can ever appear inside it.
 */
export function AdConsentManager() {
  const ads = useAdManager()

  if (!ads.config.enabled || !ads.hydrated) return null
  if (ads.privacySignal || ads.consent !== 'undecided') return null

  return (
    <section
      aria-label="Advertising choices"
      data-surface="consent"
      className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-40 mx-auto w-full max-w-[560px] px-3 sm:px-4"
    >
      <div className="sq-sheet-in rounded-card border border-card-line bg-card p-4 text-card-foreground shadow-[0_18px_40px_-20px_rgba(0,0,0,0.45)]">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-tile bg-primary text-primary-foreground">
            <Megaphone className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="sq-display text-base">ads, but chill.</h2>
            <p className="mt-1 text-pretty text-[13px] leading-snug text-muted-foreground">
              SideQuest is free. If ads are on, they&apos;re clearly labelled, spaced out, and never in
              your notes, focus timer, money or recap. No personalisation. No selling your data.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => ads.setConsent('contextual_ok')}
            className="min-h-11 flex-1 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-95 active:translate-y-px"
          >
            allow contextual ads
          </button>
          <button
            type="button"
            onClick={() => ads.setConsent('essential_only')}
            className="min-h-11 flex-1 rounded-btn border border-card-line bg-background px-4 text-sm font-bold text-foreground transition hover:bg-muted active:translate-y-px"
          >
            essential only
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          Change this anytime in settings, under ad preferences.
        </p>
      </div>
    </section>
  )
}
