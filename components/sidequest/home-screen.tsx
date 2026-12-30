'use client'

import { Bell, Check, Play, Plus, Target, Zap } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { completedTodayCount, useSideQuest, type Mood } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Mascot, MoodFace } from './mascot'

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
  notify: (message: string) => void
}

export function HomeScreen({ onStartFocus, onOpenSettings, notify }: HomeScreenProps) {
  const { state, actions } = useSideQuest()
  const [showNotifications, setShowNotifications] = useState(false)
  const [addingArc, setAddingArc] = useState(false)
  const [arcText, setArcText] = useState('')

  const doneToday = completedTodayCount(state)
  const arcDone = state.arc.items.filter((item) => item.done).length
  const selectedMood = MOODS.find((mood) => mood.id === state.mood)
  const energy = state.energy ?? 60

  const submitArcItem = (event: FormEvent) => {
    event.preventDefault()
    const title = arcText.trim()
    if (!title) return
    actions.addArcItem(title)
    setArcText('')
    setAddingArc(false)
    notify('added to today’s arc.')
  }

  return (
    <div className="sq-rise">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-end justify-center overflow-hidden rounded-full border border-card-line bg-lime"
          >
            <Mascot className="size-11 translate-y-1.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">hi, {state.profile.name}</p>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-6 truncate text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground underline-offset-4 hover:underline"
              aria-label={`Currently ${state.profile.statusLabel || 'unset'}. Edit status in settings`}
            >
              currently: {state.profile.statusLabel || 'unset'}
            </button>
          </div>
        </div>
        <button
          type="button"
          aria-label="Notifications"
          aria-expanded={showNotifications}
          onClick={() => setShowNotifications((open) => !open)}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-card-line bg-card text-card-foreground transition hover:bg-muted active:translate-y-px"
        >
          <Bell className="size-4" aria-hidden="true" />
        </button>
      </header>

      {showNotifications ? (
        <p
          role="status"
          className="mt-3 rounded-tile border border-border bg-card px-3.5 py-2.5 text-[12.5px] leading-snug text-muted-foreground"
        >
          nothing new. we only ping you when you ask us to.
        </p>
      ) : null}

      <section className="mt-5 flex items-end justify-between gap-2" aria-labelledby="home-headline">
        <h1 id="home-headline" className="sq-display max-w-[220px] text-pretty text-[34px] sm:max-w-[300px] sm:text-[42px]">
          your life is the <span className="sq-highlight">side quest</span>.
        </h1>
        <Mascot variant="peek" className="w-[88px] shrink-0 sm:w-[112px]" />
      </section>

      <section
        aria-labelledby="arc-title"
        className="sq-card-shadow mt-5 rounded-card border border-card-line bg-lime p-4 text-lime-ink sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em]">today&apos;s arc</p>
          <span className="rounded-full border border-lime-ink/50 px-2 py-0.5 text-[11px] font-bold tabular-nums">
            {arcDone}/{state.arc.items.length} done
          </span>
        </div>

        <div className="mt-1 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="arc-title" className="sq-display text-pretty text-[26px] sm:text-[30px]">
              {state.arc.title}
            </h2>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold">
              <Target className="size-3.5" aria-hidden="true" />
              little quests. one day. no drama.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartFocus}
            aria-label="Start a 25-minute side quest focus timer"
            className="flex size-12 shrink-0 items-center justify-center rounded-full border border-lime-ink bg-lime-ink text-lime transition hover:brightness-125 active:translate-y-px"
          >
            <Play className="size-5" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-4 flex flex-col gap-1">
          {state.arc.items.map((item) => (
            <li key={item.id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-tile px-1 py-1.5 transition hover:bg-lime-ink/5">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={item.done}
                  onChange={() => actions.toggleArcItem(item.id)}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-lime-ink transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime-ink',
                    item.done && 'bg-lime-ink text-lime',
                  )}
                >
                  {item.done ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </span>
                <span
                  className={cn(
                    'text-pretty text-[14px] font-semibold leading-snug',
                    item.done && 'line-through decoration-2 opacity-55',
                  )}
                >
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
              className="h-11 min-w-0 flex-1 rounded-btn border border-lime-ink bg-lime/60 px-3 text-sm font-medium text-lime-ink placeholder:text-lime-ink/60"
            />
            <button
              type="submit"
              className="min-h-11 rounded-btn border border-lime-ink bg-lime-ink px-4 text-xs font-bold uppercase tracking-wide text-lime"
            >
              add
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingArc(true)}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-tile px-1 text-[12.5px] font-bold underline-offset-4 hover:underline"
          >
            <Plus className="size-4" aria-hidden="true" />
            add to today&apos;s arc
          </button>
        )}
      </section>

      {doneToday > 0 ? (
        <section
          aria-label="Today's wins"
          className="sq-pop sq-card-shadow mt-3 flex items-center gap-3 rounded-card border border-card-line bg-lavender p-4 text-lavender-ink"
        >
          <span className="sq-display text-4xl leading-none tabular-nums">{doneToday}</span>
          <div className="min-w-0">
            <p className="text-pretty text-sm font-bold leading-snug">
              {doneToday === 1 ? 'you did a thing. we cheered.' : `you did ${doneToday} things. we cheered.`}
            </p>
            <p className="mt-0.5 text-[12px] leading-snug opacity-80">logged for your weekly lore.</p>
          </div>
        </section>
      ) : null}

      <div className="mt-3 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <section
          aria-labelledby="mood-title"
          className="sq-card-shadow rounded-card border border-card-line bg-card p-4 text-card-foreground"
        >
          <h2 id="mood-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            mood check-in
          </h2>
          <div role="group" aria-label="How are you feeling today?" className="mt-3 flex items-center justify-between gap-1 sm:justify-start sm:gap-2">
            {MOODS.map((mood) => {
              const active = state.mood === mood.id
              return (
                <button
                  key={mood.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={mood.label}
                  title={mood.label}
                  onClick={() => {
                    actions.setMood(mood.id)
                    if (!active) notify(MOOD_NOTES[mood.id])
                  }}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-full border border-card-line transition active:translate-y-px',
                    active ? 'bg-primary text-primary-foreground' : 'bg-background text-foreground hover:bg-muted',
                  )}
                >
                  <MoodFace mood={mood.id} active={active} />
                </button>
              )
            })}
          </div>
          <p className="mt-2 min-h-9 text-pretty text-[12px] leading-snug text-muted-foreground">
            {selectedMood ? `you picked: ${selectedMood.label}.` : 'tap one. no wrong answer.'}
          </p>
        </section>

        <section
          aria-labelledby="energy-title"
          className="sq-card-shadow rounded-card border border-card-line bg-card p-4 text-card-foreground"
        >
          <div className="flex items-center justify-between">
            <h2 id="energy-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              energy
            </h2>
            <Zap className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="sq-display mt-2 text-[30px] leading-none tabular-nums">{energy}%</p>
          <label htmlFor="energy-range" className="sr-only">
            Energy level
          </label>
          <input
            id="energy-range"
            type="range"
            min={0}
            max={100}
            step={5}
            value={energy}
            onChange={(event) => actions.setEnergy(Number(event.target.value))}
            className="mt-3 h-6 w-full cursor-pointer accent-[var(--foreground)]"
          />
          <p className="mt-1 min-h-9 text-[12px] leading-snug text-muted-foreground">
            {state.energy === null ? 'not set today — slide it to log a rough number.' : 'logged. rough is fine.'}
          </p>
        </section>
      </div>

      <button
        type="button"
        onClick={onStartFocus}
        className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-btn bg-foreground px-4 text-sm font-bold text-background transition hover:opacity-90 active:translate-y-px"
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Play className="size-3.5" aria-hidden="true" />
        </span>
        start a 25 min side quest
      </button>
      <p className="mt-2 text-center text-[11.5px] text-muted-foreground">
        focus mode: no ads, no notifications, just the timer.
      </p>
    </div>
  )
}
