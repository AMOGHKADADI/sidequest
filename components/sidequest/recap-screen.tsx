'use client'

import { Copy, Share2, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  XP_RULES,
  formatWeekRange,
  getWeekMetrics,
  startOfWeek,
  useSideQuest,
  weekStartKey,
} from '@/lib/sidequest/store'

import { Mascot } from './mascot'
import { Sheet } from './sheet'

function buildShareText(input: {
  range: string
  questsCleared: number
  focusMinutes: number
  habitsDone: number
  xpEarned: number
  moment: string
}): string {
  const lines = [
    `my week on sidequest (${input.range})`,
    `${input.questsCleared} quests cleared · ${input.focusMinutes} min focus · ${input.habitsDone} habits done · +${input.xpEarned} XP`,
  ]
  if (input.moment.trim()) lines.push(`best moment: ${input.moment.trim()}`)
  lines.push('SIDEQUEST 2027 · plan do crash recover repeat')
  return lines.join('\n')
}

export function RecapScreen({ notify }: { notify: (message: string) => void }) {
  const { state, actions } = useSideQuest()
  const now = useMemo(() => new Date(), [])
  const weekStart = useMemo(() => startOfWeek(now), [now])
  const weekKey = weekStartKey(now)
  const range = formatWeekRange(weekStart)
  const metrics = useMemo(() => getWeekMetrics(state, now), [state, now])

  const savedMoment = state.recapBestMoments[weekKey] ?? ''
  const [momentDraft, setMomentDraft] = useState(savedMoment)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    setMomentDraft(savedMoment)
  }, [savedMoment])

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  }, [])

  const quietWeek =
    metrics.questsCleared === 0 && metrics.focusMinutes === 0 && metrics.habitsDone === 0 && metrics.xpEarned === 0

  const shareText = buildShareText({
    range,
    questsCleared: metrics.questsCleared,
    focusMinutes: metrics.focusMinutes,
    habitsDone: metrics.habitsDone,
    xpEarned: metrics.xpEarned,
    moment: savedMoment,
  })

  const saveMoment = () => {
    if (momentDraft !== savedMoment) {
      actions.setBestMoment(weekKey, momentDraft)
      notify('saved. future-you says thanks.')
    }
  }

  const copyRecap = async () => {
    try {
      await navigator.clipboard.writeText(shareText)
      notify('copied. go be annoying about it.')
    } catch {
      notify('copy failed here — select the text in the card and copy it manually.')
    }
  }

  const nativeShare = async () => {
    try {
      await navigator.share({ title: 'my week on sidequest', text: shareText })
    } catch {
      // User dismissed the share sheet — nothing to do.
    }
  }

  const statCards = [
    { label: 'quests cleared', value: metrics.questsCleared, unit: '' },
    { label: 'focus time', value: metrics.focusMinutes, unit: 'min' },
    { label: 'habits done', value: metrics.habitsDone, unit: '' },
    { label: 'XP earned', value: metrics.xpEarned, unit: '' },
  ]

  return (
    <div className="sq-rise">
      <header>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">the lore this week.</p>
        <h1 className="sq-display mt-1 text-[32px] sm:text-[38px]">Recap</h1>
        <p className="mt-1.5 text-[12.5px] text-muted-foreground">week of {range}</p>
      </header>

      <section
        aria-label="This week's numbers"
        className="mt-4 grid grid-cols-2 gap-3"
      >
        {statCards.map((stat, index) => (
          <div
            key={stat.label}
            className={[
              'sq-card-shadow rounded-card border border-card-line p-4',
              index === 0
                ? 'bg-lavender text-lavender-ink'
                : index === 2
                  ? 'bg-coral text-coral-ink'
                  : 'bg-card text-card-foreground',
            ].join(' ')}
          >
            <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] opacity-80">{stat.label}</p>
            <p className="sq-display mt-1.5 text-[34px] leading-none tabular-nums">
              {stat.value}
              {stat.unit ? <span className="ml-1 text-sm">{stat.unit}</span> : null}
            </p>
            <p className="sr-only">
              {stat.value} {stat.unit ? `${stat.unit} ` : ''}for {stat.label} this week
            </p>
          </div>
        ))}
      </section>

      {quietWeek ? (
        <p className="mt-3 rounded-card border border-dashed border-border bg-card px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
          quiet week. suspiciously peaceful. finish one tiny quest and this page starts keeping score — gently.
        </p>
      ) : null}

      <section aria-labelledby="best-moment-title" className="sq-card-shadow mt-4 rounded-card border border-card-line bg-card p-4 text-card-foreground">
        <label htmlFor="best-moment" className="block text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          best moment
        </label>
        <h2 id="best-moment-title" className="sr-only">
          Best moment of the week
        </h2>
        <textarea
          id="best-moment"
          value={momentDraft}
          maxLength={240}
          rows={3}
          onChange={(event) => setMomentDraft(event.target.value)}
          onBlur={saveMoment}
          placeholder="the one thing you want to remember. it can be tiny."
          className="mt-2 w-full resize-none rounded-tile border border-border bg-background px-3.5 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground"
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-[11.5px] text-muted-foreground">
            first save of the week earns +{XP_RULES.reflection} XP · {momentDraft.length}/240
          </p>
          <button
            type="button"
            onClick={saveMoment}
            disabled={momentDraft === savedMoment}
            className="min-h-11 shrink-0 rounded-btn bg-primary px-4 text-xs font-bold uppercase tracking-wide text-primary-foreground transition hover:brightness-95 disabled:opacity-45"
          >
            save
          </button>
        </div>
      </section>

      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-btn bg-foreground px-4 text-sm font-bold text-background transition hover:opacity-90 active:translate-y-px"
      >
        <Sparkles className="size-4 text-primary" aria-hidden="true" />
        post your lore
      </button>
      <p className="mt-2 text-center text-[11.5px] text-muted-foreground">
        you preview it first. nothing is posted or sent without you.
      </p>

      <Sheet
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="your weekly lore card"
        eyebrow="preview · only you can see this"
        surface="share_preview"
      >
        <div
          data-share-card="true"
          className="rounded-card border border-card-line bg-lavender p-5 text-lavender-ink"
        >
          <div className="flex items-center justify-between">
            <span className="sq-display text-lg">sidequest</span>
            <span className="rounded-full bg-lavender-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-lavender">
              weekly lore
            </span>
          </div>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] opacity-75">{range}</p>
          <h3 className="sq-display mt-1 text-pretty text-[28px] leading-[0.98]">
            {quietWeek ? 'quiet week. suspiciously peaceful.' : 'i did the thing. repeatedly.'}
          </h3>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-[12px] font-semibold">
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">quests cleared</dt>
              <dd className="sq-display mt-0.5 text-xl tabular-nums">{metrics.questsCleared}</dd>
            </div>
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">focus</dt>
              <dd className="sq-display mt-0.5 text-xl tabular-nums">{metrics.focusMinutes} min</dd>
            </div>
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">habits</dt>
              <dd className="sq-display mt-0.5 text-xl tabular-nums">{metrics.habitsDone}</dd>
            </div>
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">XP earned</dt>
              <dd className="sq-display mt-0.5 text-xl tabular-nums">+{metrics.xpEarned}</dd>
            </div>
          </dl>
          {savedMoment.trim() ? (
            <p className="mt-3 rounded-tile bg-lavender-ink/10 px-3 py-2.5 text-pretty text-[13px] leading-snug">
              <span className="font-bold">best moment: </span>
              {savedMoment.trim()}
            </p>
          ) : null}
          <div className="mt-3 flex items-end justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] opacity-70">
              plan · do · crash · recover · repeat
            </p>
            <Mascot className="w-16" />
          </div>
        </div>

        <p className="mt-3 rounded-tile bg-muted px-3 py-2 text-[12px] leading-snug text-foreground">
          This card only includes the numbers above and your best moment. Notes, money entries, mood and
          quest titles are never included.
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={copyRecap}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-95 active:translate-y-px"
          >
            <Copy className="size-4" aria-hidden="true" />
            copy recap text
          </button>
          {canShare ? (
            <button
              type="button"
              onClick={nativeShare}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-card-line bg-background px-4 text-sm font-bold text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <Share2 className="size-4" aria-hidden="true" />
              share via device
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">
          Image export isn&apos;t available in this prototype yet — sharing is text-only for now, and there is no
          ad before sharing.
        </p>
      </Sheet>
    </div>
  )
}
