'use client'

import { Bookmark, ChevronRight } from 'lucide-react'

import type { QuestTone } from '@/lib/sidequest/library'
import type { ResolvedQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { QuestIconView } from './quest-icon'

const TONES: Record<QuestTone, string> = {
  lavender: 'bg-lavender text-lavender-ink',
  paper: 'bg-card text-card-foreground sq-card-shadow',
  coral: 'bg-coral text-coral-ink',
}

interface QuestCardProps {
  quest: ResolvedQuest
  onOpen: () => void
  onStart: () => void
  onToggleSave: () => void
}

/** Organic Quest Feed card. Sponsored cards are separate components. */
export function QuestCard({ quest, onOpen, onStart, onToggleSave }: QuestCardProps) {
  const done = quest.done

  return (
    <article
      data-quest-card="true"
      data-quest-id={quest.id}
      className={cn('relative flex items-stretch gap-3 rounded-card p-3.5 transition', TONES[quest.tone], done && 'opacity-80')}
    >
      <div aria-hidden="true" className="flex w-[54px] shrink-0 items-center justify-center self-center">
        <QuestIconView icon={quest.icon} className="size-10" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={onOpen} className="pr-6 text-left">
          <h3 className={cn('sq-display line-clamp-2 text-pretty text-[15.5px] leading-[1.08] min-[380px]:text-[17px]', done && 'line-through decoration-2')}>
            {quest.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-pretty text-[13px] font-medium leading-snug opacity-80">{quest.premise}</p>
        </button>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-bold uppercase tracking-[0.1em] opacity-70">
            {quest.yours ? 'yours' : quest.effort}
          </span>
          <button
            type="button"
            onClick={done ? onOpen : onStart}
            aria-label={done ? `View completed quest: ${quest.title}` : `Start quest: ${quest.title}`}
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-0.5 rounded-full border-2 border-card-line px-3 text-[12.5px] font-bold transition active:translate-y-px',
              done ? 'bg-background text-foreground' : 'bg-foreground text-background hover:opacity-90',
            )}
          >
            {done ? 'done' : 'Start'}
            <ChevronRight className="size-4" strokeWidth={3} aria-hidden="true" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleSave}
        aria-pressed={quest.saved}
        aria-label={quest.saved ? `Remove "${quest.title}" from saved` : `Save "${quest.title}" for later`}
        className="absolute right-2.5 top-2.5 flex size-10 items-center justify-center rounded-full transition hover:bg-foreground/10 active:translate-y-px"
      >
        <Bookmark className={cn('size-[19px]', quest.saved && 'fill-current')} strokeWidth={2.2} aria-hidden="true" />
      </button>
    </article>
  )
}
