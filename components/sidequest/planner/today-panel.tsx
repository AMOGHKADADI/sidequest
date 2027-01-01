'use client'

import { CalendarDays, Check, ChevronRight, Plus, Timer } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import {
  COLOR_STYLES,
  WEEKDAY_NARROW,
  addDaysKey,
  blocksOnDate,
  dateToKey,
  formatDayLabel,
  formatDuration,
  formatLongDate,
  formatMinutes,
  formatShortDate,
  plannerProgress,
  snapMinutes,
  todayKey,
  upcomingDeadlines,
  weekdayOfKey,
  type PlannerView,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { ProgressRing, SectionLabel } from './ui'
import { TaskItem } from './task-item'

interface TodayPanelProps {
  notify: (message: string) => void
  onOpenTask: (taskId: string) => void
  onNewTask: (defaults?: { dueDate?: string }) => void
  onEditBlock: (blockId: string) => void
  onAddBlock: (defaults?: { date?: string; start?: number; mode?: 'weekly' | 'date' }) => void
  onGoView: (view: PlannerView) => void
}

export function TodayPanel({ notify, onOpenTask, onNewTask, onEditBlock, onAddBlock, onGoView }: TodayPanelProps) {
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const now = new Date()
  const today = todayKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const format = planner.settings.timeFormat
  const [quickText, setQuickText] = useState('')
  const [quickNotice, setQuickNotice] = useState('')

  const progress = plannerProgress(planner, today)
  const { overdue, due } = useMemo(() => {
    const result = { overdue: [] as typeof planner.tasks, due: [] as typeof planner.tasks }
    for (const task of planner.tasks) {
      if (task.done || !task.dueDate) continue
      if (task.dueDate < today) result.overdue.push(task)
      else if (task.dueDate === today) result.due.push(task)
    }
    return result
  }, [planner.tasks, today])
  const blocks = blocksOnDate(planner, today).slice().sort((a, b) => a.start - b.start)
  const upcomingTasks = upcomingDeadlines(planner, today, 7)

  const upcomingEvents = useMemo(() => {
    const limit = addDaysKey(today, 7)
    return state.events
      .map((event) => {
        const date = new Date(event.startsAt)
        if (Number.isNaN(date.getTime())) return null
        const day = dateToKey(date)
        if (day < today || day > limit) return null
        return { id: event.id, title: event.title, day, time: `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` }
      })
      .filter((item): item is { id: string; title: string; day: string; time: string } => item !== null)
      .sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time))
  }, [state.events, today])

  const upcoming = useMemo(() => {
    const items: { key: string; kind: 'task' | 'event'; id: string; title: string; day: string; time: string }[] = [
      ...upcomingTasks.map((task) => ({ key: `task:${task.id}`, kind: 'task' as const, id: task.id, title: task.title, day: task.dueDate, time: task.dueTime })),
      ...upcomingEvents.map((event) => ({ key: `event:${event.id}`, kind: 'event' as const, id: event.id, title: event.title, day: event.day, time: event.time })),
    ]
    return items.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time))
  }, [upcomingTasks, upcomingEvents])

  const nextBlock = blocks.find((block) => block.start + block.duration > nowMinutes)

  const submitQuick = (event: FormEvent) => {
    event.preventDefault()
    const targetList = planner.lists[0]
    if (!targetList) return
    const result = actions.quickAddPlannerTask(targetList.id, quickText, today)
    if (!result) {
      setQuickNotice('type a task first.')
      return
    }
    setQuickText('')
    setQuickNotice('')
    const extras = [
      result.priority !== 'none' ? result.priority : '',
      ...result.tags.map((tag) => `#${tag}`),
      result.dueDate && result.dueDate !== today ? formatDayLabel(result.dueDate, today).toLowerCase() : '',
    ].filter(Boolean)
    notify(`added to today${extras.length > 0 ? ` · ${extras.join(' · ')}` : ''}.`)
  }

  const toggleTask = (taskId: string, wasDone: boolean) => {
    actions.togglePlannerTask(taskId)
    if (!wasDone) notify('done. one less thing.')
  }

  const addBlockAt = () => {
    const start = snapMinutes(Math.max(progress.blocksToday > 0 ? nowMinutes + 60 : 9 * 60, planner.settings.startHour * 60), planner.settings.slotMinutes)
    onAddBlock({ date: today, start: Math.min(start, planner.settings.endHour * 60 - 30), mode: 'weekly' })
  }

  const dayLabel = formatLongDate(today)
  const maxBar = Math.max(1, ...progress.week.map((item) => item.count))

  return (
    <div className="flex flex-col gap-5">
      {/* Hero progress card */}
      <section aria-labelledby="today-hero" className="sq-card-shadow rounded-card bg-lime p-4 text-lime-ink">
        <SectionLabel className="text-lime-ink/70">{dayLabel}</SectionLabel>
        <div className="mt-2 flex items-center gap-4">
          <ProgressRing
            percent={progress.todayPercent}
            label={`${progress.todayDone} of ${progress.todayDone + progress.todayRemaining} tasks done today`}
            trackClassName="text-lime-ink/20"
            barClassName="text-lime-ink"
          >
            <span className="sq-display text-[22px] leading-none">{progress.todayPercent}%</span>
          </ProgressRing>
          <div className="min-w-0">
            <h2 id="today-hero" className="sq-display text-balance text-[24px] leading-[0.98]">
              {progress.todayDone + progress.todayRemaining === 0 ? 'a blank page.' : `${progress.todayDone} of ${progress.todayDone + progress.todayRemaining} done.`}
            </h2>
            <p className="mt-1.5 text-[12.5px] font-bold leading-snug opacity-80">
              {progress.todayRemaining > 0
                ? `${progress.todayRemaining} task${progress.todayRemaining === 1 ? '' : 's'} left today.`
                : progress.todayDone > 0
                  ? 'nothing due. keep the streak alive.'
                  : 'add one thing worth doing today.'}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-[12px] font-bold opacity-80">
              <Timer className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
              {progress.blocksToday > 0 ? `${formatDuration(progress.plannedMinutesToday)} planned · ${progress.blocksToday} block${progress.blocksToday === 1 ? '' : 's'}` : 'no timetable blocks today'}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-tile bg-lime-ink/10 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] opacity-75">last 7 days</p>
            <p className="text-[11.5px] font-extrabold tabular-nums">
              {progress.weekDone} task{progress.weekDone === 1 ? '' : 's'} done
            </p>
          </div>
          <div
            role="img"
            aria-label={`Tasks completed in the last seven days: ${progress.week.map((item) => `${formatShortDate(item.day)}: ${item.count}`).join(', ')}`}
            className="mt-2.5 flex items-end justify-between gap-2"
          >
            {progress.week.map((item) => {
              const isToday = item.day === today
              return (
                <div key={item.day} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-12 w-full max-w-[26px] items-end overflow-hidden rounded-lg bg-lime-ink/10">
                    <div
                      className={cn('w-full rounded-lg bg-lime-ink transition-[height]', item.count === 0 && 'opacity-0')}
                      style={{ height: `${Math.max(8, Math.round((item.count / maxBar) * 100))}%` }}
                    />
                  </div>
                  <span className={cn('text-[10.5px] font-extrabold', isToday ? 'underline decoration-2 underline-offset-2' : 'opacity-60')}>
                    {WEEKDAY_NARROW[weekdayOfKey(item.day)]}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Today's tasks */}
      <section aria-labelledby="today-tasks-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="today-tasks-title" className="sq-display text-[22px]">
            today&apos;s tasks
          </h2>
          <button
            type="button"
            onClick={() => onNewTask({ dueDate: today })}
            className="inline-flex min-h-10 items-center gap-1 rounded-full bg-foreground px-3.5 text-[12px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
          >
            <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
            new task
          </button>
        </div>

        <form onSubmit={submitQuick} className="mt-3 flex gap-2" noValidate>
          <label htmlFor="today-quick-add" className="sr-only">
            Quick add a task for today
          </label>
          <input
            id="today-quick-add"
            value={quickText}
            onChange={(event) => {
              setQuickText(event.target.value)
              if (quickNotice) setQuickNotice('')
            }}
            maxLength={140}
            placeholder="quick add for today — try !high #study"
            className="h-11 min-w-0 flex-1 rounded-full border-2 border-card-line bg-card px-4 text-[13.5px] font-semibold text-foreground placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            aria-label="Add task for today"
            className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-card-line bg-lime text-lime-ink transition hover:brightness-95 active:translate-y-px"
          >
            <Plus className="size-5" strokeWidth={3} aria-hidden="true" />
          </button>
        </form>
        {quickNotice ? (
          <p role="alert" className="mt-1.5 text-[12px] font-bold text-coral">
            {quickNotice}
          </p>
        ) : null}

        <div className="mt-3 flex flex-col gap-2">
          {overdue.length > 0 ? (
            <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-coral">
              overdue · {overdue.length}
            </p>
          ) : null}
          {overdue.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              planner={planner}
              onOpen={() => onOpenTask(task.id)}
              onToggle={() => toggleTask(task.id, task.done)}
            />
          ))}
          {due.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              planner={planner}
              onOpen={() => onOpenTask(task.id)}
              onToggle={() => toggleTask(task.id, task.done)}
            />
          ))}
          {overdue.length === 0 && due.length === 0 ? (
            <div className="rounded-card border-2 border-dashed border-card-line/25 bg-card px-4 py-5 text-center">
              <p className="text-[14px] font-bold">nothing due today.</p>
              <p className="mt-1 text-[12.5px] font-medium text-muted-foreground">add one thing that would make today feel like a win.</p>
              <button
                type="button"
                onClick={() => onNewTask({ dueDate: today })}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-[12.5px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
              >
                <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
                add a task for today
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {/* Today's schedule */}
      <section aria-labelledby="today-schedule-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="today-schedule-title" className="sq-display text-[22px]">
            today&apos;s schedule
          </h2>
          <button
            type="button"
            onClick={() => onGoView('timetable')}
            className="inline-flex min-h-10 items-center gap-0.5 rounded-full px-2 text-[12px] font-bold underline-offset-4 hover:underline"
          >
            timetable
            <ChevronRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
          </button>
        </div>

        {blocks.length === 0 ? (
          <div className="mt-3 rounded-card border-2 border-dashed border-card-line/25 bg-card px-4 py-5 text-center">
            <p className="text-[14px] font-bold">no blocks yet today.</p>
            <p className="mt-1 text-[12.5px] font-medium text-muted-foreground">map a study session, a routine or a proper break.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={addBlockAt}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-[12.5px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
              >
                <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
                add a block
              </button>
              <button
                type="button"
                onClick={() => onGoView('timetable')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-card-line bg-card px-4 text-[12.5px] font-bold transition hover:bg-muted active:translate-y-px"
              >
                open timetable
              </button>
            </div>
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {blocks.map((block) => {
              const end = block.start + block.duration
              const current = nowMinutes >= block.start && nowMinutes < end
              const isNext = nextBlock?.id === block.id && !current
              const past = end <= nowMinutes
              return (
                <li key={block.id}>
                  <button
                    type="button"
                    onClick={() => onEditBlock(block.id)}
                    className={cn(
                      'flex w-full items-stretch gap-2.5 overflow-hidden rounded-tile border-2 bg-card text-left transition active:translate-y-px',
                      current ? 'border-card-line' : 'border-card-line/15',
                      past && !current && 'opacity-55',
                    )}
                  >
                    <span aria-hidden="true" className={cn('w-2 shrink-0', COLOR_STYLES[block.color].bg)} />
                    <span className="min-w-0 flex-1 py-2.5">
                      <span className="flex items-center gap-2">
                        <span className="text-[11.5px] font-extrabold tabular-nums text-muted-foreground">
                          {formatMinutes(block.start, format)} – {formatMinutes(Math.min(1439, end), format)}
                        </span>
                        {current ? (
                          <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-lime-ink">now</span>
                        ) : null}
                        {isNext ? (
                          <span className="rounded-full bg-lavender px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-lavender-ink">next</span>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block truncate text-[14px] font-bold">{block.title}</span>
                      {block.note ? <span className="block truncate text-[12px] font-medium text-muted-foreground">{block.note}</span> : null}
                      {current ? (
                        <span aria-hidden="true" className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-lime"
                            style={{ width: `${Math.min(100, Math.max(4, Math.round(((nowMinutes - block.start) / block.duration) * 100)))}%` }}
                          />
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center pr-3 text-[11px] font-bold text-muted-foreground">{formatDuration(block.duration)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Upcoming */}
      <section aria-labelledby="upcoming-title">
        <div className="flex items-center justify-between gap-2">
          <h2 id="upcoming-title" className="sq-display text-[22px]">
            next 7 days
          </h2>
          <button
            type="button"
            onClick={() => onGoView('calendar')}
            className="inline-flex min-h-10 items-center gap-0.5 rounded-full px-2 text-[12px] font-bold underline-offset-4 hover:underline"
          >
            month view
            <ChevronRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
          </button>
        </div>

        {upcoming.length === 0 ? (
          <p className="mt-3 rounded-card border-2 border-dashed border-card-line/25 bg-card px-4 py-4 text-[13px] font-semibold text-muted-foreground">
            nothing due in the next week. add deadlines or events and they&apos;ll show up here.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {upcoming.map((item) => (
              <li key={item.key}>
                {item.kind === 'task' ? (
                  <button
                    type="button"
                    onClick={() => onOpenTask(item.id)}
                    className="flex w-full items-center gap-3 rounded-tile border-2 border-card-line/15 bg-card px-3 py-2.5 text-left transition hover:bg-muted/40 active:translate-y-px"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lavender text-lavender-ink">
                      <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-bold">{item.title}</span>
                      <span className="block text-[11.5px] font-semibold text-muted-foreground">task</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-extrabold">
                      {formatDayLabel(item.day, today)}
                      {item.time ? ` · ${formatMinutes(Number(item.time.slice(0, 2)) * 60 + Number(item.time.slice(3, 5)), format)}` : ''}
                    </span>
                  </button>
                ) : (
                  <div className="flex w-full items-center gap-3 rounded-tile border-2 border-card-line/15 bg-card px-3 py-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky text-sky-ink">
                      <CalendarDays className="size-4" strokeWidth={2.6} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-bold">{item.title}</span>
                      <span className="block text-[11.5px] font-semibold text-muted-foreground">event</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-extrabold">
                      {formatDayLabel(item.day, today)}
                      {item.time && item.time !== '00:00'
                        ? ` · ${formatMinutes(Number(item.time.slice(0, 2)) * 60 + Number(item.time.slice(3, 5)), format)}`
                        : ''}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
