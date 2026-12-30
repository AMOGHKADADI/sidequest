'use client'

import { Bookmark, Check, RotateCcw, Timer, Trash2 } from 'lucide-react'

import { DOMAIN_MAP } from '@/lib/sidequest/library'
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
  const done = quest.done
  const meta = DOMAIN_MAP[quest.domain]

  const complete = () => {
    actions.toggleCompletion(quest.id)
    notify('you did the thing. iconic.')
    onClose()
  }

  const undo = () => {
    actions.toggleCompletion(quest.id)
    notify(`un-done. we took the ${XP_RULES.quest} XP back. fair's fair.`)
  }

  const toggleSave = () => {
    actions.toggleSaved(quest.yours ? quest.id : quest.templateId)
    notify(quest.saved ? 'removed from saved.' : 'saved for later. future-you says thanks.')
  }

  return (
    <Sheet
      open={Boolean(quest)}
      onClose={onClose}
      title={quest.title}
      eyebrow={`${meta.label} side quest · ${quest.effort}`}
      surface="dialog"
    >
      <div className="flex items-start gap-3 rounded-card bg-paper-tone p-4 text-paper-tone-ink">
        <div aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-background">
          <QuestIconView icon={quest.icon} className="size-6" />
        </div>
        <p className="text-pretty text-[14px] font-medium leading-relaxed">{quest.premise}</p>
      </div>

      {done ? (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-lime px-3 py-1.5 text-[12px] font-bold uppercase tracking-wide text-lime-ink">
          <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
          completed — +{XP_RULES.quest} XP banked
        </p>
      ) : null}

      <h3 className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">how it goes</h3>
      <ol className="mt-2 flex flex-col gap-2">
        {quest.steps.map((step, index) => (
          <li key={`${step}-${index}`} className="flex items-start gap-3 rounded-tile border-2 border-border bg-card px-3 py-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-[10px] font-bold text-background"
            >
              {index + 1}
            </span>
            <span className="text-[14px] font-medium leading-snug">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12.5px] leading-snug text-muted-foreground">
        Not feeling it today? That&apos;s allowed. Pick a tinier quest — no guilt, no streak shame.
      </p>

      <div className="mt-5 flex flex-col gap-2">
        {done ? (
          <button
            type="button"
            onClick={undo}
            className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full border-2 border-card-line bg-card px-4 text-[14px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            undo completion (reverses the {XP_RULES.quest} XP)
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={complete}
              className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-lime px-4 text-[14px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
            >
              <Check className="size-4" strokeWidth={3} aria-hidden="true" />
              mark complete · +{XP_RULES.quest} XP
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onStartFocus(quest.title)
              }}
              className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full border-2 border-card-line bg-card px-4 text-[14px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <Timer className="size-4" aria-hidden="true" />
              do it in a 25-min focus session
            </button>
          </>
        )}
        <button
          type="button"
          onClick={toggleSave}
          aria-pressed={quest.saved}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[12px] font-bold uppercase tracking-wide text-muted-foreground transition hover:bg-muted"
        >
          <Bookmark className={cn('size-4', quest.saved && 'fill-current')} aria-hidden="true" />
          {quest.saved ? 'saved — tap to remove' : 'save for later'}
        </button>
        {quest.yours ? (
          <button
            type="button"
            onClick={() => {
              actions.deleteUserQuest(quest.id)
              notify('quest deleted.')
              onClose()
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[12px] font-bold uppercase tracking-wide text-muted-foreground transition hover:bg-destructive/20 hover:text-foreground"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            delete this quest
          </button>
        ) : null}
      </div>
    </Sheet>
  )
}
