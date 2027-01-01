'use client'

import { CalendarDays, ChartColumn, Check, ChevronRight, Flame, Plus, Settings, StickyNote, Trash2, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'

import { DOMAIN_MAP, type DomainId } from '@/lib/sidequest/library'
import { computeArchetype } from '@/lib/sidequest/archetype'
import {
  BADGES,
  XP_RULES,
  collectEvents,
  computeStreak,
  computeXp,
  domainScore,
  lastNDays,
  levelProgress,
  useSideQuest,
  type BadgeDefinition,
  type Goal,
} from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import type { CreateKind } from './create-screen'
import { Mascot } from './mascot'
import { QuestIconView } from './quest-icon'
import { Sheet } from './sheet'

interface MeScreenProps {
  onOpenSettings: () => void
  onOpenCreate: (kind: CreateKind) => void
  onOpenNotes: () => void
  onOpenMoney: () => void
  onOpenEvents: () => void
  onOpenRecap: () => void
  notify: (message: string) => void
}

export function MeScreen({ onOpenSettings, onOpenCreate, onOpenNotes, onOpenMoney, onOpenEvents, onOpenRecap, notify }: MeScreenProps) {
  const { state, actions } = useSideQuest()
  const [domainOpen, setDomainOpen] = useState<DomainId | null>(null)
  const [badgesOpen, setBadgesOpen] = useState(false)
  const [streakOpen, setStreakOpen] = useState(false)

  const now = useMemo(() => new Date(), [])
  const todayKey = lastNDays(now, 1)[0]
  const xp = useMemo(() => computeXp(state), [state])
  const progress = levelProgress(xp)
  const streak = useMemo(() => computeStreak(state, now), [state, now])
  const domains = state.answers.domains.length > 0 ? state.answers.domains : (['study'] as DomainId[])
  const scores = useMemo(
    () => Object.fromEntries(domains.map((domain) => [domain, domainScore(state, domain, now)])) as Record<DomainId, number>,
    [domains, state, now],
  )
  const earnedBadges = BADGES.filter((badge) => badge.earned(state, now)).length
  const archetype = useMemo(() => computeArchetype(state.answers), [state.answers])

  const totalMilestones = state.goals.reduce((total, goal) => total + goal.milestones.length, 0)
  const doneMilestones = state.goals.reduce((total, goal) => total + goal.milestones.filter((ms) => ms.done).length, 0)
  const checklistPercent = totalMilestones === 0 ? 0 : Math.round((doneMilestones / totalMilestones) * 100)

  const activeDays = useMemo(() => new Set(collectEvents(state).map((event) => event.day)), [state])
  const recentDays = useMemo(() => {
    const days = lastNDays(now, 14).reverse()
    return days.map((day) => {
      const date = new Date(`${day}T12:00:00`)
      return { day, active: activeDays.has(day), today: day === todayKey, label: date.toLocaleDateString('en-GB', { weekday: 'narrow' }) }
    })
  }, [activeDays, now, todayKey])

  const activeDomain = domainOpen ? DOMAIN_MAP[domainOpen] : null
  const activeDomainGoals = domainOpen ? state.goals.filter((goal) => goal.domain === domainOpen) : []

  return (
    <div className="sq-rise px-5 pb-6 pt-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden="true" className="flex size-[76px] shrink-0 items-end justify-center overflow-hidden rounded-full border-2 border-card-line bg-lime">
            <Mascot variant="face" className="w-[68px] translate-y-1" />
          </span>
          <div className="min-w-0 pt-0.5">
            <h1 className="sq-display truncate text-[28px] leading-none">{state.answers.name || 'legend'}</h1>
            <p className="mt-1.5 inline-block -rotate-1 rounded-md bg-lime px-1.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-lime-ink">
              side character no more
            </p>
            <div className="mt-2">
              <p className="text-[12px] font-bold tabular-nums">
                Lv. {progress.level} <span className="mx-0.5 opacity-40">•</span> {xp.toLocaleString('en-IN')} XP
              </p>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progress.needed}
                aria-valuenow={progress.into}
                aria-label={`Progress to level ${progress.level + 1}`}
                className="mt-1 h-3 w-full max-w-[168px] overflow-hidden rounded-full bg-foreground p-0.5"
              >
                <div className="h-full rounded-full bg-lime" style={{ width: `${Math.max(4, progress.percent)}%` }} />
              </div>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-card active:translate-y-px"
        >
          <Settings className="size-6" strokeWidth={2.4} aria-hidden="true" />
        </button>
      </header>

      {/* 2027 archetype — private, explainable, dismissible */}
      {!state.archetypeOptOut ? (
        <section
          aria-labelledby="archetype-title"
          className="sq-card-shadow mt-4 rounded-card border-2 border-card-line bg-lavender px-4 py-3.5 text-lavender-ink"
        >
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] opacity-70">
            your 2027 archetype · private
          </p>
          <h2 id="archetype-title" className="sq-display mt-1 text-[24px] leading-none">
            {archetype.name}
          </h2>
          <p className="mt-1.5 text-[13px] font-semibold leading-snug opacity-90">{archetype.explanation}</p>
          <button
            type="button"
            onClick={() => {
              actions.setArchetypeOptOut(true)
              notify('hidden. your plan stays yours.')
            }}
            className="mt-2.5 min-h-10 rounded-full border-2 border-lavender-ink/50 px-3.5 text-[11.5px] font-bold uppercase tracking-wide"
          >
            {"that's not me — hide this"}
          </button>
        </section>
      ) : null}

      {/* Streak */}
      <button
        type="button"
        onClick={() => setStreakOpen(true)}
        className="sq-card-shadow mt-4 flex w-full items-center gap-3 rounded-card border-2 border-card-line bg-card px-4 py-3.5 text-left transition hover:bg-muted/40 active:translate-y-px"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-coral text-coral-ink">
          <Flame className="size-6" strokeWidth={2.4} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-extrabold leading-tight">
            {streak} day{streak === 1 ? '' : 's'} streak
          </span>
          <span className="block text-[12.5px] font-medium text-muted-foreground">keep the arc alive.</span>
        </span>
        <ChevronRight className="size-5 shrink-0" strokeWidth={2.6} aria-hidden="true" />
      </button>

      {/* Life domains */}
      <section aria-labelledby="domains-title" className="mt-5">
        <div className="flex items-center gap-2">
          <h2 id="domains-title" className="text-[16px] font-extrabold tracking-tight">
            My Life Domains
          </h2>
          <span aria-hidden="true" className="flex gap-0.5">
            <span className="h-3 w-[2.5px] rotate-[-24deg] rounded-full bg-foreground" />
            <span className="h-4 w-[2.5px] rotate-[10deg] rounded-full bg-foreground" />
            <span className="h-2.5 w-[2.5px] rotate-[32deg] rounded-full bg-foreground" />
          </span>
        </div>
        <ul className="mt-3 grid grid-cols-3 gap-2.5">
          {domains.map((domain, index) => {
            const meta = DOMAIN_MAP[domain]
            return (
              <li key={domain}>
                <button
                  type="button"
                  onClick={() => setDomainOpen(domain)}
                  className={cn(
                    'flex min-h-[96px] w-full flex-col items-start justify-between rounded-tile p-3 text-left transition active:translate-y-px',
                    index % 2 === 0 ? 'bg-lavender text-lavender-ink' : 'bg-card text-card-foreground sq-card-shadow',
                  )}
                >
                  <QuestIconView icon={meta.icon} className="size-6" />
                  <span>
                    <span className="block text-[13.5px] font-extrabold leading-tight">{meta.label}</span>
                    <span className="block text-[13px] font-bold tabular-nums opacity-80">{scores[domain]}%</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Badges */}
      <section aria-labelledby="badges-title" className="mt-5">
        <div className="flex items-center justify-between">
          <h2 id="badges-title" className="text-[16px] font-extrabold tracking-tight">
            My Badges
          </h2>
          <button
            type="button"
            onClick={() => setBadgesOpen(true)}
            className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-bold text-foreground underline-offset-4 hover:underline"
          >
            View All
            <span aria-hidden="true">→</span>
          </button>
        </div>
        <ul className="mt-3 grid grid-cols-5 gap-2">
          {BADGES.slice(0, 5).map((badge, index) => {
            const earned = badge.earned(state, now)
            return (
              <li key={badge.id} className="flex flex-col items-center gap-1 text-center" title={badge.condition}>
                <span
                  className={cn(
                    'flex size-[52px] items-center justify-center rounded-2xl transition',
                    earned ? (index % 2 === 0 ? 'bg-lavender text-lavender-ink' : 'bg-card text-card-foreground sq-card-shadow') : 'bg-muted text-muted-foreground opacity-55',
                  )}
                >
                  <QuestIconView icon={badge.icon} className="size-6" />
                </span>
                <span className={cn('text-[10.5px] font-bold leading-[1.15]', !earned && 'text-muted-foreground')}>
                  {badge.label}
                  {badge.tag ? <span className="block opacity-70">{badge.tag}</span> : null}
                </span>
                <span className="sr-only">{earned ? 'earned' : `locked — ${badge.condition}`}</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-[11.5px] font-medium text-muted-foreground">
          {earnedBadges} of {BADGES.length} earned. badges are just receipts — never a paywall.
        </p>
      </section>

      {/* 2027 checklist */}
      <section aria-labelledby="checklist-title" className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <h2 id="checklist-title" className="text-[16px] font-extrabold tracking-tight">
            My 2027 Checklist
          </h2>
          <span className="rounded-full bg-lime px-2.5 py-1 text-[11.5px] font-extrabold tabular-nums text-lime-ink">
            {doneMilestones}/{totalMilestones} · {checklistPercent}%
          </span>
        </div>
        <p className="mt-1 text-[12.5px] font-medium leading-snug text-muted-foreground">
          “I have done what I decided for 2027.” Tick them as you actually do them — each one is +{XP_RULES.milestone} XP.
        </p>
        <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-muted p-0.5" aria-hidden="true">
          <div className="h-full rounded-full bg-lavender" style={{ width: `${Math.max(3, checklistPercent)}%` }} />
        </div>

        <ul className="mt-3 flex flex-col gap-2.5">
          {state.goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onToggle={actions.toggleMilestone} onDelete={goal.source === 'user' ? actions.deleteGoal : undefined} />
          ))}
        </ul>

        <button
          type="button"
          onClick={() => onOpenCreate('goal')}
          className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full border-2 border-dashed border-card-line bg-card px-4 text-[13px] font-bold transition hover:bg-muted active:translate-y-px"
        >
          <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
          add your own goal for 2027
        </button>
      </section>

      {/* Habits */}
      <section aria-labelledby="habits-title" className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <h2 id="habits-title" className="text-[16px] font-extrabold tracking-tight">
            Daily Habits
          </h2>
          <span className="text-[11.5px] font-semibold text-muted-foreground">cheap dopamine, real streaks</span>
        </div>
        {state.habits.length === 0 ? (
          <p className="mt-2 rounded-tile border-2 border-dashed border-border bg-card px-4 py-4 text-center text-[13px] font-medium text-muted-foreground">
            no habits yet. pick something so small it feels silly.
          </p>
        ) : (
          <ul className="mt-2.5 flex flex-col gap-2">
            {state.habits.map((habit) => {
              const doneToday = habit.completions.includes(todayKey)
              const habitStreak = (() => {
                let count = 0
                for (const day of lastNDays(now, 365)) {
                  if (habit.completions.includes(day)) count += 1
                  else if (day !== todayKey) break
                }
                return count
              })()
              return (
                <li key={habit.id}>
                  <div className="flex items-center gap-3 rounded-tile border-2 border-card-line bg-card px-3.5 py-2.5">
                    <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                      <input type="checkbox" className="peer sr-only" checked={doneToday} onChange={() => actions.toggleHabitToday(habit.id)} />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-card-line transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2',
                          doneToday && 'bg-lime text-lime-ink',
                        )}
                      >
                        {doneToday ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className={cn('block truncate text-[14px] font-bold', doneToday && 'line-through opacity-60')}>{habit.name}</span>
                        <span className="block text-[11.5px] font-semibold text-muted-foreground">
                          {habit.cadence === 'daily' ? 'every day' : 'weekdays'} · {habitStreak} day streak
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        actions.deleteHabit(habit.id)
                        notify('habit removed.')
                      }}
                      aria-label={`Delete habit: ${habit.name}`}
                      className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <button
          type="button"
          onClick={() => onOpenCreate('habit')}
          className="mt-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[13px] font-bold underline-offset-4 hover:underline"
        >
          <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
          add a habit
        </button>
      </section>

      {/* Library shortcuts */}
      <section aria-label="Your library" className="mt-5 grid grid-cols-2 gap-2.5">
        <LibraryButton icon={<StickyNote className="size-5" aria-hidden="true" />} label="Notes" count={state.notes.length} onClick={onOpenNotes} />
        <LibraryButton icon={<Wallet className="size-5" aria-hidden="true" />} label="Money" count={state.money.length} onClick={onOpenMoney} />
        <LibraryButton icon={<CalendarDays className="size-5" aria-hidden="true" />} label="Events" count={state.events.length} onClick={onOpenEvents} />
        <LibraryButton
          icon={<ChartColumn className="size-5" aria-hidden="true" />}
          label="Recap"
          count={Object.keys(state.recapBestMoments).length}
          onClick={onOpenRecap}
        />
      </section>

      {/* Domain sheet */}
      <Sheet
        open={Boolean(domainOpen)}
        onClose={() => setDomainOpen(null)}
        title={activeDomain ? activeDomain.label : ''}
        eyebrow={domainOpen ? `life domain · ${scores[domainOpen]}%` : undefined}
        surface="dialog"
      >
        {domainOpen && activeDomain ? (
          <>
            <div className="rounded-card bg-lavender p-4 text-lavender-ink">
              <div className="flex items-center gap-3">
                <span className="flex size-12 items-center justify-center rounded-full bg-background">
                  <QuestIconView icon={activeDomain.icon} className="size-6" />
                </span>
                <div>
                  <p className="sq-display text-[34px] leading-none tabular-nums">{scores[domainOpen]}%</p>
                  <p className="mt-1 text-[12.5px] font-semibold opacity-75">{activeDomain.blurb}</p>
                </div>
              </div>
              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-background p-0.5">
                <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.max(3, scores[domainOpen])}%` }} />
              </div>
              <p className="mt-2 text-[12px] font-medium leading-snug opacity-75">
                half your 2027 checklist, half showing up in the last 7 days. both count.
              </p>
            </div>

            <h3 className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              your {activeDomain.label.toLowerCase()} checklist
            </h3>
            {activeDomainGoals.length === 0 ? (
              <p className="mt-2 rounded-tile border-2 border-dashed border-border bg-card px-4 py-4 text-center text-[13px] text-muted-foreground">
                no goals in this domain yet. add one from your checklist.
              </p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2.5">
                {activeDomainGoals.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} onToggle={actions.toggleMilestone} onDelete={goal.source === 'user' ? actions.deleteGoal : undefined} />
                ))}
              </ul>
            )}
          </>
        ) : null}
      </Sheet>

      {/* Badges sheet */}
      <Sheet open={badgesOpen} onClose={() => setBadgesOpen(false)} title="all badges" eyebrow={`${earnedBadges} of ${BADGES.length} earned`} surface="dialog">
        <ul className="flex flex-col gap-2.5">
          {BADGES.map((badge: BadgeDefinition) => {
            const earned = badge.earned(state, now)
            return (
              <li key={badge.id} className={cn('flex items-center gap-3 rounded-tile p-3.5', earned ? 'bg-lavender text-lavender-ink' : 'bg-muted text-muted-foreground')}>
                <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl', earned ? 'bg-background' : 'bg-card opacity-70')}>
                  <QuestIconView icon={badge.icon} className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-extrabold">
                    {badge.label} {badge.tag}
                  </p>
                  <p className="text-[12.5px] font-medium opacity-80">{badge.condition}</p>
                </div>
                <span className="shrink-0 rounded-full bg-background px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.1em]">
                  {earned ? 'earned' : 'locked'}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-[12px] leading-snug text-muted-foreground">
          Badges are receipts for things you actually did. No purchases, no streak insurance, no fake trophies.
        </p>
      </Sheet>

      {/* Streak sheet */}
      <Sheet open={streakOpen} onClose={() => setStreakOpen(false)} title={`${streak} day streak`} eyebrow="any one thing keeps it alive" surface="dialog">
        <div className="rounded-card bg-lime p-4 text-lime-ink">
          <div className="flex items-center gap-2">
            <Flame className="size-6" strokeWidth={2.4} aria-hidden="true" />
            <p className="sq-display text-[22px] leading-none">keep the arc alive.</p>
          </div>
          <ul className="mt-4 grid grid-cols-7 gap-2">
            {recentDays.map((day) => (
              <li key={day.day} className="flex flex-col items-center gap-1">
                <span
                  title={day.day}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full border-2 border-lime-ink text-[11px] font-extrabold',
                    day.active ? 'bg-lime-ink text-lime' : 'bg-background/60 text-lime-ink/50',
                    day.today && 'ring-2 ring-lime-ink ring-offset-2 ring-offset-lime',
                  )}
                >
                  {day.active ? <Check className="size-3.5" strokeWidth={3.5} aria-hidden="true" /> : null}
                  <span className="sr-only">{day.day}</span>
                </span>
                <span className="text-[10px] font-bold uppercase opacity-60">{day.label}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          A daily quest, your own quest, a habit, a focus session or a 2027 milestone — any one of them keeps the streak.
          Life happens and it resets; <span className="font-bold text-foreground">no paid streak protection, ever</span>. Just start again tonight.
        </p>
      </Sheet>

      <div className="h-2" />
    </div>
  )
}

function GoalCard({
  goal,
  onToggle,
  onDelete,
}: {
  goal: Goal
  onToggle: (goalId: string, milestoneId: string) => void
  onDelete?: (goalId: string) => void
}) {
  const meta = DOMAIN_MAP[goal.domain]
  const done = goal.milestones.filter((ms) => ms.done).length
  return (
    <li>
      <article className="sq-card-shadow rounded-card bg-card p-3.5 text-card-foreground">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-muted-foreground">
              {meta.label} {goal.pinned ? '· pinned from your words' : goal.source === 'user' ? '· yours' : ''}
            </p>
            <h3 className="sq-display mt-1 text-pretty text-[17px] leading-[1.05]">{goal.title}</h3>
            {goal.why ? <p className="mt-1 text-[12.5px] font-medium leading-snug text-muted-foreground">{goal.why}</p> : null}
          </div>
          <span className="shrink-0 rounded-full bg-lavender px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-lavender-ink">
            {done}/{goal.milestones.length}
          </span>
        </div>
        <ul className="mt-2 flex flex-col">
          {goal.milestones.map((milestone) => (
            <li key={milestone.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-tile px-0.5 transition hover:bg-muted/60">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={milestone.done}
                  onChange={() => onToggle(goal.id, milestone.id)}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-[21px] shrink-0 items-center justify-center rounded-md border-2 border-card-line transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2',
                    milestone.done && 'bg-lime text-lime-ink',
                  )}
                >
                  {milestone.done ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
                </span>
                <span className={cn('text-[13.5px] font-semibold leading-snug', milestone.done && 'line-through opacity-55')}>{milestone.title}</span>
              </label>
            </li>
          ))}
        </ul>
        {onDelete ? (
          <button
            type="button"
            onClick={() => onDelete(goal.id)}
            className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-full px-1 text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground transition hover:text-foreground"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            delete goal
          </button>
        ) : null}
      </article>
    </li>
  )
}

function LibraryButton({ icon, label, count, onClick }: { icon: React.ReactNode; label: string; count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="sq-card-shadow flex min-h-[74px] flex-col items-start justify-between rounded-tile bg-card p-3 text-left text-card-foreground transition hover:bg-muted/50 active:translate-y-px"
    >
      <span className="flex w-full items-center justify-between">
        {icon}
        <span className="rounded-full bg-lavender px-2 text-[11px] font-extrabold tabular-nums">{count}</span>
      </span>
      <span className="text-[13.5px] font-extrabold">{label}</span>
    </button>
  )
}
