'use client'

import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import {
  BLOCK_KIND_META,
  COLOR_STYLES,
  WEEKDAY_NARROW,
  blocksOnDate,
  dateToKey,
  formatDayLabel,
  formatLongDate,
  formatMinutes,
  formatShortDate,
  keyToDate,
  monthGridKeys,
  shiftMonth,
  todayKey,
  weekdayOrder,
  type PlannerTask,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { TaskItem } from './task-item'

interface CalendarPanelProps {
  notify: (message: string) => void
  selectedDate: string
  onSelectDate: (dateKey: string) => void
  onOpenTask: (taskId: string) => void
  onNewTask: (defaults?: { dueDate?: string }) => void
  onEditBlock: (blockId: string) => void
  onAddBlock: (defaults?: { date?: string; start?: number; mode?: 'weekly' | 'date' }) => void
}

export function CalendarPanel({
  notify,
  selectedDate,
  onSelectDate,
  onOpenTask,
  onNewTask,
  onEditBlock,
  onAddBlock,
}: CalendarPanelProps) {
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const settings = planner.settings
  const today = todayKey()
  const anchor = keyToDate(selectedDate)
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const grid = monthGridKeys(year, month, settings.weekStartsOn)
  const gridSet = useMemo(() => new Set(grid), [grid])
  const format = settings.timeFormat

  const [dragOverDay, setDragOverDay] = useState<string | null>(null)
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null)
  const chipDrag = useRef<{ taskId: string; pointerId: number; startX: number; startY: number; moved: boolean; overDay: string | null } | null>(null)

  const tasksByDay = useMemo(() => {
    const map = new Map<string, PlannerTask[]>()
    for (const task of planner.tasks) {
      if (!task.dueDate || !gridSet.has(task.dueDate)) continue
      const list = map.get(task.dueDate) ?? []
      list.push(task)
      map.set(task.dueDate, list)
    }
    for (const list of map.values()) {
      list.sort((a, b) => Number(a.done) - Number(b.done) || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99') || a.order - b.order)
    }
    return map
  }, [planner.tasks, gridSet])

  const blocksByDay = useMemo(() => {
    const map = new Map<string, ReturnType<typeof blocksOnDate>>()
    for (const day of grid) {
      const blocks = blocksOnDate(planner, day)
      if (blocks.length > 0) map.set(day, blocks)
    }
    return map
  }, [planner, grid])

  const selectedTasks = tasksByDay.get(selectedDate) ?? planner.tasks.filter((task) => task.dueDate === selectedDate)
  const selectedBlocks = blocksOnDate(planner, selectedDate)
  const selectedEvents = state.events.filter((event) => {
    const date = new Date(event.startsAt)
    return !Number.isNaN(date.getTime()) && dateToKey(date) === selectedDate
  })

  const moveMonth = (delta: number) => {
    const shifted = shiftMonth(year, month, delta)
    onSelectDate(dateToKey(new Date(shifted.year, shifted.month, 1)))
  }

  /* ------------------------- drag tasks between days ------------------------ */

  const onChipPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, taskId: string) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.currentTarget.setPointerCapture(event.pointerId)
    chipDrag.current = { taskId, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false, overDay: null }
  }

  const onChipPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = chipDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return
    drag.moved = true
    setDraggingTaskId(drag.taskId)
    const element = document.elementFromPoint(event.clientX, event.clientY)
    const day = element?.closest('[data-cal-day]')?.getAttribute('data-cal-day') ?? null
    drag.overDay = day
    setDragOverDay(day)
  }

  const onChipPointerUp = (event: ReactPointerEvent<HTMLButtonElement>, taskId: string) => {
    const drag = chipDrag.current
    chipDrag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    setDraggingTaskId(null)
    setDragOverDay(null)
    if (!drag) return
    if (!drag.moved) {
      onOpenTask(taskId)
      return
    }
    if (!drag.overDay) return
    const task = planner.tasks.find((item) => item.id === taskId)
    if (!task || task.dueDate === drag.overDay) return
    actions.movePlannerTaskToDay(taskId, drag.overDay)
    onSelectDate(drag.overDay)
    notify(`moved ${task.title} to ${formatShortDate(drag.overDay)}.`)
  }

  const onChipPointerCancel = () => {
    chipDrag.current = null
    setDraggingTaskId(null)
    setDragOverDay(null)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Month navigation */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="sq-display text-[24px] leading-none">
          {new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long' })}{' '}
          <span className="text-[15px] font-bold text-muted-foreground">{year}</span>
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => moveMonth(-1)}
            className="flex size-9 items-center justify-center rounded-full border-2 border-card-line/15 bg-card transition hover:bg-muted active:translate-y-px"
          >
            <ChevronLeft className="size-4" strokeWidth={2.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(today)}
            className="min-h-9 rounded-full border-2 border-card-line/15 bg-card px-3 text-[12px] font-bold transition hover:bg-muted active:translate-y-px"
          >
            today
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => moveMonth(1)}
            className="flex size-9 items-center justify-center rounded-full border-2 border-card-line/15 bg-card transition hover:bg-muted active:translate-y-px"
          >
            <ChevronRight className="size-4" strokeWidth={2.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Month grid */}
      <div className="sq-card-shadow rounded-card border-2 border-card-line/15 bg-card p-2">
        <div aria-hidden="true" className="mb-1 grid grid-cols-7">
          {weekdayOrder(settings.weekStartsOn).map((day) => (
            <span key={day} className="text-center text-[10px] font-extrabold uppercase tracking-wide text-muted-foreground">
              {WEEKDAY_NARROW[day]}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {grid.map((dayKey) => {
            const date = keyToDate(dayKey)
            const inMonth = date.getMonth() === month
            const isToday = dayKey === today
            const selected = dayKey === selectedDate
            const tasks = tasksByDay.get(dayKey) ?? []
            const activeTasks = tasks.filter((task) => !task.done)
            const blocks = blocksByDay.get(dayKey) ?? []
            const dropTarget = dragOverDay === dayKey
            const dayLabel = `${formatShortDate(dayKey)}: ${activeTasks.length} task${activeTasks.length === 1 ? '' : 's'}, ${blocks.length} block${blocks.length === 1 ? '' : 's'}`
            return (
              <div
                key={dayKey}
                data-cal-day={dayKey}
                onClick={() => onSelectDate(dayKey)}
                className={cn(
                  'flex min-h-[74px] cursor-pointer flex-col gap-0.5 rounded-lg border-2 p-1 transition',
                  selected ? 'border-card-line bg-background' : 'border-transparent hover:border-card-line/20',
                  dropTarget && 'border-dashed border-foreground bg-lime/25',
                  !inMonth && 'opacity-45',
                )}
              >
                <button
                  type="button"
                  aria-label={dayLabel}
                  aria-pressed={selected}
                  onClick={(event) => {
                    event.stopPropagation()
                    onSelectDate(dayKey)
                  }}
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full text-[11.5px] font-extrabold tabular-nums transition',
                    isToday ? 'bg-lime text-lime-ink' : 'hover:bg-muted',
                  )}
                >
                  {date.getDate()}
                </button>

                <div className="flex min-w-0 flex-col gap-0.5">
                  {activeTasks.slice(0, 2).map((task) => {
                    const list = planner.lists.find((item) => item.id === task.listId)
                    const style = COLOR_STYLES[list?.color ?? 'paper']
                    return (
                      <button
                        key={task.id}
                        type="button"
                        aria-label={`Task: ${task.title}. Drag to another day to reschedule.`}
                        onPointerDown={(event) => onChipPointerDown(event, task.id)}
                        onPointerMove={onChipPointerMove}
                        onPointerUp={(event) => onChipPointerUp(event, task.id)}
                        onPointerCancel={onChipPointerCancel}
                        onClick={(event) => {
                          event.stopPropagation()
                          if (event.detail === 0) onOpenTask(task.id)
                        }}
                        style={{ touchAction: 'none' }}
                        className={cn(
                          'flex w-full items-center gap-0.5 truncate rounded-md px-1 py-0.5 text-left text-[9px] font-extrabold leading-tight',
                          style.bg,
                          style.ink,
                          draggingTaskId === task.id && 'opacity-40',
                          task.dueDate < today && 'ring-1 ring-coral',
                        )}
                      >
                        <span className="truncate">{task.title}</span>
                      </button>
                    )
                  })}
                  {activeTasks.length > 2 ? (
                    <span className="px-1 text-[9px] font-bold text-muted-foreground">+{activeTasks.length - 2} more</span>
                  ) : null}
                  {blocks.length > 0 ? (
                    <span className="flex items-center gap-0.5 px-1 pt-0.5" aria-hidden="true">
                      {blocks.slice(0, 4).map((block) => (
                        <span key={block.id} className={cn('size-1.5 rounded-full border border-card-line/30', COLOR_STYLES[block.color].dot)} />
                      ))}
                      {blocks.length > 4 ? <span className="text-[8.5px] font-bold text-muted-foreground">+{blocks.length - 4}</span> : null}
                    </span>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <p className="text-[11.5px] font-semibold text-muted-foreground">
        drag a task chip onto another day to reschedule it · tap a day to see its plan below
      </p>

      {/* Selected day detail */}
      <section aria-labelledby="cal-day-title" className="rounded-card border-2 border-card-line/15 bg-card p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {formatDayLabel(selectedDate, today)}
            </p>
            <h3 id="cal-day-title" className="sq-display text-[20px] leading-tight">
              {formatLongDate(selectedDate)}
            </h3>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNewTask({ dueDate: selectedDate })}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-foreground px-3 text-[12px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
            >
              <Plus className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
              task
            </button>
            <button
              type="button"
              onClick={() => onAddBlock({ date: selectedDate, start: 9 * 60, mode: 'date' })}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border-2 border-card-line bg-card px-3 text-[12px] font-bold transition hover:bg-muted active:translate-y-px"
            >
              <Plus className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
              block
            </button>
          </div>
        </div>

        {selectedTasks.length === 0 && selectedBlocks.length === 0 && selectedEvents.length === 0 ? (
          <p className="mt-3 rounded-tile border-2 border-dashed border-card-line/20 px-3 py-4 text-center text-[12.5px] font-semibold text-muted-foreground">
            nothing planned on this day yet.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            {selectedTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                planner={planner}
                onOpen={() => onOpenTask(task.id)}
                onToggle={() => {
                  actions.togglePlannerTask(task.id)
                  if (!task.done) notify('done. one less thing.')
                }}
              />
            ))}

            {selectedBlocks.length > 0 ? (
              <ul className="flex flex-col gap-1.5" aria-label="Blocks on this day">
                {selectedBlocks.map((block) => (
                  <li key={block.id}>
                    <button
                      type="button"
                      onClick={() => onEditBlock(block.id)}
                      className="flex w-full items-center gap-2.5 overflow-hidden rounded-tile border-2 border-card-line/15 bg-background text-left transition hover:bg-muted/40 active:translate-y-px"
                    >
                      <span aria-hidden="true" className={cn('h-full w-1.5 self-stretch', COLOR_STYLES[block.color].bg)} />
                      <span className="min-w-0 flex-1 py-2">
                        <span className="block truncate text-[13px] font-bold">{block.title}</span>
                        <span className="block text-[11px] font-semibold text-muted-foreground">
                          {formatMinutes(block.start, format)} · {BLOCK_KIND_META[block.kind].label}
                        </span>
                      </span>
                      {block.reminderMinutes >= 0 ? (
                        <span className="shrink-0 pr-2 text-[10.5px] font-bold text-muted-foreground">reminder on</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {selectedEvents.map((event) => {
              const date = new Date(event.startsAt)
              return (
                <div key={event.id} className="flex items-center gap-2.5 rounded-tile border-2 border-card-line/15 bg-background px-3 py-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sky text-sky-ink">
                    <CalendarDays className="size-4" strokeWidth={2.6} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold">{event.title}</span>
                    <span className="block text-[11px] font-semibold text-muted-foreground">
                      event · {formatMinutes(date.getHours() * 60 + date.getMinutes(), format)}
                    </span>
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
