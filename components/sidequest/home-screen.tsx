'use client'

import { Bell, Check, ChevronRight, Plus, Play, Target } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { localDateKey } from '@/lib/sidequest/plan'
import { blocksOnDate, formatMinutes, plannerProgress } from '@/lib/sidequest/planner'
import {
  buildNudges,
  completedTodayCount,
  resolveArc,
  useSideQuest,
  type Mood,
} from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { SparkleDoodle } from './doodles'
import { Mascot, MoodFace } from './mascot'
import { QuestIconView } from './quest-icon'
import { Sheet } from './sheet'

const MOODS: { id: Mood; label: string }[] = [
  { id: 'low', label: 'running on empty' },
  { id: 'meh', label: 'meh. it is what it is' },
  { id: 'good', label: 'actually good' },
  { id: 'great', label: 'unreasonably great' },
]

const MOOD_NOTES: Record<Mood, string> = {
  low: 'low is information, not a verdict. pick one tiny quest.',
  meh: 'meh is allowed. no notes needed.',
  good: 'okay, we see you.',
  great: 'main character energy. log it.',
}

interface HomeScreenProps {
  onStartFocus: () => void
  onOpenSettings: () => void
  onGoQuests: () => void
  onOpenPlan: () => void
  notify: (message: string) => void
}

export function HomeScreen({ onStartFocus, onOpenSettings, onGoQuests, onOpenPlan, notify }: HomeScreenProps) {
  const { state, actions } = useSideQuest()
  const [nudgesOpen, setNudgesOpen] = useState(false)
  const [addingArc, setAddingArc] = useState(false)
  const [arcText, setArcText] = useState('')

  const now = new Date()
  const todayKey = localDateKey(now)
  const arc = resolveArc(state, now)
  const doneToday = completedTodayCount(state, now)
  const nudges = buildNudges(state, now)
  const mood = state.moods[todayKey] ?? null
  const energy = state.energy[todayKey] ?? null

  const planProgress = plannerProgress(state.planner, todayKey)
  const todaysBlocks = blocksOnDate(state.planner, todayKey)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const nextBlock = todaysBlocks.find((block) => block.start + block.duration > nowMinutes)
  const tasksOnPlate = planProgress.todayRemaining

  const submitArcItem = (event: FormEvent) => {
    event.preventDefault()
    const title = arcText.trim()
    if (!title) return
    actions.addArcExtra(title)
    setArcText('')
    setAddingArc(false)
    notify('added to today’s arc.')
  }

  return (
    <div className="sq-rise px-5 pb-6 pt-5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-end justify-center overflow-hidden rounded-full border-2 border-card-line bg-lime">
            <Mascot variant="face" className="w-10 translate-y-0.5" />
          </span>
          <p className="truncate text-[15px] font-bold">hi, {state.answers.name || 'legend'}</p>
        </div>
        <button
          type="button"
          aria-label={nudges.length > 0 ? `Open reminders, ${nudges.length} new` : 'Open reminders'}
          onClick={() => setNudgesOpen(true)}
          className="relative flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-card-line bg-card text-foreground transition hover:bg-muted active:translate-y-px"
        >
          <Bell className="size-5" strokeWidth={2.2} aria-hidden="true" />
          {nudges.length > 0 ? (
            <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-3 rounded-full border-2 border-card-line bg-coral" />
          ) : null}
        </button>
      </header>

      <section className="mt-4 flex items-start justify-between gap-1" aria-labelledby="home-headline">
        <div className="min-w-0">
          <h1 id="home-headline" className="sq-display max-w-[250px] text-balance text-[36px] leading-[0.99] sm:text-[40px]">
            your life is the <span className="sq-highlight">side quest.</span>
          </h1>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={`Currently ${state.answers.status}. Edit in settings`}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lavender px-3.5 py-1.5 text-[13px] font-bold text-lavender-ink transition hover:brightness-95 active:translate-y-px"
          >
            currently: {state.answers.status || 'trying'}
            <span aria-hidden="true" className="inline-block size-2 rounded-full bg-coral" />
          </button>
        </div>
        <div className="relative shrink-0 pt-1">
          <SparkleDoodle className="absolute -left-5 top-6 size-6 -rotate-12 text-foreground" />
          <SparkleDoodle className="absolute -right-1 top-0 size-4 rotate-12 text-foreground" />
          <Mascot variant="peek" className="w-[104px] sm:w-[116px]" />
        </div>
      </section>

      {/* Today's arc */}
      <section aria-labelledby="arc-title" className="sq-card-shadow mt-5 rounded-card bg-lime p-4 text-lime-ink">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em]">
          <span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full border-2 border-lime-ink">
            <span className="size-1.5 rounded-full bg-lime-ink" />
          </span>
          today&apos;s arc
        </p>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <h2 id="arc-title" className="flex min-w-0 items-center gap-2">
            <Target className="size-7 shrink-0" strokeWidth={2.6} aria-hidden="true" />
            <span className="sq-display text-pretty text-[22px] leading-[0.95] min-[380px]:text-[27px]">{arc.title}</span>
          </h2>
          <button
            type="button"
            onClick={onGoQuests}
            aria-label="Open today’s quests"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-foreground transition hover:brightness-95 active:translate-y-px"
          >
            <ChevronRight className="size-5" strokeWidth={3} aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-3.5 flex flex-col gap-1">
          {arc.items.map((item) => (
            <li key={item.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile px-0.5 py-1 transition hover:bg-lime-ink/5">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={item.done}
                  onChange={() => {
                    actions.toggleCompletion(item.id)
                    if (!item.done) notify('one down. the arc is moving.')
                  }}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-[22px] shrink-0 items-center justify-center rounded-md border-[2.5px] border-lime-ink transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime-ink',
                    item.done && 'bg-lime-ink text-lime',
                  )}
                >
                  {item.done ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
                </span>
                <span className={cn('text-pretty text-[14px] font-bold leading-snug', item.done && 'opacity-55 line-through decoration-2')}>
                  {item.title}
                </span>
              </label>
            </li>
          ))}
        </ul>

        {addingArc ? (
          <form onSubmit={submitArcItem} className="mt-2 flex gap-2">
            <label htmlFor="arc-new" className="sr-only">
              New arc item
            </label>
            <input
              id="arc-new"
              value={arcText}
              autoFocus
              maxLength={80}
              onChange={(event) => setArcText(event.target.value)}
              placeholder="something small enough to finish"
              className="h-11 min-w-0 flex-1 rounded-full border-2 border-lime-ink bg-background px-3.5 text-[14px] font-semibold text-foreground placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              className="min-h-11 rounded-full border-2 border-lime-ink bg-lime-ink px-4 text-[12px] font-bold uppercase tracking-wide text-lime"
            >
              add
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingArc(true)}
            className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[13px] font-bold underline-offset-4 hover:underline"
          >
            <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
            add to today&apos;s arc
          </button>
        )}
      </section>

      {/* Today's plan — compact bridge into the planner */}
      <section aria-labelledby="home-plan-title" className="sq-card-shadow mt-3 rounded-card border-2 border-card-line bg-card p-3.5 text-card-foreground">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground">today&apos;s plan</p>
            <h2 id="home-plan-title" className="mt-0.5 text-[16px] font-extrabold leading-tight">
              {planProgress.todayDone + tasksOnPlate === 0
                ? 'nothing on the list yet.'
                : tasksOnPlate === 0
                  ? 'all clear for today.'
                  : `${planProgress.todayDone} done · ${tasksOnPlate} to go.`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenPlan}
            aria-label="Open your planner"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime text-lime-ink transition hover:brightness-95 active:translate-y-px"
          >
            <ChevronRight className="size-5" strokeWidth={3} aria-hidden="true" />
          </button>
        </div>
        <div aria-hidden="true" className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-muted p-0.5">
          <div className="h-full rounded-full bg-lime transition-[width]" style={{ width: `${Math.max(4, planProgress.todayPercent)}%` }} />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] font-bold">
          <span>
            {planProgress.todayDone + tasksOnPlate === 0 ? 'add a task or a block' : `${planProgress.todayPercent}% of today done`}
          </span>
          <span className="min-w-0 truncate text-muted-foreground">
            {nextBlock
              ? `next: ${formatMinutes(nextBlock.start, state.planner.settings.timeFormat)} · ${nextBlock.title}`
              : todaysBlocks.length > 0
                ? 'blocks done for today'
                : 'no blocks yet today'}
          </span>
        </div>
      </section>

      {/* Mood + energy */}
      <div className="mt-3 grid grid-cols-[1.25fr_1fr] gap-3">
        <section aria-labelledby="mood-title" className="sq-card-shadow rounded-card bg-card p-3.5 text-card-foreground">
          <h2 id="mood-title" className="text-[14px] font-bold tracking-tight">
            Mood Check-in
          </h2>
          <div role="group" aria-label="How are you feeling today?" className="mt-2.5 flex items-center justify-between gap-1">
            {MOODS.map((item) => {
              const active = mood === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => {
                    actions.setMood(item.id)
                    if (!active) notify(MOOD_NOTES[item.id])
                  }}
                  className={cn(
                    'flex size-10 items-center justify-center rounded-full transition active:translate-y-px',
                    active ? 'bg-lime text-lime-ink' : 'text-foreground hover:bg-muted',
                  )}
                >
                  <MoodFace mood={item.id} active={false} className="size-[30px]" />
                </button>
              )
            })}
          </div>
          <p className="mt-2 min-h-[32px] text-pretty text-[12px] font-medium leading-snug text-muted-foreground">
            {mood ? MOODS.find((item) => item.id === mood)?.label : 'tap one. no wrong answer.'}
          </p>
        </section>

        <section aria-labelledby="energy-title" className="sq-card-shadow rounded-card bg-card p-3.5 text-card-foreground">
          <h2 id="energy-title" className="text-[14px] font-bold tracking-tight">
            Energy
          </h2>
          <p className="mt-2 flex items-center gap-1 text-[22px] font-extrabold leading-none tabular-nums">
            <QuestIconView icon="bolt" className="size-5" />
            {energy === null ? '—' : `${energy}%`}
          </p>
          <label className="relative mt-3 block h-5 w-full">
            <span className="sr-only">Energy level today</span>
            <span aria-hidden="true" className="absolute inset-x-0 top-1/2 flex h-4 -translate-y-1/2 items-center rounded-full bg-muted p-0.5">
              <span className="h-full rounded-full bg-lime transition-[width]" style={{ width: `${energy ?? 0}%` }} />
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={energy ?? 50}
              aria-valuetext={energy === null ? 'not set' : `${energy}%`}
              onChange={(event) => actions.setEnergy(Number(event.target.value))}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              style={{ accentColor: 'var(--lime)' }}
            />
          </label>
          <p className="mt-1.5 min-h-[32px] text-[12px] font-medium leading-snug text-muted-foreground">
            {energy === null ? 'slide to log. rough is fine.' : 'logged. rough is fine.'}
          </p>
        </section>
      </div>

      <button
        type="button"
        onClick={onStartFocus}
        className="mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
      >
        <Play className="size-4 fill-current" aria-hidden="true" />
        start a 25 min side quest
      </button>

      <section
        aria-label="Today's wins"
        className={cn('mt-3 flex items-center gap-1 rounded-card bg-lavender px-3 py-3 text-lavender-ink', doneToday > 0 && 'sq-pop')}
      >
        <Mascot variant={doneToday > 0 ? 'cheer' : 'crown'} className="w-[64px] shrink-0" />
        <p className="min-w-0 text-pretty text-[15px] font-bold leading-snug">
          {doneToday === 0
            ? 'nothing yet today. one tiny quest?'
            : `you did ${doneToday} thing${doneToday === 1 ? '' : 's'}. `}
          {doneToday > 0 ? <span className="sq-highlight">we cheered.</span> : null}
        </p>
        <SparkleDoodle className="ml-auto size-6 shrink-0" />
      </section>

      <Sheet open={nudgesOpen} onClose={() => setNudgesOpen(false)} title="your nudges" eyebrow="gentle reminders · only about your own arc" surface="dialog">
        {nudges.length === 0 ? (
          <div className="rounded-card bg-lime p-4 text-lime-ink">
            <p className="sq-display text-[20px] leading-tight">you&apos;re clear.</p>
            <p className="mt-1 text-[13px] font-semibold opacity-80">nothing needs you right now. we only ping when it actually helps.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {nudges.map((nudge) => (
              <li
                key={nudge.id}
                className={cn(
                  'flex items-start gap-3 rounded-card p-3.5',
                  nudge.tone === 'lime' && 'bg-lime text-lime-ink',
                  nudge.tone === 'lavender' && 'bg-lavender text-lavender-ink',
                  nudge.tone === 'coral' && 'bg-coral text-coral-ink',
                )}
              >
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-background/70">
                  <QuestIconView icon={nudge.icon} className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-pretty text-[14px] font-bold leading-snug">{nudge.text}</p>
                  <p className="mt-0.5 text-pretty text-[12.5px] font-medium leading-snug opacity-80">{nudge.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => {
            setNudgesOpen(false)
            onGoQuests()
          }}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-4 text-[14px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
        >
          open today&apos;s quests
          <ChevronRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
        </button>
      </Sheet>
    </div>
  )
}
