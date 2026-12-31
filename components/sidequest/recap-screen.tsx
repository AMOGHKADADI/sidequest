'use client'

import { ArrowUp, Clock, Copy, Download, Flag, Flame, Share2, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { formatWeekRange, startOfWeek, weekStartKey } from '@/lib/sidequest/plan'
import { XP_RULES, getWeekMetrics, useSideQuest, type WeekMetrics } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { BoltDoodle, SparkleDoodle } from './doodles'
import { Mascot } from './mascot'
import { Sheet } from './sheet'

export const CARD_FORMATS = {
  post: { width: 1080, height: 1350, label: 'post', hint: '4:5' },
  square: { width: 1080, height: 1080, label: 'square', hint: '1:1' },
  story: { width: 1080, height: 1920, label: 'story', hint: '9:16' },
} as const

export type CardFormat = keyof typeof CARD_FORMATS

interface ShareCardOptions {
  includeMoment: boolean
  includeName: boolean
}

function buildShareText(input: {
  range: string
  metrics: WeekMetrics
  moment: string
  energy: number
  format: CardFormat
  options: ShareCardOptions
}): string {
  const lines = [
    `THE LORE THIS WEEK (${input.range}) — my sidequest`,
    `${input.metrics.questsCleared} quests cleared · ${input.metrics.crashoutsAvoided} crashouts avoided · ${input.metrics.lockedInLabel} locked in`,
    `main character energy: ${input.energy}%`,
  ]
  if (input.options.includeMoment && input.moment.trim()) lines.push(`best moment: ${input.moment.trim()}`)
  lines.push(`card: ${CARD_FORMATS[input.format].hint} · SIDEQUEST · plan · do · crash · recover · repeat`)
  return lines.join('\n')
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function drawLoreCard(input: {
  range: string
  metrics: WeekMetrics
  moment: string
  energy: number
  name: string
  format: CardFormat
  options: ShareCardOptions
}): HTMLCanvasElement {
  const { width: W, height: H } = CARD_FORMATS[input.format]
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.fillStyle = '#e4d9fa'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#fbf8f1'
  ctx.strokeStyle = '#121212'
  ctx.lineWidth = 8
  roundedRect(ctx, 40, 40, W - 80, H - 80, 72)
  ctx.fill()
  ctx.stroke()

  const ink = '#121212'
  const display = '"Arial Black", "Helvetica Neue", Arial, sans-serif'
  const body = '"DM Sans", "Helvetica Neue", Arial, sans-serif'

  // One 1080×1350 composition, scaled and centred for square and 9:16 story canvases.
  const scale = Math.min(W / 1080, H / 1350)
  ctx.save()
  ctx.translate((W - 1080 * scale) / 2, (H - 1350 * scale) / 2)
  ctx.scale(scale, scale)

  ctx.fillStyle = ink
  ctx.textBaseline = 'top'
  ctx.font = `italic 900 54px ${display}`
  ctx.fillText('SIDEQUEST', 96, 96)

  ctx.font = `900 104px ${display}`
  ctx.fillText('THE LORE', 96, 186)
  ctx.fillText('THIS WEEK.', 96, 300)

  ctx.font = `700 30px ${body}`
  ctx.fillStyle = '#6b6760'
  ctx.fillText(input.range.toUpperCase(), 100, 428)

  const stats: [string, string][] = [
    [`${input.metrics.questsCleared}`, 'quests cleared'],
    [`${input.metrics.crashoutsAvoided}`, 'crashouts avoided'],
    [input.metrics.lockedInLabel, 'locked in'],
    [input.metrics.questDelta === null ? 'NEW' : `${input.metrics.questDelta >= 0 ? '+' : ''}${input.metrics.questDelta}%`, 'from last week'],
  ]
  const tileW = 432
  const tileH = 158
  stats.forEach(([value, label], index) => {
    const col = index % 2
    const row = Math.floor(index / 2)
    const x = 96 + col * (tileW + 24)
    const y = 492 + row * (tileH + 20)
    ctx.fillStyle = '#efece4'
    roundedRect(ctx, x, y, tileW, tileH, 36)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.font = `900 56px ${display}`
    ctx.fillText(value, x + 32, y + 26)
    ctx.font = `600 26px ${body}`
    ctx.fillStyle = '#6b6760'
    ctx.fillText(label, x + 32, y + 100)
  })

  ctx.fillStyle = '#d9f94b'
  roundedRect(ctx, 96, 852, 888, 170, 40)
  ctx.fill()
  ctx.fillStyle = ink
  ctx.font = `700 28px ${body}`
  ctx.fillText('main character energy:', 132, 880)
  ctx.font = `900 76px ${display}`
  ctx.fillText(`${input.energy}%`, 132, 922)
  ctx.fillStyle = '#fbf8f1'
  roundedRect(ctx, 430, 958, 560, 30, 15)
  ctx.fill()
  ctx.fillStyle = ink
  roundedRect(ctx, 430, 958, Math.max(30, (560 * input.energy) / 100), 30, 15)
  ctx.fill()

  if (input.options.includeMoment) {
    ctx.fillStyle = '#cdbdf8'
    roundedRect(ctx, 96, 1054, 888, 164, 36)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.font = `700 26px ${body}`
    ctx.fillText('best moment:', 128, 1074)
    const momentText = input.moment.trim() || 'nothing logged. the week still counts.'
    ctx.font = `italic 700 34px ${body}`
    wrapLines(ctx, momentText, 888 - 64)
      .slice(0, 2)
      .forEach((line, index) => ctx.fillText(line, 128, 1116 + index * 42))
  }

  ctx.fillStyle = ink
  ctx.font = `700 24px ${body}`
  ctx.fillStyle = '#6b6760'
  if (input.options.includeName && input.name.trim()) {
    ctx.font = `900 30px ${display}`
    ctx.fillStyle = ink
    ctx.fillText(`— ${input.name.trim().slice(0, 40)}`, 96, 1244)
    ctx.font = `700 24px ${body}`
    ctx.fillStyle = '#6b6760'
    ctx.fillText('plan · do · crash · recover · repeat', 480, 1250)
  } else {
    ctx.fillText('plan · do · crash · recover · repeat', 96, 1250)
  }

  ctx.restore()
  return canvas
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
  const [format, setFormat] = useState<CardFormat>('post')
  const [includeMoment, setIncludeMoment] = useState(true)
  const [includeName, setIncludeName] = useState(true)
  const shareOptions = useMemo<ShareCardOptions>(() => ({ includeMoment, includeName }), [includeMoment, includeName])
  const savedRef = useRef(savedMoment)
  savedRef.current = savedMoment

  useEffect(() => {
    setMomentDraft(savedMoment)
  }, [savedMoment])

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function')
  }, [])

  const quietWeek = metrics.questsCleared === 0 && metrics.focusMinutes === 0 && metrics.habitsDone === 0 && metrics.xpEarned === 0

  const shareText = buildShareText({
    range,
    metrics,
    moment: savedMoment,
    energy: metrics.energy,
    format,
    options: shareOptions,
  })

  const saveMoment = () => {
    if (momentDraft !== savedRef.current) {
      actions.setBestMoment(weekKey, momentDraft)
      notify('saved to your weekly lore.')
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
      await navigator.share({ title: 'THE LORE THIS WEEK — sidequest', text: shareText })
    } catch {
      // User dismissed the share sheet — nothing to do.
    }
  }

  const downloadCard = () => {
    try {
      const canvas = drawLoreCard({
        range,
        metrics,
        moment: savedMoment,
        energy: metrics.energy,
        name: state.answers.name,
        format,
        options: shareOptions,
      })
      const link = document.createElement('a')
      link.href = canvas.toDataURL('image/png')
      link.download = `sidequest-lore-${weekKey}-${format}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      notify(`lore card saved as a ${CARD_FORMATS[format].hint} image.`)
    } catch {
      notify('could not build the image here. copy the text instead.')
    }
  }

  const deltaLabel =
    metrics.questDelta === null ? 'new' : `${metrics.questDelta >= 0 ? '+' : ''}${metrics.questDelta}%`

  const statCards = [
    {
      key: 'quests',
      icon: Flag,
      iconClass: 'text-foreground',
      value: `${metrics.questsCleared}`,
      label: 'quests cleared',
      sr: `${metrics.questsCleared} quests cleared this week`,
    },
    {
      key: 'crashouts',
      icon: Flame,
      iconClass: 'text-coral',
      value: `${metrics.crashoutsAvoided}`,
      label: 'crashouts avoided',
      sr: `${metrics.crashoutsAvoided} rough days that still got something done`,
    },
    {
      key: 'focus',
      icon: Clock,
      iconClass: 'text-foreground',
      value: metrics.lockedInLabel,
      label: 'locked in',
      sr: `${metrics.focusMinutes} minutes locked in this week`,
    },
    {
      key: 'trend',
      icon: TrendingUp,
      iconClass: 'text-foreground',
      value: deltaLabel,
      label: 'from last week',
      sr: metrics.questDelta === null ? 'first week of quests' : `${deltaLabel} quests from last week`,
    },
  ]

  return (
    <div className="sq-rise px-5 pb-6 pt-5">
      <header className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <SparkleDoodle className="mb-1 size-5" />
          <h1 className="sq-display text-[34px] leading-[0.96] sm:text-[38px]">
            THE LORE
            <br />
            THIS WEEK.
          </h1>
          <p className="mt-3 inline-flex items-center rounded-full bg-card px-3 py-1.5 text-[12.5px] font-bold tabular-nums sq-card-shadow">
            {range}
          </p>
        </div>
        <div className="relative mt-1 shrink-0" aria-hidden="true">
          <div className="sq-card-shadow w-[118px] rotate-[5deg] rounded-[14px] border-2 border-card-line bg-card p-2">
            <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-[8px] bg-lavender">
              <Mascot variant="face" className="w-[92px]" />
            </div>
          </div>
          <BoltDoodle className="absolute -right-3 -top-4 h-12 w-8 rotate-12" />
        </div>
      </header>

      <section aria-label="This week's numbers" className="mt-4 grid grid-cols-2 gap-3">
        {statCards.map((stat) => {
          const Icon = stat.icon
          return (
            <div key={stat.key} className="rounded-card bg-paper-tone p-3.5 text-paper-tone-ink">
              <Icon className={cn('size-6', stat.iconClass)} strokeWidth={2.4} aria-hidden="true" />
              <p className="sq-display mt-2 text-[28px] leading-none tabular-nums">{stat.value}</p>
              <p className="mt-1.5 text-[12.5px] font-semibold leading-snug text-muted-foreground">{stat.label}</p>
              <span className="sr-only">{stat.sr}</span>
            </div>
          )
        })}
      </section>

      {quietWeek ? (
        <p className="mt-3 rounded-card bg-card px-3.5 py-3 text-[13px] font-medium leading-relaxed text-muted-foreground">
          quiet week. suspiciously peaceful. finish one tiny quest and this page starts keeping score — gently.
        </p>
      ) : null}

      {/* Main character energy */}
      <section aria-labelledby="mce-title" className="relative mt-3 overflow-hidden rounded-card bg-lime px-4 pb-5 pt-4 text-lime-ink">
        <h2 id="mce-title" className="text-[13px] font-bold tracking-tight">
          main character energy:
        </h2>
        <p className="sq-display mt-1 text-[44px] leading-none tabular-nums">{metrics.energy}%</p>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={metrics.energy}
          aria-label="Main character energy this week"
          className="mt-3 h-4 w-[68%] overflow-hidden rounded-full bg-background p-0.5"
        >
          <div className="h-full rounded-full bg-foreground transition-[width] duration-500" style={{ width: `${metrics.energy}%` }} />
        </div>
        <Mascot variant="crown" className="pointer-events-none absolute -right-1 -top-1 w-[96px]" />
      </section>

      {/* Best moment */}
      <section aria-labelledby="best-moment-title" className="relative mt-6 rounded-[10px] bg-lavender px-4 pb-4 pt-5 text-lavender-ink shadow-[3px_4px_0_rgba(18,18,18,0.14)]">
        <span aria-hidden="true" className="sq-tape absolute -top-2.5 left-6 inline-block -rotate-3 rounded-sm px-4 py-0.5 text-[12px] font-bold">
          best moment:
        </span>
        <span aria-hidden="true" className="absolute right-5 top-0 h-6 w-13 -rotate-6 bg-lavender" />
        <h2 id="best-moment-title" className="sr-only">
          Best moment of the week
        </h2>
        <textarea
          value={momentDraft}
          maxLength={240}
          rows={2}
          onChange={(event) => setMomentDraft(event.target.value)}
          onBlur={saveMoment}
          placeholder="finally finished that pending work."
          aria-label="Best moment of the week"
          className="w-full resize-none bg-transparent text-center text-[19px] font-semibold italic leading-snug text-lavender-ink placeholder:opacity-50"
        />
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.12em] opacity-60">
          tap to edit · saves itself · +{XP_RULES.reflection} XP once a week
        </p>
      </section>

      <button
        type="button"
        onClick={() => {
          saveMoment()
          setPreviewOpen(true)
        }}
        className="mt-5 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
      >
        <ArrowUp className="size-4" strokeWidth={3} aria-hidden="true" />
        post your lore
      </button>
      <p className="mt-2 text-center text-[12px] font-medium text-muted-foreground">
        you preview it first. nothing leaves your device unless you share it.
      </p>

      <Sheet
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="your weekly lore card"
        eyebrow="preview · only you can see this"
        surface="share_preview"
      >
        <div className="mb-3 flex gap-2" role="group" aria-label="Card format">
          {(Object.keys(CARD_FORMATS) as CardFormat[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={format === key}
              onClick={() => setFormat(key)}
              className={cn(
                'min-h-11 flex-1 rounded-full border-2 border-card-line px-2 text-[11.5px] font-bold uppercase tracking-wide transition active:translate-y-px',
                format === key ? 'bg-lime text-lime-ink' : 'bg-card text-foreground hover:bg-muted',
              )}
            >
              {CARD_FORMATS[key].label}
              <span className="block text-[10px] font-semibold opacity-70">{CARD_FORMATS[key].hint}</span>
            </button>
          ))}
        </div>
        <fieldset className="mb-3 flex flex-col gap-2">
          <legend className="sr-only">What to include on the card</legend>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-tile border-2 border-card-line bg-card px-3.5 py-2 text-[12.5px] font-bold text-card-foreground">
            include my best moment
            <input
              type="checkbox"
              checked={includeMoment}
              onChange={(event) => setIncludeMoment(event.target.checked)}
              className="size-5 accent-[#121212]"
            />
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-tile border-2 border-card-line bg-card px-3.5 py-2 text-[12.5px] font-bold text-card-foreground">
            include my display name
            <input
              type="checkbox"
              checked={includeName}
              onChange={(event) => setIncludeName(event.target.checked)}
              className="size-5 accent-[#121212]"
            />
          </label>
        </fieldset>
        <div data-share-card="true" className="rounded-card bg-lavender p-4 text-lavender-ink">
          <div className="flex items-center justify-between">
            <span className="sq-display text-[18px] leading-none">SIDEQUEST</span>
            <span className="rounded-full bg-lavender-ink px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-lavender">
              weekly lore
            </span>
          </div>
          <h3 className="sq-display mt-4 text-[30px] leading-[0.96]">
            THE LORE
            <br />
            THIS WEEK.
          </h3>
          <p className="mt-2 text-[12px] font-bold uppercase tracking-[0.12em] opacity-70">{range}</p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px] font-semibold">
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">quests cleared</dt>
              <dd className="sq-display mt-0.5 text-[22px] tabular-nums">{metrics.questsCleared}</dd>
            </div>
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">crashouts avoided</dt>
              <dd className="sq-display mt-0.5 text-[22px] tabular-nums">{metrics.crashoutsAvoided}</dd>
            </div>
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">locked in</dt>
              <dd className="sq-display mt-0.5 text-[22px] tabular-nums">{metrics.lockedInLabel}</dd>
            </div>
            <div className="rounded-tile bg-lavender-ink/10 px-3 py-2">
              <dt className="opacity-70">main character energy</dt>
              <dd className="sq-display mt-0.5 text-[22px] tabular-nums">{metrics.energy}%</dd>
            </div>
          </dl>
          {includeMoment && savedMoment.trim() ? (
            <p className="mt-3 rounded-tile bg-lavender-ink/10 px-3 py-2.5 text-pretty text-center text-[15px] font-semibold italic leading-snug">
              “{savedMoment.trim()}”
            </p>
          ) : null}
          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              {includeName && state.answers.name ? (
                <p className="sq-display text-[14px] leading-none">— {state.answers.name}</p>
              ) : null}
              <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] opacity-70">plan · do · crash · recover · repeat</p>
            </div>
            <Mascot variant="cheer" className="w-14" />
          </div>
        </div>

        <p className="mt-3 rounded-tile bg-muted px-3 py-2 text-[12px] font-medium leading-snug text-foreground">
          This card only includes the numbers above, plus your best moment and display name if you leave them switched on.
          Your email, notes, money entries, mood and quest titles are never included.
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={downloadCard}
            className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-lime px-4 text-[14px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
          >
            <Download className="size-4" aria-hidden="true" />
            download lore card (png)
          </button>
          <button
            type="button"
            onClick={copyRecap}
            className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-foreground px-4 text-[14px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
          >
            <Copy className="size-4" aria-hidden="true" />
            copy lore text
          </button>
          {canShare ? (
            <button
              type="button"
              onClick={nativeShare}
              className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full border-2 border-card-line bg-card px-4 text-[14px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <Share2 className="size-4" aria-hidden="true" />
              share via device
            </button>
          ) : null}
        </div>
        <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">
          No ad before sharing, ever. Your lore is yours.
        </p>
      </Sheet>
    </div>
  )
}
