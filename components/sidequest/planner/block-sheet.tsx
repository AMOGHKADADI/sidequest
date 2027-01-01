'use client'

import { Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'

import {
  BLOCK_KIND_META,
  BLOCK_KINDS_IDS,
  REMINDER_CHOICES,
  WEEKDAY_LONG,
  WEEKDAY_NARROW,
  blocksOverlapping,
  formatDuration,
  formatMinutes,
  isDateKey,
  minutesToTimeInput,
  parseTimeToMinutes,
  reminderLabel,
  todayKey,
  weekdayOfKey,
  weekdayOrder,
  type PlannerBlockKind,
  type PlannerColor,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from '../sheet'
import { ColorPicker, DANGER_BUTTON, FIELD_INPUT, FIELD_LABEL, FIELD_SELECT, PRIMARY_BUTTON } from './ui'

export interface BlockSheetProps {
  open: boolean
  onClose: () => void
  blockId: string | null
  defaults?: { date?: string; start?: number; mode?: 'weekly' | 'date' }
  notify: (message: string) => void
}

export function BlockSheet(props: BlockSheetProps) {
  if (!props.open) return null
  return <BlockSheetBody key={props.blockId ?? `new:${props.defaults?.date ?? ''}:${props.defaults?.start ?? ''}:${props.defaults?.mode ?? ''}`} {...props} />
}

const DURATION_CHIPS = [
  { label: '30m', value: 30 },
  { label: '45m', value: 45 },
  { label: '1h', value: 60 },
  { label: '1.5h', value: 90 },
  { label: '2h', value: 120 },
]

function BlockSheetBody({ onClose, blockId, defaults, notify }: BlockSheetProps) {
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const existing = blockId ? planner.blocks.find((block) => block.id === blockId) ?? null : null
  const today = todayKey()
  const anchorDate = defaults?.date && isDateKey(defaults.date) ? defaults.date : today

  const [title, setTitle] = useState(existing?.title ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [kind, setKind] = useState<PlannerBlockKind>(existing?.kind ?? 'study')
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '')
  const [color, setColor] = useState<PlannerColor>(existing?.color ?? BLOCK_KIND_META.study.defaultColor)
  const [repeatMode, setRepeatMode] = useState<'weekly' | 'date'>(existing ? (existing.date ? 'date' : 'weekly') : (defaults?.mode ?? 'weekly'))
  const [days, setDays] = useState<number[]>(existing && existing.date === '' ? existing.days : [weekdayOfKey(anchorDate)])
  const [date, setDate] = useState(existing?.date || anchorDate)
  const [start, setStart] = useState(existing?.start ?? defaults?.start ?? 9 * 60)
  const [duration, setDuration] = useState(existing?.duration ?? 60)
  const [reminderMinutes, setReminderMinutes] = useState(existing?.reminderMinutes ?? -1)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const format = planner.settings.timeFormat
  const safeDuration = Number.isFinite(duration) ? Math.max(5, Math.min(1440, Math.round(duration))) : 60
  const overlaps = useMemo(() => {
    if (start < 0 || start + safeDuration > 1440) return []
    return blocksOverlapping(planner, {
      id: existing?.id,
      start,
      duration: safeDuration,
      days: repeatMode === 'weekly' ? days : [],
      date: repeatMode === 'date' && isDateKey(date) ? date : '',
    })
  }, [planner, existing?.id, start, safeDuration, repeatMode, days, date])

  const chooseKind = (next: PlannerBlockKind) => {
    setKind(next)
    const category = planner.categories.find((item) => item.id === categoryId)
    setColor(category ? category.color : BLOCK_KIND_META[next].defaultColor)
  }

  const chooseCategory = (nextId: string) => {
    setCategoryId(nextId)
    const category = planner.categories.find((item) => item.id === nextId)
    if (category) setColor(category.color)
  }

  const toggleDay = (day: number) => {
    setDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((a, b) => a - b)))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const cleanTitle = title.replace(/\s+/g, ' ').trim().slice(0, 80)
    if (!cleanTitle) {
      setError('give this block a name.')
      return
    }
    if (repeatMode === 'weekly' && days.length === 0) {
      setError('pick at least one day of the week.')
      return
    }
    if (repeatMode === 'date' && !isDateKey(date)) {
      setError('pick a valid date.')
      return
    }
    if (start + safeDuration > 1440) {
      setError('that would run past midnight — shorten it or start earlier.')
      return
    }
    const payload = {
      title: cleanTitle,
      note: note.trim().slice(0, 300),
      kind,
      categoryId,
      color,
      start,
      duration: safeDuration,
      reminderMinutes,
      days: repeatMode === 'weekly' ? days : [],
      date: repeatMode === 'date' ? date : '',
    }
    if (existing) {
      actions.updatePlannerBlock(existing.id, payload)
      notify('block updated.')
    } else {
      actions.addPlannerBlock(payload)
      notify('block added to your timetable.')
    }
    onClose()
  }

  const remove = () => {
    if (!existing) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    actions.deletePlannerBlock(existing.id)
    notify('block removed.')
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={existing ? 'edit block' : 'new block'} eyebrow="planner · timetable" surface="dialog">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <label htmlFor="block-title" className={FIELD_LABEL}>
            What are you doing?
          </label>
          <input
            id="block-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              if (error) setError('')
            }}
            maxLength={80}
            placeholder="e.g. physics revision, gym, deep work"
            className={FIELD_INPUT}
            autoFocus
          />
        </div>

        <fieldset>
          <legend className={FIELD_LABEL}>Type</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {BLOCK_KINDS_IDS.map((item) => {
              const active = kind === item
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseKind(item)}
                  className={cn(
                    'min-h-10 rounded-2xl border-2 px-2 text-[12px] font-bold transition active:translate-y-px',
                    active ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
                  )}
                >
                  {BLOCK_KIND_META[item].label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="block-category" className={FIELD_LABEL}>
              Category
            </label>
            <select id="block-category" value={categoryId} onChange={(event) => chooseCategory(event.target.value)} className={FIELD_SELECT}>
              <option value="">No category</option>
              {planner.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className={FIELD_LABEL}>Colour</span>
            <ColorPicker value={color} onChange={setColor} label="Block colour" />
          </div>
        </div>

        <fieldset>
          <legend className={FIELD_LABEL}>Repeats</legend>
          <div className="flex gap-1.5">
            {(['weekly', 'date'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={repeatMode === mode}
                onClick={() => setRepeatMode(mode)}
                className={cn(
                  'min-h-10 flex-1 rounded-full border-2 px-3 text-[12px] font-bold transition active:translate-y-px',
                  repeatMode === mode ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
                )}
              >
                {mode === 'weekly' ? 'Every week' : 'One date only'}
              </button>
            ))}
          </div>

          {repeatMode === 'weekly' ? (
            <div role="group" aria-label="Days of the week" className="mt-2.5 flex justify-between gap-1">
              {weekdayOrder(planner.settings.weekStartsOn).map((day) => {
                const active = days.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={active}
                    aria-label={WEEKDAY_LONG[day]}
                    onClick={() => toggleDay(day)}
                    className={cn(
                      'flex size-10 items-center justify-center rounded-full border-2 text-[13px] font-extrabold transition active:translate-y-px',
                      active ? 'border-card-line bg-lime text-lime-ink' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
                    )}
                  >
                    {WEEKDAY_NARROW[day]}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="mt-2.5">
              <label htmlFor="block-date" className="sr-only">
                Date
              </label>
              <input id="block-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={FIELD_INPUT} />
            </div>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="block-start" className={FIELD_LABEL}>
              Starts at
            </label>
            <input
              id="block-start"
              type="time"
              step={300}
              value={minutesToTimeInput(start)}
              onChange={(event) => {
                const parsed = parseTimeToMinutes(event.target.value)
                if (parsed !== null) setStart(parsed)
              }}
              className={FIELD_INPUT}
            />
          </div>
          <div>
            <label htmlFor="block-duration" className={FIELD_LABEL}>
              Duration (minutes)
            </label>
            <input
              id="block-duration"
              type="number"
              inputMode="numeric"
              min={5}
              max={1440}
              step={5}
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
              className={FIELD_INPUT}
            />
          </div>
        </div>

        <div className="-mt-2 flex flex-wrap items-center gap-1.5">
          {DURATION_CHIPS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => setDuration(chip.value)}
              className={cn(
                'rounded-full border-2 px-2.5 py-1 text-[11px] font-bold transition',
                duration === chip.value ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card hover:bg-muted',
              )}
            >
              {chip.label}
            </button>
          ))}
          <span className="ml-auto text-[11.5px] font-bold text-muted-foreground">
            {formatMinutes(start, format)} – {formatMinutes(Math.min(1439, start + safeDuration), format)} · {formatDuration(safeDuration)}
          </span>
        </div>

        <div>
          <label htmlFor="block-reminder" className={FIELD_LABEL}>
            Reminder
          </label>
          <select
            id="block-reminder"
            value={reminderMinutes}
            onChange={(event) => setReminderMinutes(Number(event.target.value))}
            className={FIELD_SELECT}
          >
            {REMINDER_CHOICES.map((minutes) => (
              <option key={minutes} value={minutes}>
                {reminderLabel(minutes, 'block')}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="block-note" className={FIELD_LABEL}>
            Note
          </label>
          <textarea
            id="block-note"
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 300))}
            rows={2}
            maxLength={300}
            placeholder="room, link, chapter, anything useful"
            className="w-full rounded-2xl border-2 border-card-line/20 bg-card px-3.5 py-2.5 text-[14px] font-semibold text-foreground placeholder:text-muted-foreground focus:border-card-line"
          />
        </div>

        {overlaps.length > 0 ? (
          <p role="status" className="rounded-tile bg-sun/60 px-3 py-2 text-[12.5px] font-bold text-foreground">
            {`overlaps with ${overlaps.map((item) => item.title).join(', ')}. you can move one later.`}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-tile bg-coral px-3 py-2 text-[13px] font-bold text-coral-ink">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <button type="submit" className={PRIMARY_BUTTON}>
            {existing ? 'save block' : 'add to timetable'}
          </button>
          {existing ? (
            <button type="button" onClick={remove} className={DANGER_BUTTON}>
              <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
              {confirmDelete ? 'tap again to delete for good' : 'delete block'}
            </button>
          ) : null}
        </div>
      </form>
    </Sheet>
  )
}
