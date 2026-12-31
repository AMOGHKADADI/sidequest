'use client'

import { Check, Copy, Gift, Link2, Share2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'

import type { ReferralSummary } from '@/lib/referral/referral.server'

interface InvitePanelProps {
  referral: ReferralSummary
  displayName: string
  notify: (message: string) => void
}

/**
 * One invite button, real share actions, and counts that come straight from the referrals table.
 * Nothing here posts on its own — every share is a direct tap by the account owner.
 */
export function InvitePanel({ referral, displayName, notify }: InvitePanelProps) {
  const [origin, setOrigin] = useState('')
  const [copied, setCopied] = useState<'link' | 'message' | null>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  if (!referral.code) return null

  const link = origin ? `${origin}/r/${referral.code}` : `/r/${referral.code}`
  const message = `${displayName || 'I'} is planning 2027 on SideQuest — bucket list, milestones and tiny quests that actually happen. Join me: ${link}`

  const copy = async (kind: 'link' | 'message') => {
    try {
      await navigator.clipboard.writeText(kind === 'link' ? link : message)
      setCopied(kind)
      window.setTimeout(() => setCopied(null), 2000)
      notify(kind === 'link' ? 'invite link copied.' : 'invite message copied.')
    } catch {
      notify('copy isn’t available here — select the link and copy it manually.')
    }
  }

  const nativeShare = async () => {
    try {
      await navigator.share({ title: 'SideQuest 2027', text: message, url: link })
    } catch {
      // Dismissed share sheet — nothing to report.
    }
  }

  const canUseNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <section aria-labelledby="invite-title" className="rounded-card bg-card p-4 text-card-foreground">
      <div className="flex items-center gap-2">
        <Users className="size-4" aria-hidden="true" />
        <h3 id="invite-title" className="text-[15px] font-extrabold">
          Invite a friend
        </h3>
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
        Share your link. When a friend creates an account and starts their 2027 list, it shows up here.
      </p>

      <div className="mt-3 flex items-center gap-2 rounded-tile border-2 border-card-line bg-background px-3 py-2.5">
        <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground" aria-label="Your invite link">
          {link}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => copy('link')}
          className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-lime px-3 text-[12.5px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
        >
          {copied === 'link' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied === 'link' ? 'copied' : 'copy link'}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-2 border-card-line bg-background px-3 text-[12.5px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
        >
          <Share2 className="size-4" aria-hidden="true" />
          WhatsApp
        </a>
        <button
          type="button"
          onClick={() => copy('message')}
          className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-2 border-card-line bg-background px-3 text-[12.5px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
        >
          {copied === 'message' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied === 'message' ? 'copied' : 'copy message'}
        </button>
        {canUseNativeShare ? (
          <button
            type="button"
            onClick={nativeShare}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border-2 border-card-line bg-background px-3 text-[12.5px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
          >
            <Share2 className="size-4" aria-hidden="true" />
            share via device
          </button>
        ) : null}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-tile bg-muted px-3 py-2">
          <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">joined</dt>
          <dd className="sq-display mt-0.5 text-[22px] leading-none tabular-nums">{referral.joined + referral.qualified}</dd>
        </div>
        <div className="rounded-tile bg-muted px-3 py-2">
          <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">started 2027</dt>
          <dd className="sq-display mt-0.5 text-[22px] leading-none tabular-nums">{referral.qualified}</dd>
        </div>
      </dl>
      <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">
        {referral.joined + referral.qualified === 0
          ? 'No one has used your link yet.'
          : referral.qualified === 0
            ? 'Your invite is waiting for them to add their first 2027 goal.'
            : 'Counted once per friend, the moment they add their first 2027 goal.'}
      </p>

      <p className="mt-2 inline-flex items-start gap-1.5 rounded-tile bg-muted px-3 py-2 text-[11.5px] leading-snug text-muted-foreground">
        <Gift className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {referral.rewardsEnabled
          ? referral.rewardsEarned > 0
            ? 'You’ve earned the early connector badge for a friend who got started.'
            : 'When a friend gets started, you both earn the early connector badge.'
          : 'In-app rewards are paused for now — invites still count toward your list.'}
      </p>
    </section>
  )
}
