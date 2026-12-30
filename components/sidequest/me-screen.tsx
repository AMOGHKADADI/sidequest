'use client'

import { CalendarDays, Check, ChevronRight, NotebookPen, Plus, Settings, Wallet } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import { DOMAIN_LABELS, type QuestDomain } from '@/lib/sidequest/library'
import {
  BADGES,
  XP_RULES,
  computeStreak,
  computeXp,
  domainClears,
  levelProgress,
  useSideQuest,
  type HabitCadence,
} from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Mascot } from './mascot'
import { QuestIconView } from './quest-icon'

const DOMAIN_ORDER: QuestDomain[] = ['study', 'money', 'body', 'creative', 'career', 'irl', 'chaos', 'home']

interface MeScreenProps {
  onOpenSettings: () => void
  onOpenNotes: () => void
  onOpenMoney: () => void
  notify: (message: string) => void
}

export function MeScreen({ onOpenSettings, onOpenNotes, onOpenMoney, notify }: MeScreenProps) {
  const { state, actions } = useSideQuest()
  const [adding, setAdding] = useState<'habit' | 'goal' | null>(null)
  const [habitName, setHabitName] = useState('')
  const [habitCadence, setHabitCadence] = useState<HabitCadence>('daily')
  const [goalTitle, setGoalTitle] = useState('')
  const [goalWhy, setGoalWhy] = useState('')
  const [goalDomain, setGoalDomain] = useState<QuestDomain>('study')
  const [goalMilestones, setGoalMilestones] = useState('')
  const [goalError, setGoalError] = useState('')

  const xp = computeXp(state)
  const progress = levelProgress(xp)
  const streak = computeStreak(state)
  const clears = useMemo(() => domainClears(state), [state])
  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  const monthSpent = useMemo(() => {
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime()
    return state.money
      .filter((entry) => entry.type === 'expense' && new Date(entry.occurredAt).getTime() >= monthStart)
      .reduce((total, entry) => total + entry.amountMinor, 0)
  }, [state.money, today])

  const upcomingEvents = useMemo(
    () =>
      state.events
        .filter((event) => new Date(event.startsAt).getTime() >= Date.now() - 60 * 60 * 1000)
        .slice(0, 5),
    [state.events],
  )

  const submitHabit = (event: FormEvent) => {
    event.preventDefault()
    const name = habitName.trim()
    if (!name) {
      notify('that didn’t save. give the habit a name first.')
      return
    }
    actions.addHabit({ name, cadence: habitCadence })
    setHabitName('')
    setAdding(null)
    notify('habit added. small and repeatable.')
  }

  const submitGoal = (event: FormEvent) => {
    event.preventDefault()
    if (!goalTitle.trim()) {
      setGoalError('that didn’t save. your goal needs a title.')
      return
    }
    setGoalError('')
    actions.addGoal({
      title: goalTitle,
      domain: goalDomain,
      why: goalWhy,
      milestones: goalMilestones.split('\n').slice(0, 8),
    })
    setGoalTitle('')
    setGoalWhy('')
    setGoalMilestones('')
    setAdding(null)
    notify('goal added. milestones earn +15 XP each.')
  }

  return (
    <div className="sq-rise">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-14 shrink-0 items-end justify-center overflow-hidden rounded-full border border-card-line bg-lavender"
          >
            <Mascot className="size-14 translate-y-2" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">profile</p>
            <h1 className="sq-display truncate text-[26px]">{state.profile.name}</h1>
            <p className="truncate text-[12px] font-semibold text-muted-foreground">
              currently: {state.profile.statusLabel || 'unset'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-card-line bg-card text-card-foreground transition hover:bg-muted active:translate-y-px"
        >
          <Settings className="size-4" aria-hidden="true" />
        </button>
      </header>

      <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <section
          aria-labelledby="level-title"
          className="sq-card-shadow rounded-card border border-card-line bg-lavender p-4 text-lavender-ink"
        >
          <p id="level-title" className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-80">
            level {progress.level}
          </p>
          <p className="sq-display mt-1 text-[30px] leading-none tabular-nums">{xp.toLocaleString('en-IN')} XP</p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={progress.needed}
            aria-valuenow={progress.into}
            aria-label={`Progress to level ${progress.level + 1}`}
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-lavender-ink/15"
          >
            <div className="h-full rounded-full bg-lavender-ink" style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="mt-1.5 text-[11.5px] font-semibold opacity-80">
            {progress.needed - progress.into} XP to level {progress.level + 1}
          </p>
        </section>

        <section
          aria-labelledby="streak-title"
          className="sq-card-shadow rounded-card border border-card-line bg-card p-4 text-card-foreground"
        >
          <p id="streak-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            streak
          </p>
          <p className="sq-display mt-1 text-[30px] leading-none tabular-nums">
            {streak} <span className="text-base">day{streak === 1 ? '' : 's'}</span>
          </p>
          <p className="mt-2 text-pretty text-[12px] leading-snug text-muted-foreground">
            {streak === 0
              ? 'no pressure. one tiny quest starts it.'
              : 'any qualifying thing counts: a quest, a habit, a focus session.'}
          </p>
          <p className="mt-1.5 text-[11px] font-semibold text-muted-foreground">
            no paid streak protection. no shame if it resets.
          </p>
        </section>
      </div>

      <section aria-labelledby="domains-title" className="mt-5">
        <h2 id="domains-title" className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          life domains
        </h2>
        <ul className="mt-2 grid grid-cols-4 gap-2">
          {DOMAIN_ORDER.map((domain) => (
            <li
              key={domain}
              className={cn(
                'rounded-tile border border-border p-2.5 text-center',
                clears[domain] > 0 ? 'bg-lavender text-lavender-ink' : 'bg-card text-card-foreground',
              )}
            >
              <p className="truncate text-[10.5px] font-bold opacity-80" title={DOMAIN_LABELS[domain]}>
                {DOMAIN_LABELS[domain]}
              </p>
              <p className="sq-display mt-1 text-xl leading-none tabular-nums">{clears[domain]}</p>
              <p className="sr-only">clears in {DOMAIN_LABELS[domain]}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="badges-title" className="mt-5">
        <h2 id="badges-title" className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          badges
        </h2>
        <ul className="mt-2 grid grid-cols-5 gap-2">
          {BADGES.map((badge) => {
            const earned = badge.earned(state)
            return (
              <li key={badge.id} className="flex flex-col items-center gap-1.5 text-center" title={badge.condition}>
                <span
                  className={cn(
                    'flex size-11 items-center justify-center rounded-full border',
                    earned
                      ? 'border-card-line bg-primary text-primary-foreground'
                      : 'border-dashed border-border bg-card text-muted-foreground',
                  )}
                >
                  <QuestIconView icon={badge.icon} className="size-4" />
                </span>
                <span className="text-[10.5px] font-bold leading-tight text-foreground">{badge.label}</span>
                <span className="sr-only">
                  {earned ? 'earned' : `locked — ${badge.condition}`}
                </span>
                {!earned ? (
                  <span aria-hidden="true" className="text-[9.5px] leading-tight text-muted-foreground">
                    {badge.condition}
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="goals-title" className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="goals-title" className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            goals & milestones
          </h2>
          <button
            type="button"
            onClick={() => setAdding(adding === 'goal' ? null : 'goal')}
            aria-expanded={adding === 'goal'}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-bold text-foreground underline-offset-4 hover:underline"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            add goal
          </button>
        </div>

        {adding === 'goal' ? (
          <form onSubmit={submitGoal} className="mt-2 flex flex-col gap-3 rounded-card border border-card-line bg-card p-4">
            <div>
              <label htmlFor="goal-title" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                goal
              </label>
              <input
                id="goal-title"
                value={goalTitle}
                maxLength={90}
                onChange={(event) => setGoalTitle(event.target.value)}
                placeholder="what are we actually trying to do?"
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="goal-why" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                why (optional)
              </label>
              <input
                id="goal-why"
                value={goalWhy}
                maxLength={140}
                onChange={(event) => setGoalWhy(event.target.value)}
                placeholder="the honest reason"
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="goal-domain" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                domain
              </label>
              <select
                id="goal-domain"
                value={goalDomain}
                onChange={(event) => setGoalDomain(event.target.value as QuestDomain)}
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm"
              >
                {DOMAIN_ORDER.map((domain) => (
                  <option key={domain} value={domain}>
                    {DOMAIN_LABELS[domain]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="goal-milestones" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                milestones (one per line)
              </label>
              <textarea
                id="goal-milestones"
                value={goalMilestones}
                rows={3}
                onChange={(event) => setGoalMilestones(event.target.value)}
                placeholder={'first small milestone\nsecond small milestone'}
                className="mt-1 w-full resize-none rounded-tile border border-border bg-background px-3 py-2.5 text-sm"
              />
            </div>
            {goalError ? (
              <p role="alert" className="text-[12.5px] font-medium text-destructive">
                {goalError}
              </p>
            ) : null}
            <button
              type="submit"
              className="min-h-12 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-95 active:translate-y-px"
            >
              save goal
            </button>
          </form>
        ) : null}

        <div className="mt-2 flex flex-col gap-2">
          {state.goals.length === 0 ? (
            <p className="rounded-tile border border-dashed border-border px-4 py-4 text-center text-[13px] text-muted-foreground">
              no goals yet. a goal is a quest with a bigger arc.
            </p>
          ) : (
            state.goals.map((goal) => {
              const doneCount = goal.milestones.filter((milestone) => milestone.done).length
              return (
                <article key={goal.id} className="sq-card-shadow rounded-card border border-card-line bg-card p-4 text-card-foreground">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="sq-display text-pretty text-[17px]">{goal.title}</h3>
                    <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                      {DOMAIN_LABELS[goal.domain]}
                    </span>
                  </div>
                  {goal.why ? <p className="mt-1 text-[12.5px] leading-snug text-muted-foreground">why: {goal.why}</p> : null}
                  <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    {doneCount}/{goal.milestones.length} milestones · +{XP_RULES.milestone} XP each
                  </p>
                  <ul className="mt-1.5 flex flex-col gap-0.5">
                    {goal.milestones.map((milestone) => (
                      <li key={milestone.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile px-1 transition hover:bg-muted/60">
                          <input
                            type="checkbox"
                            className="peer sr-only"
                            checked={milestone.done}
                            onChange={() => actions.toggleMilestone(goal.id, milestone.id)}
                          />
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-card-line transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground',
                              milestone.done && 'bg-primary text-primary-foreground',
                            )}
                          >
                            {milestone.done ? <Check className="size-3.5" strokeWidth={3} /> : null}
                          </span>
                          <span className={cn('text-[13.5px] font-medium leading-snug', milestone.done && 'line-through opacity-55')}>
                            {milestone.title}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </article>
              )
            })
          )}
        </div>
      </section>

      <section aria-labelledby="habits-title" className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="habits-title" className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            habits
          </h2>
          <button
            type="button"
            onClick={() => setAdding(adding === 'habit' ? null : 'habit')}
            aria-expanded={adding === 'habit'}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-bold text-foreground underline-offset-4 hover:underline"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            add habit
          </button>
        </div>

        {adding === 'habit' ? (
          <form onSubmit={submitHabit} className="mt-2 flex flex-col gap-3 rounded-card border border-card-line bg-card p-4">
            <div>
              <label htmlFor="habit-name" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                habit
              </label>
              <input
                id="habit-name"
                value={habitName}
                maxLength={60}
                onChange={(event) => setHabitName(event.target.value)}
                placeholder="tiny and repeatable, e.g. stretch for 2 minutes"
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="habit-cadence" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                cadence
              </label>
              <select
                id="habit-cadence"
                value={habitCadence}
                onChange={(event) => setHabitCadence(event.target.value as HabitCadence)}
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm"
              >
                <option value="daily">every day</option>
                <option value="weekdays">weekdays</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-12 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:brightness-95 active:translate-y-px"
            >
              save habit
            </button>
          </form>
        ) : null}

        <ul className="mt-2 flex flex-col gap-2">
          {state.habits.length === 0 ? (
            <li className="rounded-tile border border-dashed border-border px-4 py-4 text-center text-[13px] text-muted-foreground">
              no habits yet. pick something so small it feels silly.
            </li>
          ) : (
            state.habits.map((habit) => {
              const doneToday = habit.completions.includes(todayIso)
              return (
                <li key={habit.id}>
                  <label className="sq-card-shadow flex min-h-[56px] cursor-pointer items-center gap-3 rounded-card border border-card-line bg-card px-4 py-2.5 text-card-foreground transition hover:bg-muted/50">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={doneToday}
                      onChange={() => actions.toggleHabitToday(habit.id)}
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-card-line transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground',
                        doneToday && 'bg-primary text-primary-foreground',
                      )}
                    >
                      {doneToday ? <Check className="size-3.5" strokeWidth={3} /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-pretty text-sm font-bold leading-snug', doneToday && 'line-through opacity-60')}>
                        {habit.name}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {habit.cadence === 'daily' ? 'every day' : 'weekdays'} · {habit.completions.length} day
                        {habit.completions.length === 1 ? '' : 's'} done · +{XP_RULES.habit} XP
                      </span>
                    </span>
                  </label>
                </li>
              )
            })
          )}
        </ul>
      </section>

      <section aria-label="Your private spaces" className="mt-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenNotes}
          className="sq-card-shadow flex min-h-[92px] flex-col items-start justify-between rounded-card border border-card-line bg-card p-4 text-left text-card-foreground transition hover:bg-muted/50 active:translate-y-px"
        >
          <span className="flex size-9 items-center justify-center rounded-tile bg-lavender text-lavender-ink">
            <NotebookPen className="size-4" aria-hidden="true" />
          </span>
          <span className="mt-2 flex w-full items-end justify-between gap-2">
            <span>
              <span className="block text-sm font-bold">notes</span>
              <span className="block text-[11px] text-muted-foreground">{state.notes.length} saved · private</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenMoney}
          className="sq-card-shadow flex min-h-[92px] flex-col items-start justify-between rounded-card border border-card-line bg-card p-4 text-left text-card-foreground transition hover:bg-muted/50 active:translate-y-px"
        >
          <span className="flex size-9 items-center justify-center rounded-tile bg-coral text-coral-ink">
            <Wallet className="size-4" aria-hidden="true" />
          </span>
          <span className="mt-2 flex w-full items-end justify-between gap-2">
            <span>
              <span className="block text-sm font-bold">money</span>
              <span className="block text-[11px] text-muted-foreground">
                {new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(monthSpent / 100)} spent this month
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </span>
        </button>
      </section>

      <section aria-labelledby="events-title" className="mt-5">
        <h2 id="events-title" className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          <CalendarDays className="size-3.5" aria-hidden="true" />
          upcoming
        </h2>
        {upcomingEvents.length === 0 ? (
          <p className="mt-2 rounded-tile border border-dashed border-border px-4 py-4 text-center text-[13px] text-muted-foreground">
            nothing on the calendar. suspiciously free. add one from create.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {upcomingEvents.map((event) => {
              const date = new Date(event.startsAt)
              return (
                <li key={event.id} className="flex items-center gap-3 rounded-tile border border-border bg-card px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{event.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} ·{' '}
                      {date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete event ${event.title}`}
                    onClick={() => actions.deleteEvent(event.id)}
                    className="flex min-h-11 shrink-0 items-center rounded-full px-3 text-[11px] font-bold uppercase tracking-wide text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    remove
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
