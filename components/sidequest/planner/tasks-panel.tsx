'use client'

import { Check, ChevronDown, ChevronUp, GripVertical, Plus, Settings2 } from 'lucide-react'
import { useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'

import {
  COLOR_STYLES,
  formatDayLabel,
  tasksForList,
  todayKey,
  type QuickAddResult,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { TaskItem } from './task-item'

interface TasksPanelProps {
  notify: (message: string) => void
  selectedListId: string
  onSelectList: (id: string) => void
  onOpenTask: (taskId: string) => void
  onNewTask: (defaults?: { listId?: string }) => void
  onOpenCustomize: () => void
}

export function TasksPanel({ notify, selectedListId, onSelectList, onOpenTask, onNewTask, onOpenCustomize }: TasksPanelProps) {
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const today = todayKey()
  const list = planner.lists.find((item) => item.id === selectedListId) ?? planner.lists[0]
  const { active, done } = tasksForList(planner, list.id)

  const [quickText, setQuickText] = useState('')
  const [quickError, setQuickError] = useState('')
  const [doneOpen, setDoneOpen] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const handles = useRef(new Map<string, HTMLButtonElement | null>())
  const dragRef = useRef<string | null>(null)

  const taskIdAtPoint = (clientX: number, clientY: number): string | null => {
    const element = document.elementFromPoint(clientX, clientY)
    return element?.closest('[data-task-row]')?.getAttribute('data-task-row') ?? null
  }

  const describe = (result: QuickAddResult) => {
    const bits: string[] = []
    if (result.priority !== 'none') bits.push(`${result.priority} priority`)
    if (result.dueDate) bits.push(`due ${formatDayLabel(result.dueDate, today).toLowerCase()}`)
    for (const tag of result.tags) bits.push(`#${tag}`)
    return `added${bits.length > 0 ? ` · ${bits.join(' · ')}` : ''}.`
  }

  const submitQuick = (event: FormEvent) => {
    event.preventDefault()
    const text = quickText.trim()
    if (!text) {
      setQuickError('type a task first — try "read chapter 4 !high #study @tomorrow".')
      return
    }
    const result = actions.quickAddPlannerTask(list.id, text)
    if (!result) {
      setQuickError('that needs a title. tags and dates alone are not a task.')
      return
    }
    setQuickText('')
    setQuickError('')
    notify(describe(result))
  }

  const moveTaskTo = (taskId: string, targetId: string) => {
    const ids = active.map((task) => task.id)
    const from = ids.indexOf(taskId)
    const to = ids.indexOf(targetId)
    if (from < 0 || to < 0 || from === to) return
    ids.splice(from, 1)
    ids.splice(to, 0, taskId)
    actions.reorderPlannerTasks(list.id, ids)
    setAnnounce(`moved ${active[from]?.title ?? 'task'} to position ${to + 1} of ${ids.length}.`)
  }

  const startDrag = (event: PointerEvent<HTMLButtonElement>, taskId: string) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = taskId
    setDragId(taskId)
    setDragOverId(null)
  }

  const onDragMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return
    const targetId = taskIdAtPoint(event.clientX, event.clientY)
    setDragOverId(targetId && targetId !== dragRef.current ? targetId : null)
  }

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const draggedId = dragRef.current
    dragRef.current = null
    const targetId = event.type === 'pointercancel' ? null : taskIdAtPoint(event.clientX, event.clientY)
    setDragId(null)
    setDragOverId(null)
    if (draggedId && targetId && targetId !== draggedId) moveTaskTo(draggedId, targetId)
  }

  const onHandleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, taskId: string) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const ids = active.map((task) => task.id)
    const index = ids.indexOf(taskId)
    const swap = event.key === 'ArrowUp' ? index - 1 : index + 1
    if (index < 0 || swap < 0 || swap >= ids.length) return
    const [item] = ids.splice(index, 1)
    ids.splice(swap, 0, item)
    actions.reorderPlannerTasks(list.id, ids)
    setAnnounce(`moved ${active.find((task) => task.id === taskId)?.title ?? 'task'} to position ${swap + 1} of ${ids.length}.`)
    window.requestAnimationFrame(() => handles.current.get(taskId)?.focus())
  }

  const toggleTask = (taskId: string, wasDone: boolean) => {
    actions.togglePlannerTask(taskId)
    if (!wasDone) notify('done. one less thing.')
  }

  return (
    <div className="flex flex-col gap-4">
      {/* List switcher */}
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sq-no-scrollbar" role="tablist" aria-label="Task lists">
        {planner.lists.map((item) => {
          const isActive = item.id === list.id
          const openCount = planner.tasks.filter((task) => task.listId === item.id && !task.done).length
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectList(item.id)}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border-2 px-3.5 text-[13px] font-bold transition active:translate-y-px',
                isActive ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
              )}
            >
              <span aria-hidden="true" className={cn('size-2.5 rounded-full border border-card-line/40', COLOR_STYLES[item.color].dot)} />
              {item.name}
              <span className={cn('rounded-full px-1.5 text-[11px] font-extrabold tabular-nums', isActive ? 'bg-background/20' : 'bg-muted')}>{openCount}</span>
            </button>
          )
        })}
        <button
          type="button"
          onClick={onOpenCustomize}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border-2 border-dashed border-card-line/30 px-3.5 text-[12.5px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
        >
          <Settings2 className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
          edit lists
        </button>
      </div>

      {/* Quick add */}
      <form onSubmit={submitQuick} className="flex gap-2" noValidate>
        <label htmlFor="list-quick-add" className="sr-only">
          Quick add a task to {list.name}
        </label>
        <input
          id="list-quick-add"
          value={quickText}
          onChange={(event) => {
            setQuickText(event.target.value)
            if (quickError) setQuickError('')
          }}
          maxLength={140}
          placeholder="add a task — !high #tag @tomorrow"
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-card-line bg-card px-4 text-[13.5px] font-semibold text-foreground placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          aria-label={`Add task to ${list.name}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-card-line bg-lime text-lime-ink transition hover:brightness-95 active:translate-y-px"
        >
          <Plus className="size-5" strokeWidth={3} aria-hidden="true" />
        </button>
      </form>
      {quickError ? (
        <p role="alert" className="-mt-2 text-[12px] font-bold text-coral">
          {quickError}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11.5px] font-semibold text-muted-foreground">
          {active.length > 0
            ? 'drag the handle to reorder · tap a task to edit'
            : `${list.name} · ${done.length} done`}
        </p>
        <button
          type="button"
          onClick={() => onNewTask({ listId: list.id })}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border-2 border-card-line bg-card px-3 text-[12px] font-bold transition hover:bg-muted active:translate-y-px"
        >
          <Plus className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
          new task
        </button>
      </div>

      {/* Active tasks */}
      {active.length === 0 ? (
        <div className="rounded-card border-2 border-dashed border-card-line/25 bg-card px-4 py-6 text-center">
          <p className="text-[15px] font-bold">
            {done.length > 0 ? `${list.name} is clear.` : `${list.name} is empty.`}
          </p>
          <p className="mx-auto mt-1 max-w-[260px] text-pretty text-[12.5px] font-medium text-muted-foreground">
            {done.length > 0
              ? 'everything here is done. add the next thing when you are ready.'
              : 'add a task above, or give it a deadline, priority and subtasks with the details button.'}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={`${list.name} tasks`}>
          {active.map((task) => (
            <li key={task.id}>
              <TaskItem
                task={task}
                planner={planner}
                dragging={dragId === task.id}
                className={cn(dragOverId === task.id && dragId !== task.id && 'border-card-line ring-2 ring-lime')}
                onOpen={() => onOpenTask(task.id)}
                onToggle={() => toggleTask(task.id, task.done)}
                trailing={
                  <button
                    ref={(element) => {
                      handles.current.set(task.id, element)
                    }}
                    type="button"
                    aria-label={`Reorder ${task.title}. Use the up and down arrow keys to move it.`}
                    onPointerDown={(event) => startDrag(event, task.id)}
                    onPointerMove={onDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onKeyDown={(event) => onHandleKeyDown(event, task.id)}
                    style={{ touchAction: 'none' }}
                    className="flex size-9 shrink-0 cursor-grab items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground active:cursor-grabbing"
                  >
                    <GripVertical className="size-5" strokeWidth={2.4} aria-hidden="true" />
                  </button>
                }
              />
            </li>
          ))}
        </ul>
      )}

      {/* Completed tasks */}
      {planner.settings.showCompleted && done.length > 0 ? (
        <section aria-label="Completed tasks" className="rounded-card border-2 border-card-line/15 bg-card">
          <button
            type="button"
            onClick={() => setDoneOpen((value) => !value)}
            aria-expanded={doneOpen}
            className="flex min-h-12 w-full items-center justify-between gap-2 px-3.5 text-left"
          >
            <span className="inline-flex items-center gap-2 text-[13px] font-extrabold">
              <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                <Check className="size-3" strokeWidth={3.4} aria-hidden="true" />
              </span>
              done · {done.length}
            </span>
            {doneOpen ? <ChevronUp className="size-4" strokeWidth={2.6} aria-hidden="true" /> : <ChevronDown className="size-4" strokeWidth={2.6} aria-hidden="true" />}
          </button>
          {doneOpen ? (
            <ul className="flex flex-col gap-2 px-2.5 pb-2.5">
              {done.map((task) => (
                <li key={task.id}>
                  <TaskItem
                    task={task}
                    planner={planner}
                    onOpen={() => onOpenTask(task.id)}
                    onToggle={() => toggleTask(task.id, task.done)}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </div>
  )
}
