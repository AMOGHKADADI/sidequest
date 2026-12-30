'use client'

import { Bookmark, Check, RotateCcw, Timer } from 'lucide-react'

import { DOMAIN_LABELS } from '@/lib/sidequest/library'
import { XP_RULES, useSideQuest, type ResolvedQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { QuestIconView } from './quest-icon'
import { Sheet } from './sheet'

interface QuestDetailSheetProps {
  quest: ResolvedQuest | null
  onClose: () => void
  notify: (message: string) => void
  onStartFocus: (label: string) => void
}

export function QuestDetailSheet({ quest, onClose, notify, onStartFocus }: QuestDetailSheetProps) {
  const { actions } = useSideQuest()
  if (!quest) return null
  const done = quest.status === 'done'

  const complete = () => {
    actions.completeQuest(quest.id)
    notify('you did the thing. iconic.')
    onClose()
  }

  const undo = () => {
    actions.undoQuest(quest.id)
    notify(`un-done. we took the ${XP_RULES.quest} XP back. fair's fair.`)
  }

  const toggleSave = () => {
    actions.toggleSaved(quest.id)
    notify(quest.saved ? 'removed from saved.' : 'saved for later. future-you says thanks.')
  }

  return (
    <Sheet
      open={Boolean(quest)}
      onClose={onClose}
      title={quest.title}
      eyebrow={`${DOMAIN_LABELS[quest.domain]} side quest · ${quest.effort}`}
      surface="dialog"
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-tile bg-sunk text-foreground"
        >
          <QuestIconView icon={quest.icon} />
        </div>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{quest.premise}</p>
      </div>

      {done ? (
        <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-primary-foreground">
          <Check className="size-3.5" aria-hidden="true" />
          completed — {XP_RULES.quest} XP banked
        </p>
      ) : null}

      <h3 className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        how it goes
      </h3>
      <ol className="mt-2 flex flex-col gap-2">
        {quest.steps.map((step, index) => (
          <li key={step} className="flex items-start gap-3 rounded-tile border border-border bg-background px-3 py-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-[10px] font-bold text-background"
            >
              {index + 1}
            </span>
            <span className="text-[13.5px] leading-snug">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">
        Not feeling it today? That&apos;s allowed. Pick a tinier quest — no guilt, no streak shame.
      </p>

      <div className="mt-5 flex flex-col gap-2">
        {done ? (
          <button
            type="button"
            onClick={undo}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-card-line bg-background px-4 text-sm font-bold text-foreground transition hover:bg-muted active:translate-y-px"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            undo completion (reverses the {XP_RULES.quest} XP)
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={complete}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-95 active:translate-y-px"
            >
              <Check className="size-4" aria-hidden="true" />
              mark complete · +{XP_RULES.quest} XP
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onStartFocus(quest.title)
              }}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-card-line bg-background px-4 text-sm font-bold text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <Timer className="size-4" aria-hidden="true" />
              do it in a focus session
            </button>
          </>
        )}
        <button
          type="button"
          onClick={toggleSave}
          aria-pressed={quest.saved}
          className={cn(
            'inline-flex min-h-11 items-center justify-center gap-2 rounded-btn px-4 text-xs font-bold uppercase tracking-wide text-muted-foreground transition hover:bg-muted',
          )}
        >
          <Bookmark className={cn('size-4', quest.saved && 'fill-current')} aria-hidden="true" />
          {quest.saved ? 'saved — tap to remove' : 'save for later'}
        </button>
      </div>
    </Sheet>
  )
}
