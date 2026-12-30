'use client'

import { ArrowUpRight, Bookmark, Check } from 'lucide-react'

import type { QuestTone } from '@/lib/sidequest/library'
import type { ResolvedQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { QuestIconView } from './quest-icon'

const TONES: Record<QuestTone, { card: string; tile: string; chip: string }> = {
  lavender: {
    card: 'bg-lavender text-lavender-ink',
    tile: 'bg-lavender-ink/10 text-lavender-ink',
    chip: 'border-lavender-ink/40',
  },
  paper: {
    card: 'bg-card text-card-foreground',
    tile: 'bg-sunk text-foreground',
    chip: 'border-foreground/25',
  },
  coral: {
    card: 'bg-coral text-coral-ink',
    tile: 'bg-coral-ink/10 text-coral-ink',
    chip: 'border-coral-ink/40',
  },
}

interface QuestCardProps {
  quest: ResolvedQuest
  onOpen: () => void
  onStart: () => void
  onToggleSave: () => void
}

/** Organic Quest feed card. Sponsored cards are separate components. */
export function QuestCard({ quest, onOpen, onStart, onToggleSave }: QuestCardProps) {
  const tone = TONES[quest.tone]
  const done = quest.status === 'done'

  return (
    <article
      data-quest-card="true"
      data-quest-id={quest.id}
      className={cn(
        'sq-card-shadow flex min-h-[116px] items-stretch gap-3 rounded-card border border-card-line p-3.5 sm:gap-4 sm:p-4',
        tone.card,
      )}
    >
      <div
        aria-hidden="true"
        className={cn('flex size-12 shrink-0 items-center justify-center self-start rounded-tile', tone.tile)}
      >
        <QuestIconView icon={quest.icon} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-1">
          <button type="button" onClick={onOpen} className="min-w-0 rounded-md text-left">
            <h3 className="sq-display line-clamp-2 text-pretty text-[16px] leading-[1.02] sm:text-lg">{quest.title}</h3>
            <p className="mt-1 line-clamp-2 text-pretty text-[12.5px] leading-snug opacity-75">{quest.premise}</p>
          </button>
          <button
            type="button"
            onClick={onToggleSave}
            aria-pressed={quest.saved}
            aria-label={quest.saved ? `Remove "${quest.title}" from saved` : `Save "${quest.title}" for later`}
            className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-foreground/10 active:translate-y-px"
          >
            <Bookmark className={cn('size-[18px]', quest.saved && 'fill-current')} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em]">
            <span className={cn('rounded-full border px-2 py-0.5', tone.chip)}>{quest.effort}</span>
            {quest.yours ? (
              <span className="rounded-full bg-foreground/10 px-2 py-0.5">yours</span>
            ) : null}
            {done ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-2 py-0.5 text-background">
                <Check className="size-3" aria-hidden="true" />
                done
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={done ? onOpen : onStart}
            aria-label={done ? `View completed quest: ${quest.title}` : `Start quest: ${quest.title}`}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-card-line bg-card px-3.5 text-[11px] font-bold uppercase tracking-[0.08em] text-card-foreground transition hover:bg-primary hover:text-primary-foreground active:translate-y-px',
            )}
          >
            {done ? 'view' : 'start'}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  )
}
