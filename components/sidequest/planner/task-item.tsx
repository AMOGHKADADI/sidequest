'use client'

import { Bell, Check, Repeat2 } from 'lucide-react'
import type { ReactNode } from 'react'

import {
  COLOR_STYLES,
  PRIORITY_META,
  RECURRENCE_META,
  formatMinutes,
  formatShortDate,
  todayKey,
  type PlannerState,
  type PlannerTask,
} from '@/lib/sidequest/planner'
import { cn } from '@/lib/utils'

interface TaskItemProps {
  task: PlannerTask
  planner: PlannerState
  onOpen: () => void
  onToggle: () => void
  /** Optional trailing control, e.g. the drag handle. */
  trailing?: ReactNode
  dragging?: boolean
  className?: string
}

export function TaskItem({ task, planner, onOpen, onToggle, trailing, dragging, className }: TaskItemProps) {
  const today = todayKey()
  const category = planner.categories.find((item) => item.id === task.categoryId)
  const subtasksDone = task.subtasks.filter((subtask) => subtask.done).length
  const subtasksTotal = task.subtasks.length
  const overdue = !task.done && task.dueDate !== '' && task.dueDate < today
  const dueToday = !task.done && task.dueDate === today
  const dueLabel = task.dueDate
    ? `${overdue ? 'overdue' : dueToday ? 'today' : formatShortDate(task.dueDate)}${
        task.dueTime ? ` · ${formatMinutes(Number(task.dueTime.slice(0, 2)) * 60 + Number(task.dueTime.slice(3, 5)), planner.settings.timeFormat)}` : ''
      }`
    : ''

  return (
    <div
      data-task-row={task.id}
      className={cn(
        'flex items-start gap-2.5 rounded-tile border-2 bg-card px-3 py-2.5 transition',
        dragging ? 'border-card-line border-dashed opacity-60' : 'border-card-line/15',
        task.done && 'bg-muted/60',
        className,
      )}
    >
      <label className="flex size-9 shrink-0 cursor-pointer items-center justify-center">
        <input type="checkbox" className="peer sr-only" checked={task.done} onChange={onToggle} aria-label={task.done ? `Mark ${task.title} as not done` : `Complete ${task.title}`} />
        <span
          aria-hidden="true"
          className={cn(
            'flex size-[22px] items-center justify-center rounded-md border-[2.5px] border-card-line transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground',
            task.done ? 'bg-foreground text-background' : 'bg-background',
          )}
        >
          {task.done ? <Check className="size-3.5" strokeWidth={3.5} /> : null}
        </span>
      </label>

      <button type="button" onClick={onOpen} className="min-w-0 flex-1 py-1 text-left">
        <span className={cn('block text-pretty text-[14px] font-bold leading-snug', task.done && 'text-muted-foreground line-through decoration-2')}>
          {task.title}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {task.priority !== 'none' ? (
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide', PRIORITY_META[task.priority].chip)}>
              <span aria-hidden="true" className={cn('size-1.5 rounded-full', task.priority === 'high' ? 'bg-coral-ink' : 'bg-foreground/70')} />
              {PRIORITY_META[task.priority].short}
            </span>
          ) : null}
          {category ? (
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold', COLOR_STYLES[category.color].bg, COLOR_STYLES[category.color].ink)}>
              {category.name}
            </span>
          ) : null}
          {dueLabel ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-extrabold',
                overdue ? 'bg-coral text-coral-ink' : dueToday ? 'bg-lime text-lime-ink' : 'bg-muted text-foreground',
              )}
            >
              {dueLabel}
            </span>
          ) : null}
          {task.reminderMinutes >= 0 && !task.done ? (
            <span className="inline-flex items-center text-muted-foreground" title="Reminder set">
              <Bell className="size-3" strokeWidth={2.6} aria-hidden="true" />
              <span className="sr-only">Reminder set</span>
            </span>
          ) : null}
          {task.recurrence !== 'none' ? (
            <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-muted-foreground">
              <Repeat2 className="size-3" strokeWidth={2.6} aria-hidden="true" />
              {RECURRENCE_META[task.recurrence].short}
            </span>
          ) : null}
          {subtasksTotal > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold tabular-nums text-muted-foreground">
              <span aria-hidden="true" className="h-1.5 w-10 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-foreground" style={{ width: `${Math.round((subtasksDone / subtasksTotal) * 100)}%` }} />
              </span>
              {subtasksDone}/{subtasksTotal}
            </span>
          ) : null}
          {task.tags.map((tag) => (
            <span key={tag} className="text-[11px] font-semibold text-muted-foreground">
              #{tag}
            </span>
          ))}
        </span>
      </button>

      {trailing}
    </div>
  )
}
