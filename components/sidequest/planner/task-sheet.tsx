'use client'

import { Check, Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'

import {
  PLANNER_LIMITS,
  PRIORITY_META,
  RECURRENCE_META,
  REMINDER_CHOICES,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  addDaysKey,
  cleanTag,
  plannerId,
  reminderLabel,
  todayKey,
  type PlannerSubtask,
  type TaskPriority,
  type TaskRecurrence,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from '../sheet'
import { DANGER_BUTTON, FIELD_INPUT, FIELD_LABEL, FIELD_SELECT, PRIMARY_BUTTON, SECONDARY_BUTTON } from './ui'

export interface TaskSheetProps {
  open: boolean
  onClose: () => void
  taskId: string | null
  defaults?: { listId?: string; dueDate?: string }
  notify: (message: string) => void
}

export function TaskSheet(props: TaskSheetProps) {
  if (!props.open) return null
  return <TaskSheetBody key={props.taskId ?? `new:${props.defaults?.listId ?? ''}:${props.defaults?.dueDate ?? ''}`} {...props} />
}

function TaskSheetBody({ onClose, taskId, defaults, notify }: TaskSheetProps) {
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const existing = taskId ? planner.tasks.find((task) => task.id === taskId) ?? null : null
  const today = todayKey()

  const [title, setTitle] = useState(existing?.title ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [listId, setListId] = useState(existing?.listId ?? defaults?.listId ?? planner.lists[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '')
  const [priority, setPriority] = useState<TaskPriority>(existing?.priority ?? 'none')
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? defaults?.dueDate ?? '')
  const [dueTime, setDueTime] = useState(existing?.dueTime ?? '')
  const [recurrence, setRecurrence] = useState<TaskRecurrence>(existing?.recurrence ?? 'none')
  const [reminderMinutes, setReminderMinutes] = useState(existing?.reminderMinutes ?? -1)
  const [tags, setTags] = useState<string[]>(existing?.tags ?? [])
  const [tagDraft, setTagDraft] = useState('')
  const [subtasks, setSubtasks] = useState<PlannerSubtask[]>(existing?.subtasks ?? [])
  const [subtaskDraft, setSubtaskDraft] = useState('')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const addTag = () => {
    const pieces = tagDraft.split(/[\s,]+/).map(cleanTag).filter(Boolean)
    if (pieces.length === 0) return
    const next = [...tags]
    for (const tag of pieces) {
      if (next.includes(tag)) continue
      if (next.length >= PLANNER_LIMITS.tagsPerTask) {
        setError(`a task can hold ${PLANNER_LIMITS.tagsPerTask} tags.`)
        break
      }
      next.push(tag)
    }
    setTags(next)
    setTagDraft('')
  }

  const onTagKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addTag()
    } else if (event.key === 'Backspace' && tagDraft === '' && tags.length > 0) {
      setTags(tags.slice(0, -1))
    }
  }

  const addSubtask = () => {
    const clean = subtaskDraft.replace(/\s+/g, ' ').trim().slice(0, 120)
    if (!clean) return
    if (subtasks.length >= PLANNER_LIMITS.subtasksPerTask) {
      setError(`a task can hold ${PLANNER_LIMITS.subtasksPerTask} subtasks.`)
      return
    }
    setSubtasks([...subtasks, { id: plannerId('sub'), title: clean, done: false }])
    setSubtaskDraft('')
  }

  const onSubtaskKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      addSubtask()
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const cleanTitle = title.replace(/\s+/g, ' ').trim().slice(0, 120)
    if (!cleanTitle) {
      setError('give the task a title first.')
      return
    }
    if (dueTime && !dueDate) {
      setError('pick a date for that time.')
      return
    }
    const finalDueDate = recurrence !== 'none' && !dueDate ? today : dueDate
    const finalDueTime = finalDueDate ? dueTime : ''
    const finalReminder = finalDueDate && finalDueTime && reminderMinutes >= 0 ? reminderMinutes : -1
    if (existing) {
      actions.updatePlannerTask(existing.id, {
        title: cleanTitle,
        notes: notes.trim(),
        listId,
        categoryId,
        priority,
        dueDate: finalDueDate,
        dueTime: finalDueTime,
        recurrence,
        reminderMinutes: finalReminder,
        tags,
        subtasks,
      })
      notify('task updated.')
    } else {
      actions.addPlannerTask({
        listId,
        title: cleanTitle,
        notes: notes.trim(),
        priority,
        categoryId,
        dueDate: finalDueDate,
        dueTime: finalDueTime,
        recurrence,
        reminderMinutes: finalReminder,
        tags,
        subtasks: subtasks.map((subtask) => ({ title: subtask.title, done: subtask.done })),
      })
      notify('task added.')
    }
    onClose()
  }

  const remove = () => {
    if (!existing) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    actions.deletePlannerTask(existing.id)
    notify('task deleted.')
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={existing ? 'edit task' : 'new task'} eyebrow="planner · to-do" surface="dialog">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <label htmlFor="task-title" className={FIELD_LABEL}>
            Task
          </label>
          <input
            id="task-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              if (error) setError('')
            }}
            maxLength={120}
            placeholder="what needs doing?"
            className={FIELD_INPUT}
            aria-invalid={error === 'give the task a title first.'}
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="task-list" className={FIELD_LABEL}>
              List
            </label>
            <select id="task-list" value={listId} onChange={(event) => setListId(event.target.value)} className={FIELD_SELECT}>
              {planner.lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="task-category" className={FIELD_LABEL}>
              Category
            </label>
            <select id="task-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={FIELD_SELECT}>
              <option value="">No category</option>
              {planner.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset>
          <legend className={FIELD_LABEL}>Priority</legend>
          <div className="flex flex-wrap gap-1.5">
            {TASK_PRIORITIES.map((item) => {
              const active = priority === item
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPriority(item)}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 text-[12px] font-bold transition active:translate-y-px',
                    active ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
                  )}
                >
                  <span aria-hidden="true" className={cn('size-2 rounded-full border border-card-line/30', PRIORITY_META[item].dot)} />
                  {PRIORITY_META[item].label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="task-due-date" className={FIELD_LABEL}>
              Due date
            </label>
            <input id="task-due-date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={FIELD_INPUT} />
          </div>
          <div>
            <label htmlFor="task-due-time" className={FIELD_LABEL}>
              Time
            </label>
            <input
              id="task-due-time"
              type="time"
              value={dueTime}
              onChange={(event) => setDueTime(event.target.value)}
              className={FIELD_INPUT}
              disabled={!dueDate}
            />
          </div>
        </div>
        {dueDate ? (
          <div className="-mt-1 flex flex-wrap gap-1.5">
            {[
              { label: 'today', value: today },
              { label: 'tomorrow', value: addDaysKey(today, 1) },
            ].map((quick) => (
              <button
                key={quick.label}
                type="button"
                onClick={() => setDueDate(quick.value)}
                className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-foreground transition hover:bg-card"
              >
                {quick.label}
              </button>
            ))}
            {dueDate ? (
              <button
                type="button"
                onClick={() => {
                  setDueDate('')
                  setDueTime('')
                  setReminderMinutes(-1)
                }}
                className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-foreground transition hover:bg-card"
              >
                clear date
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-2.5 min-[400px]:grid-cols-2">
          <div>
            <label htmlFor="task-repeat" className={FIELD_LABEL}>
              Repeat
            </label>
            <select
              id="task-repeat"
              value={recurrence}
              onChange={(event) => setRecurrence(event.target.value as TaskRecurrence)}
              className={FIELD_SELECT}
            >
              {TASK_RECURRENCES.map((item) => (
                <option key={item} value={item}>
                  {RECURRENCE_META[item].label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="task-reminder" className={FIELD_LABEL}>
              Reminder
            </label>
            <select
              id="task-reminder"
              value={reminderMinutes}
              onChange={(event) => setReminderMinutes(Number(event.target.value))}
              className={FIELD_SELECT}
              disabled={!dueDate || !dueTime}
            >
              {REMINDER_CHOICES.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {reminderLabel(minutes, 'task')}
                </option>
              ))}
            </select>
          </div>
        </div>
        {recurrence !== 'none' ? (
          <p className="text-[12px] font-semibold text-muted-foreground">
            {dueDate ? 'checking it off schedules the next one automatically.' : 'repeats starting today until you change it.'}
          </p>
        ) : null}
        {dueDate && !dueTime ? (
          <p className="-mt-2 text-[12px] font-semibold text-muted-foreground">add a time to unlock reminders for this task.</p>
        ) : null}

        <div>
          <span className={FIELD_LABEL}>Tags</span>
          {tags.length > 0 ? (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <li key={tag}>
                  <button
                    type="button"
                    onClick={() => setTags(tags.filter((item) => item !== tag))}
                    aria-label={`Remove tag ${tag}`}
                    className="inline-flex items-center gap-1 rounded-full bg-lavender px-2.5 py-1 text-[11.5px] font-bold text-lavender-ink transition hover:brightness-95"
                  >
                    #{tag}
                    <X className="size-3" strokeWidth={3} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <label htmlFor="task-tag-input" className="sr-only">
              Add a tag
            </label>
            <input
              id="task-tag-input"
              value={tagDraft}
              onChange={(event) => setTagDraft(event.target.value)}
              onKeyDown={onTagKeyDown}
              onBlur={addTag}
              maxLength={40}
              placeholder="add a tag and press enter"
              className={FIELD_INPUT}
            />
            <button type="button" onClick={addTag} className={cn(SECONDARY_BUTTON, 'shrink-0')}>
              add
            </button>
          </div>
        </div>

        <div>
          <span className={FIELD_LABEL}>
            Subtasks {subtasks.length > 0 ? `· ${subtasks.filter((item) => item.done).length}/${subtasks.length}` : ''}
          </span>
          {subtasks.length > 0 ? (
            <ul className="mb-2 flex flex-col gap-1.5">
              {subtasks.map((subtask) => (
                <li key={subtask.id} className="flex items-center gap-2 rounded-tile border-2 border-card-line/15 bg-card px-2.5 py-1.5">
                  <label className="flex size-8 shrink-0 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={subtask.done}
                      onChange={() =>
                        setSubtasks(subtasks.map((item) => (item.id === subtask.id ? { ...item, done: !item.done } : item)))
                      }
                      aria-label={`Mark subtask ${subtask.title} ${subtask.done ? 'not done' : 'done'}`}
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex size-5 items-center justify-center rounded-md border-2 border-card-line peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground',
                        subtask.done ? 'bg-foreground text-background' : 'bg-background',
                      )}
                    >
                      {subtask.done ? <Check className="size-3" strokeWidth={3.5} aria-hidden="true" /> : null}
                    </span>
                  </label>
                  <span className={cn('min-w-0 flex-1 text-pretty text-[13px] font-bold', subtask.done && 'text-muted-foreground line-through')}>
                    {subtask.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubtasks(subtasks.filter((item) => item.id !== subtask.id))}
                    aria-label={`Delete subtask ${subtask.title}`}
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  >
                    <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <label htmlFor="task-subtask-input" className="sr-only">
              Add a subtask
            </label>
            <input
              id="task-subtask-input"
              value={subtaskDraft}
              onChange={(event) => setSubtaskDraft(event.target.value)}
              onKeyDown={onSubtaskKeyDown}
              maxLength={120}
              placeholder="break it into a step"
              className={FIELD_INPUT}
            />
            <button type="button" onClick={addSubtask} aria-label="Add subtask" className={cn(SECONDARY_BUTTON, 'shrink-0 px-3')}>
              <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="task-notes" className={FIELD_LABEL}>
            Notes
          </label>
          <textarea
            id="task-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value.slice(0, 500))}
            rows={2}
            maxLength={500}
            placeholder="anything worth remembering"
            className="w-full rounded-2xl border-2 border-card-line/20 bg-card px-3.5 py-2.5 text-[14px] font-semibold text-foreground placeholder:text-muted-foreground focus:border-card-line"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-tile bg-coral px-3 py-2 text-[13px] font-bold text-coral-ink">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <button type="submit" className={PRIMARY_BUTTON}>
            {existing ? 'save changes' : 'add task'}
          </button>
          {existing ? (
            <button type="button" onClick={remove} className={DANGER_BUTTON}>
              <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
              {confirmDelete ? 'tap again to delete for good' : 'delete task'}
            </button>
          ) : null}
        </div>
      </form>
    </Sheet>
  )
}
