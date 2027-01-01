'use client'

import { ChevronLeft, ChevronRight, Clock, GripVertical, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

import {
  COLOR_STYLES,
  WEEKDAY_SHORT,
  addDaysKey,
  blocksOnDate,
  formatDuration,
  formatMinutes,
  formatShortDate,
  layoutDayBlocks,
  snapMinutes,
  todayKey,
  weekKeys,
  weekdayOfKey,
  type PlannerBlock,
} from '@/lib/sidequest/planner'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { useMinuteTick } from './ui'

const PX_PER_HOUR = 64

function findScrollParent(element: HTMLElement | null): HTMLElement | null {
  let node = element?.parentElement ?? null
  while (node) {
    const { overflowY } = getComputedStyle(node)
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node
    node = node.parentElement
  }
  return null
}

interface TimetablePanelProps {
  notify: (message: string) => void
  selectedDate: string
  onSelectDate: (dateKey: string) => void
  onEditBlock: (blockId: string) => void
  onAddBlock: (defaults?: { date?: string; start?: number; mode?: 'weekly' | 'date' }) => void
}

interface DragPreview {
  blockId: string
  start: number
  column: number
  date?: string
  weekday?: number
}

export function TimetablePanel({ notify, selectedDate, onSelectDate, onEditBlock, onAddBlock }: TimetablePanelProps) {
  useMinuteTick()
  const { state, actions } = useSideQuest()
  const planner = state.planner
  const settings = planner.settings
  const format = settings.timeFormat
  const slot = settings.slotMinutes
  const gridHeight = (settings.endHour - settings.startHour) * PX_PER_HOUR
  const hours = Array.from({ length: settings.endHour - settings.startHour }, (_, index) => settings.startHour + index)
  const today = todayKey()
  const now = new Date()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const [mode, setMode] = useState<'day' | 'week'>('day')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [preview, setPreview] = useState<DragPreview | null>(null)
  const dragRef = useRef<{ blockId: string; grabOffsetY: number } | null>(null)
  // Latest preview is kept in a ref too: a fast pointerup can arrive before React flushes state.
  const previewRef = useRef<DragPreview | null>(null)
  const dayBodyRef = useRef<HTMLDivElement>(null)
  const weekBodyRef = useRef<HTMLDivElement>(null)
  const weekScrollRef = useRef<HTMLDivElement>(null)

  const week = weekKeys(selectedDate, settings.weekStartsOn)

  // Bring the selected day's column into view when the week view opens or the day changes.
  useEffect(() => {
    if (mode !== 'week') return
    const scroller = weekScrollRef.current
    if (!scroller) return
    const index = weekKeys(selectedDate, settings.weekStartsOn).indexOf(selectedDate)
    if (index < 0) return
    const columnWidth = (scroller.scrollWidth - 40) / 7
    scroller.scrollLeft = Math.max(0, 40 + index * columnWidth + columnWidth / 2 - scroller.clientWidth / 2)
  }, [mode, selectedDate, settings.weekStartsOn])
  const isToday = selectedDate === today
  const dayBlocks = blocksOnDate(planner, selectedDate)
  const hasAnyBlocks = planner.blocks.length > 0

  const clampStart = (minutes: number, duration: number) => {
    const min = settings.startHour * 60
    const max = Math.max(min, Math.min(settings.endHour * 60 - duration, 1440 - duration))
    return Math.min(max, Math.max(min, minutes))
  }

  const positionFor = (block: PlannerBlock) => {
    const rawTop = ((block.start - settings.startHour * 60) / 60) * PX_PER_HOUR
    const rawHeight = Math.max(22, (block.duration / 60) * PX_PER_HOUR)
    const top = Math.min(Math.max(0, rawTop), Math.max(0, gridHeight - Math.min(rawHeight, gridHeight)))
    const height = Math.max(22, Math.min(rawHeight, gridHeight - top))
    return { top, height }
  }

  /* ---------------------------- drag plumbing ---------------------------- */

  const applyPreview = (next: DragPreview | null) => {
    previewRef.current = next
    setPreview(next)
  }

  const startDrag = (event: PointerEvent<HTMLButtonElement>, block: PlannerBlock) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const wrapper = event.currentTarget.closest('[data-block-id]')
    const rect = wrapper?.getBoundingClientRect()
    dragRef.current = { blockId: block.id, grabOffsetY: rect ? event.clientY - rect.top : 0 }
    setDraggingId(block.id)
    applyPreview({ blockId: block.id, start: block.start, column: 0 })
  }

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const block = planner.blocks.find((item) => item.id === drag.blockId)
    if (!block) return

    if (mode === 'day') {
      const rect = dayBodyRef.current?.getBoundingClientRect()
      if (!rect) return
      const y = event.clientY - drag.grabOffsetY - rect.top
      const minutes = settings.startHour * 60 + (y / PX_PER_HOUR) * 60
      const start = clampStart(snapMinutes(minutes, slot), block.duration)
      applyPreview({ blockId: block.id, start, column: 0 })
      return
    }

    const rect = weekBodyRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    const column = Math.min(6, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * 7)))
    const y = event.clientY - drag.grabOffsetY - rect.top
    const minutes = settings.startHour * 60 + (y / PX_PER_HOUR) * 60
    const start = clampStart(snapMinutes(minutes, slot), block.duration)
    const targetDate = week[column]
    let date: string | undefined
    let weekday: number | undefined
    if (block.date) date = targetDate
    else if (block.days.length === 1) weekday = weekdayOfKey(targetDate)
    applyPreview({ blockId: block.id, start, column, date, weekday })
  }

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const drag = dragRef.current
    const next = event.type === 'pointercancel' ? null : previewRef.current
    dragRef.current = null
    applyPreview(null)
    setDraggingId(null)
    if (!drag || !next) return
    const block = planner.blocks.find((item) => item.id === drag.blockId)
    if (!block) return
    const dayChanged = (next.date !== undefined && next.date !== block.date) || (next.weekday !== undefined && !(block.days.length === 1 && block.days[0] === next.weekday))
    if (next.start === block.start && !dayChanged) return
    const move: { start: number; date?: string; weekday?: number } = { start: next.start }
    if (next.date !== undefined) move.date = next.date
    if (next.weekday !== undefined && !block.date) move.weekday = next.weekday
    actions.movePlannerBlock(block.id, move)
    const dayLabel = next.date
      ? formatShortDate(next.date)
      : next.weekday !== undefined
        ? WEEKDAY_SHORT[next.weekday]
        : mode === 'day'
          ? formatShortDate(selectedDate)
          : 'every selected day'
    notify(`moved ${block.title} to ${dayLabel} · ${formatMinutes(next.start, format)}.`)
  }

  const addAt = (startMinutes: number, date: string) => {
    const start = clampStart(snapMinutes(startMinutes, slot, 'floor'), Math.max(30, slot))
    onAddBlock({ date, start, mode: 'weekly' })
  }

  const scrollToNow = () => {
    const grid = dayBodyRef.current
    if (!grid) return
    const scroller = findScrollParent(grid)
    if (!scroller) return
    const offset = ((nowMinutes - settings.startHour * 60) / 60) * PX_PER_HOUR
    const gridTop = grid.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    scroller.scrollTo({ top: Math.max(0, gridTop + offset - scroller.clientHeight * 0.45), behavior: 'smooth' })
  }

  /* ------------------------------ day view ------------------------------- */

  const onDayClick = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const y = event.clientY - rect.top
    addAt(settings.startHour * 60 + (y / PX_PER_HOUR) * 60, selectedDate)
  }

  const onWeekClick = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const column = Math.min(6, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * 7)))
    const y = event.clientY - rect.top
    addAt(settings.startHour * 60 + (y / PX_PER_HOUR) * 60, week[column])
  }

  /* ------------------------------- pieces -------------------------------- */

  const gridLines = (
    <>
      {hours.map((hour) => (
        <div
          key={hour}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 border-t border-card-line/10"
          style={{ top: (hour - settings.startHour) * PX_PER_HOUR }}
        />
      ))}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-card-line/10" />
    </>
  )

  const renderBlock = (block: PlannerBlock, options: { lane: number; lanes: number; column?: number; columnCount?: number; occurrenceDate?: string }) => {
    const { top, height } = positionFor(block)
    const columns = options.columnCount ?? 1
    const col = options.column ?? 0
    const unit = 100 / columns
    const leftPercent = col * unit + (unit * options.lane) / options.lanes
    const widthPercent = unit / options.lanes
    const dragging = draggingId === block.id
    return (
      <div
        key={`${block.id}:${options.occurrenceDate ?? ''}`}
        data-block-id={block.id}
        onClick={(event) => {
          event.stopPropagation()
          onEditBlock(block.id)
        }}
        style={{ top, height, left: `calc(${leftPercent}% + 2px)`, width: `calc(${widthPercent}% - 4px)` }}
        className={cn(
          'absolute z-10 flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 border-card-line px-2 py-1 text-left transition-shadow',
          COLOR_STYLES[block.color].bg,
          COLOR_STYLES[block.color].ink,
          dragging && 'opacity-40',
        )}
      >
        <span className="block truncate text-[11.5px] font-extrabold leading-tight">{block.title}</span>
        {height >= 40 ? (
          <span className="block truncate text-[10px] font-bold opacity-75">
            {formatMinutes(block.start, format)} · {formatDuration(block.duration)}
          </span>
        ) : null}
        <button
          type="button"
          aria-label={`Drag ${block.title} to reschedule it. Tap the block to edit instead.`}
          onPointerDown={(event) => startDrag(event, block)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={(event) => event.stopPropagation()}
          style={{ touchAction: 'none' }}
          className="absolute right-0 top-0 flex size-6 cursor-grab items-center justify-center rounded-bl-lg bg-background/75 text-foreground before:absolute before:-inset-3 before:content-[''] active:cursor-grabbing"
        >
          <GripVertical className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
        </button>
      </div>
    )
  }

  const emptyCta = !hasAnyBlocks ? (
    <div className="rounded-card border-2 border-dashed border-card-line/25 bg-card px-4 py-5 text-center">
      <p className="text-[15px] font-bold">your timetable is a blank canvas.</p>
      <p className="mx-auto mt-1 max-w-[280px] text-pretty text-[12.5px] font-medium text-muted-foreground">
        add study sessions, routines and breaks — then drag them around to build a week that actually fits your life. tap any empty slot to start.
      </p>
      <button
        type="button"
        onClick={() => addAt(9 * 60, selectedDate)}
        className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-foreground px-4 text-[12.5px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
      >
        <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
        add your first block
      </button>
    </div>
  ) : null

  // Preview ghost for drag rescheduling
  const previewBlock = preview ? planner.blocks.find((block) => block.id === preview.blockId) : null
  const ghost =
    preview && previewBlock
      ? (() => {
          const { top, height } = positionFor({ ...previewBlock, start: preview.start })
          const width = mode === 'week' ? `calc(${100 / 7}% - 4px)` : 'calc(100% - 4px)'
          const left = mode === 'week' ? `calc(${(preview.column / 7) * 100}% + 2px)` : '2px'
          return (
            <div
              aria-hidden="true"
              style={{ top, height, left, width }}
              className={cn(
                'pointer-events-none absolute z-20 rounded-xl border-2 border-dashed border-card-line px-2 py-1',
                COLOR_STYLES[previewBlock.color].soft,
              )}
            >
              <span className="block truncate text-[11px] font-extrabold">{formatMinutes(preview.start, format)}</span>
            </div>
          )
        })()
      : null

  /* ------------------------------ rendering ------------------------------ */

  return (
    <div className="flex flex-col gap-4">
      {/* View + date controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Timetable view" className="flex gap-1.5">
          {(['day', 'week'] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => setMode(item)}
              className={cn(
                'min-h-9 rounded-full border-2 px-3.5 text-[12px] font-bold transition active:translate-y-px',
                mode === item ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card hover:bg-muted',
              )}
            >
              {item === 'day' ? 'Day' : 'Week'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={mode === 'day' ? 'Previous day' : 'Previous week'}
            onClick={() => onSelectDate(addDaysKey(selectedDate, mode === 'day' ? -1 : -7))}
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
            aria-label={mode === 'day' ? 'Next day' : 'Next week'}
            onClick={() => onSelectDate(addDaysKey(selectedDate, mode === 'day' ? 1 : 7))}
            className="flex size-9 items-center justify-center rounded-full border-2 border-card-line/15 bg-card transition hover:bg-muted active:translate-y-px"
          >
            <ChevronRight className="size-4" strokeWidth={2.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      {emptyCta}

      {/* Day strip (day mode) */}
      {mode === 'day' ? (
        <>
          <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 sq-no-scrollbar" role="group" aria-label="Pick a day this week">
            {week.map((day) => {
              const selected = day === selectedDate
              const dayToday = day === today
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={selected}
                  aria-label={formatShortDate(day)}
                  onClick={() => onSelectDate(day)}
                  className={cn(
                    'flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-tile border-2 px-1 transition active:translate-y-px',
                    selected ? 'border-card-line bg-lime text-lime-ink' : 'border-card-line/15 bg-card hover:bg-muted',
                    dayToday && !selected && 'border-card-line',
                  )}
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-wide opacity-70">{WEEKDAY_SHORT[weekdayOfKey(day)]}</span>
                  <span className="text-[16px] font-extrabold leading-none tabular-nums">{Number(day.slice(8, 10))}</span>
                </button>
              )
            })}
          </div>

          <div className="sq-card-shadow rounded-card border-2 border-card-line/15 bg-card p-2">
            <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
              <p className="min-w-0 truncate text-[12.5px] font-extrabold">{formatDayTitle(selectedDate, today)}</p>
              {isToday && mode === 'day' && nowMinutes >= settings.startHour * 60 && nowMinutes <= settings.endHour * 60 ? (
                <button
                  type="button"
                  onClick={scrollToNow}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border-2 border-card-line/20 bg-card px-2.5 text-[11px] font-bold transition hover:bg-muted active:translate-y-px"
                >
                  <Clock className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
                  jump to now
                </button>
              ) : null}
            </div>
            <div className="flex">
              <div className="relative w-14 shrink-0" style={{ height: gridHeight }} aria-hidden="true">
                {hours.map((hour) => (
                  <span
                    key={hour}
                    className="absolute right-1.5 -translate-y-1/2 whitespace-nowrap text-[9.5px] font-bold tabular-nums text-muted-foreground"
                    style={{ top: Math.max(6, (hour - settings.startHour) * PX_PER_HOUR) }}
                  >
                    {formatMinutes(hour * 60, format)}
                  </span>
                ))}
              </div>
              <div
                ref={dayBodyRef}
                onClick={onDayClick}
                className="relative min-w-0 flex-1 cursor-copy rounded-tile bg-background/50"
                style={{ height: gridHeight }}
              >
                {gridLines}
                {layoutDayBlocks(dayBlocks).map((item) => renderBlock(item.block, { lane: item.lane, lanes: item.lanes }))}
                {isToday && nowMinutes >= settings.startHour * 60 && nowMinutes <= settings.endHour * 60 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                    style={{ top: ((nowMinutes - settings.startHour * 60) / 60) * PX_PER_HOUR }}
                  >
                    <span className="size-2.5 -translate-x-1 rounded-full bg-coral" />
                    <span className="h-0.5 flex-1 bg-coral" />
                  </div>
                ) : null}
                {mode === 'day' ? ghost : null}
              </div>
            </div>
            {dayBlocks.length === 0 && hasAnyBlocks ? (
              <p className="px-2 pb-1 pt-2 text-center text-[12px] font-semibold text-muted-foreground">
                nothing on {formatShortDate(selectedDate)}. tap a slot to add a block.
              </p>
            ) : null}
          </div>
        </>
      ) : (
        /* Week view */
        <div ref={weekScrollRef} className="sq-no-scrollbar -mx-5 overflow-x-auto px-5 pb-1">
          <div className="min-w-[620px]">
            <div className="flex items-center pb-1.5">
              <div className="w-10 shrink-0" />
              <div className="flex flex-1">
                {week.map((day) => {
                  const dayToday = day === today
                  const selected = day === selectedDate
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        onSelectDate(day)
                        setMode('day')
                      }}
                      className={cn(
                        'flex min-h-11 flex-1 flex-col items-center justify-center rounded-tile text-[11px] font-extrabold transition hover:bg-muted',
                        selected && 'bg-muted',
                      )}
                    >
                      <span className="uppercase tracking-wide text-muted-foreground">{WEEKDAY_SHORT[weekdayOfKey(day)]}</span>
                      <span
                        className={cn(
                          'mt-0.5 flex size-6 items-center justify-center rounded-full text-[12px] tabular-nums',
                          dayToday ? 'bg-lime text-lime-ink' : 'text-foreground',
                        )}
                      >
                        {Number(day.slice(8, 10))}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex">
              <div className="relative w-10 shrink-0" style={{ height: gridHeight }} aria-hidden="true">
                {hours.map((hour) => (
                  <span
                    key={hour}
                    className="absolute right-1 -translate-y-1/2 text-[9.5px] font-bold tabular-nums text-muted-foreground"
                    style={{ top: Math.max(6, (hour - settings.startHour) * PX_PER_HOUR) }}
                  >
                    {formatMinutes(hour * 60, format).replace(':00', '')}
                  </span>
                ))}
              </div>
              <div
                ref={weekBodyRef}
                onClick={onWeekClick}
                className="relative min-w-0 flex-1 cursor-copy rounded-tile border-l-2 border-card-line/10 bg-background/50"
                style={{ height: gridHeight }}
              >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex">
                  {week.map((day) => (
                    <div key={day} className={cn('h-full flex-1 border-r border-card-line/10 last:border-r-0', day === today && 'bg-lime/10')} />
                  ))}
                </div>
                {gridLines}
                {week.map((day, columnIndex) =>
                  layoutDayBlocks(blocksOnDate(planner, day)).map((item) =>
                    renderBlock(item.block, {
                      lane: item.lane,
                      lanes: item.lanes,
                      column: columnIndex,
                      columnCount: 7,
                      occurrenceDate: day,
                    }),
                  ),
                )}
                {mode === 'week' ? ghost : null}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => addAt(9 * 60, selectedDate)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-foreground px-4 text-[13px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
        >
          <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
          add block
        </button>
        <p className="text-[11.5px] font-semibold text-muted-foreground">
          tap a block to edit · drag its handle to reschedule · tap empty space to add
        </p>
      </div>
    </div>
  )
}

function formatDayTitle(key: string, today: string): string {
  if (key === today) return `Today · ${formatShortDate(key)}`
  if (key === addDaysKey(today, 1)) return `Tomorrow · ${formatShortDate(key)}`
  if (key === addDaysKey(today, -1)) return `Yesterday · ${formatShortDate(key)}`
  return new Date(`${key}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
}
