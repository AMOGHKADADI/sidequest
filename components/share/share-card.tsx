import { Check } from 'lucide-react'

import {
  COLOR_STYLES,
  PRIORITY_META,
  formatMinutes,
  formatShortDate,
  todayKey,
  weekdayOfKey,
} from '@/lib/sidequest/planner'
import {
  SHARE_KIND_META,
  formatShareDuration,
  shareTimeRange,
  shareWeekdayLabels,
  type SharedBlock,
  type SharedSnapshot,
  type SharedTask,
} from '@/lib/sidequest/share'
import { cn } from '@/lib/utils'

interface ShareCardProps {
  snapshot: SharedSnapshot
  /** `compact` is the live preview inside the share sheet; `full` is the public page. */
  variant?: 'compact' | 'full'
  /** Local, unsaved ticks made by a visitor on the public page. */
  ticked?: boolean[]
  onToggle?: (index: number) => void
  /** Host + path shown in the card footer (public page only). */
  siteUrl?: string
  className?: string
}

const COMPACT_TASK_LIMIT = 5

function KindBadge({ snapshot, compact }: { snapshot: SharedSnapshot; compact: boolean }) {
  const tone =
    snapshot.kind === 'timetable' ? 'bg-lavender text-lavender-ink' : snapshot.kind === 'today' ? 'bg-sun text-sun-ink' : 'bg-lime text-lime-ink'
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border-2 border-card-line px-2.5 py-0.5 font-extrabold uppercase tracking-[0.12em]',
        tone,
        compact ? 'text-[9.5px]' : 'text-[10.5px] sm:text-[11px]',
      )}
    >
      {SHARE_KIND_META[snapshot.kind].label}
    </span>
  )
}

function TaskCheck({ checked, onToggle, label, compact }: { checked: boolean; onToggle?: () => void; label: string; compact: boolean }) {
  const box = (
    <span
      aria-hidden="true"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md border-[2.5px] border-card-line transition',
        compact ? 'size-[20px]' : 'size-[24px]',
        checked ? 'bg-foreground text-background' : 'bg-background',
      )}
    >
      {checked ? <Check className={cn(compact ? 'size-3' : 'size-3.5')} strokeWidth={3.6} /> : null}
    </span>
  )
  if (!onToggle) return box
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? `Untick ${label}` : `Tick ${label}`}
      onClick={onToggle}
      className="flex shrink-0 cursor-pointer items-center justify-center rounded-lg p-0.5 transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground active:scale-95"
    >
      {box}
    </button>
  )
}

function TaskMeta({ task, snapshot }: { task: SharedTask; snapshot: SharedSnapshot }) {
  const today = todayKey()
  const overdue = !task.done && task.dueDate && task.dueDate < today
  const dueLabel = task.dueDate
    ? `${overdue ? 'overdue' : task.dueDate === today ? 'today' : formatShortDate(task.dueDate)}${
        task.dueTime
          ? ` · ${formatMinutes(Number(task.dueTime.slice(0, 2)) * 60 + Number(task.dueTime.slice(3, 5)), snapshot.timeFormat)}`
          : ''
      }`
    : ''
  const doneSubs = task.subtasks.filter((subtask) => subtask.done).length
  if (task.priority === 'none' && !task.category && !dueLabel && task.tags.length === 0 && task.subtasks.length === 0) return null

  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {task.priority !== 'none' ? (
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide', PRIORITY_META[task.priority].chip)}>
          {PRIORITY_META[task.priority].short}
        </span>
      ) : null}
      {task.category ? (
        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-extrabold', COLOR_STYLES[task.categoryColor].bg, COLOR_STYLES[task.categoryColor].ink)}>
          {task.category}
        </span>
      ) : null}
      {dueLabel ? (
        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-extrabold', overdue ? 'bg-coral text-coral-ink' : task.dueDate === today ? 'bg-lime text-lime-ink' : 'bg-muted text-foreground')}>
          {dueLabel}
        </span>
      ) : null}
      {task.subtasks.length > 0 ? (
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold tabular-nums text-muted-foreground">
          <span aria-hidden="true" className="h-1.5 w-8 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-foreground" style={{ width: `${Math.round((doneSubs / task.subtasks.length) * 100)}%` }} />
          </span>
          {doneSubs}/{task.subtasks.length}
        </span>
      ) : null}
      {task.tags.map((tag) => (
        <span key={tag} className="text-[11px] font-semibold text-muted-foreground">
          #{tag}
        </span>
      ))}
    </span>
  )
}

function TaskRows({
  snapshot,
  compact,
  ticked,
  onToggle,
}: {
  snapshot: SharedSnapshot
  compact: boolean
  ticked?: boolean[]
  onToggle?: (index: number) => void
}) {
  const limit = compact ? COMPACT_TASK_LIMIT : snapshot.tasks.length
  const shown = snapshot.tasks.slice(0, limit)
  const hidden = snapshot.tasks.length - shown.length

  return (
    <ul className={cn('flex flex-col', compact ? 'divide-y-2 divide-card-line/10' : 'divide-y-2 divide-card-line/10')} aria-label="Shared tasks">
      {shown.map((task, index) => {
        const checked = ticked ? Boolean(ticked[index]) : task.done
        const label = `${task.title}${task.category ? ` (${task.category})` : ''}`
        return (
          <li key={`${task.title}:${index}`} className={cn('flex items-start gap-2.5', compact ? 'px-4 py-2.5' : 'px-5 py-3.5 sm:px-9')}>
            <span className={cn('flex items-center', compact ? 'h-[26px]' : 'h-[30px]')}>
              <TaskCheck checked={checked} label={task.title} compact={compact} onToggle={onToggle ? () => onToggle(index) : undefined} />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-pretty font-bold leading-snug',
                  compact ? 'text-[13px]' : 'text-[15px] sm:text-[16px]',
                  checked ? 'text-muted-foreground line-through decoration-2' : 'text-foreground',
                )}
              >
                {task.title}
              </p>
              <TaskMeta task={task} snapshot={snapshot} />
              {task.subtasks.length > 0 && !compact ? (
                <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-card-line/15 pl-3">
                  {task.subtasks.map((subtask, subIndex) => (
                    <li key={`${subtask.title}:${subIndex}`} className="flex items-start gap-2 text-[13px] font-semibold">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border-2 border-card-line',
                          subtask.done ? 'bg-foreground text-background' : 'bg-background',
                        )}
                      >
                        {subtask.done ? <Check className="size-2.5" strokeWidth={3.6} /> : null}
                      </span>
                      <span className={cn(subtask.done ? 'text-muted-foreground line-through' : 'text-foreground', 'text-pretty')}>{subtask.title}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        )
      })}
      {hidden > 0 ? (
        <li className={cn('flex items-center justify-between gap-2 text-[12px] font-bold text-muted-foreground', compact ? 'px-4 py-2.5' : 'px-5 py-3 sm:px-9')}>
          <span>+ {hidden} more on the list</span>
          {onToggle ? <span className="text-[11px] font-semibold">open it in SideQuest to see everything</span> : null}
        </li>
      ) : null}
    </ul>
  )
}

function BlockLegendRow({ block, format, compact }: { block: SharedBlock; format: SharedSnapshot['timeFormat']; compact: boolean }) {
  return (
    <li className={cn('flex items-center gap-3', compact ? 'px-4 py-2' : 'px-5 py-2.5 sm:px-9')}>
      <span aria-hidden="true" className={cn('h-7 w-1.5 shrink-0 rounded-full border border-card-line', COLOR_STYLES[block.color].bg)} />
      <span className={cn('shrink-0 font-bold tabular-nums text-muted-foreground', compact ? 'text-[11px]' : 'text-[12.5px]')}>
        {shareTimeRange(block, format)}
      </span>
      <span className={cn('min-w-0 flex-1 truncate font-bold', compact ? 'text-[12.5px]' : 'text-[14px]')}>{block.title}</span>
    </li>
  )
}

function TimetableBody({ snapshot, compact }: { snapshot: SharedSnapshot; compact: boolean }) {
  const blocks = snapshot.blocks
  const rangeStart = Math.min(snapshot.startHour * 60, ...blocks.map((block) => block.start))
  const rangeEnd = Math.max(snapshot.endHour * 60, ...blocks.map((block) => block.start + block.duration))
  const span = Math.max(60, rangeEnd - rangeStart)
  const days = shareWeekdayLabels(snapshot.weekStartsOn)
  const hourMarks: number[] = []
  for (let hour = Math.ceil(rangeStart / 120) * 2; hour * 60 <= rangeEnd; hour += 2) hourMarks.push(hour)

  return (
    <>
      <div className={cn('flex', compact ? 'gap-1 px-3 pb-3 pt-3' : 'gap-2 px-4 pb-5 pt-5 sm:px-7')}>
        {!compact ? (
          <div className="w-9 shrink-0" aria-hidden="true">
            <div className="relative h-[300px] sm:h-[340px]">
              {hourMarks.map((hour) => (
                <span
                  key={hour}
                  className="absolute right-1 -translate-y-1/2 text-[9.5px] font-bold tabular-nums text-muted-foreground"
                  style={{ top: `${((hour * 60 - rangeStart) / span) * 100}%` }}
                >
                  {formatMinutes(hour * 60, snapshot.timeFormat).replace(':00', '')}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 gap-1">
          {days.map(({ day, short }, columnIndex) => {
            const dayBlocks = blocks
              .filter((block) => (block.date ? weekdayOfKey(block.date) === day : block.days.includes(day)))
              .sort((a, b) => a.start - b.start)
            return (
              <div key={day} className="flex min-w-0 flex-1 flex-col">
                <span className={cn('pb-1 text-center font-extrabold uppercase tracking-wide text-muted-foreground', compact ? 'text-[8.5px]' : 'text-[10.5px]')}>
                  {compact ? short.slice(0, 1) : short}
                </span>
                <div
                  className={cn(
                    'relative overflow-hidden rounded-lg border-2 border-card-line/10',
                    columnIndex % 2 === 0 ? 'bg-background' : 'bg-muted/50',
                    compact ? 'h-[196px]' : 'h-[300px] sm:h-[340px]',
                  )}
                >
                  {dayBlocks.map((block, blockIndex) => {
                    const top = Math.max(0, ((block.start - rangeStart) / span) * 100)
                    const height = Math.max(7, Math.min(100 - top, (block.duration / span) * 100))
                    return (
                      <div
                        key={`${block.title}:${blockIndex}`}
                        style={{ top: `${top}%`, height: `${height}%` }}
                        className={cn(
                          'absolute inset-x-[4px] overflow-hidden rounded-[5px] border border-card-line sm:rounded-md',
                          compact ? 'px-0 py-0' : 'px-1 py-0.5',
                          COLOR_STYLES[block.color].bg,
                          COLOR_STYLES[block.color].ink,
                        )}
                      >
                        {compact ? null : (
                          <span className="block truncate text-[10px] font-extrabold leading-tight sm:text-[11px]">{block.title}</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {compact && blocks.length > 0 ? (
        <ul className={cn('flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t-2 border-card-line/10 px-4 py-2.5 text-[10.5px] font-bold')}>
          {blocks.slice(0, 4).map((block, index) => (
            <li key={`${block.title}:${index}`} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={cn('size-2.5 rounded-sm border border-card-line', COLOR_STYLES[block.color].bg)} />
              <span className="max-w-[110px] truncate">{block.title}</span>
            </li>
          ))}
          {blocks.length > 4 ? <li className="text-muted-foreground">+{blocks.length - 4} more</li> : null}
        </ul>
      ) : null}
      {!compact ? (
        <div className="border-t-2 border-card-line/10">
          <p className="px-5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground sm:px-9">every block</p>
          <ul className="flex flex-col divide-y-2 divide-card-line/10">
            {blocks.length === 0 ? (
              <li className="px-5 py-4 text-[13px] font-semibold text-muted-foreground sm:px-9">no blocks yet.</li>
            ) : (
              blocks.map((block, index) => <BlockLegendRow key={`${block.title}:${index}`} block={block} format={snapshot.timeFormat} compact={compact} />)
            )}
          </ul>
        </div>
      ) : null}
    </>
  )
}

export function ShareCard({ snapshot, variant = 'full', ticked, onToggle, siteUrl, className }: ShareCardProps) {
  const compact = variant === 'compact'
  const checks = snapshot.tasks.map((task, index) => (ticked ? Boolean(ticked[index]) : task.done))
  const doneCount = checks.filter(Boolean).length
  const total = snapshot.tasks.length
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100)
  const showTasks = snapshot.kind !== 'timetable'
  const showBlocks = snapshot.kind !== 'list'
  const isEmpty = showTasks && total === 0 && (!showBlocks || snapshot.blocks.length === 0)

  return (
    <article className={cn('overflow-hidden rounded-[26px] border-[3px] border-card-line bg-card text-foreground', compact ? '' : 'rounded-[30px] sm:rounded-[38px]', className)}>
      <header className={cn('relative border-b-2 border-card-line', compact ? 'px-4 py-3.5' : 'px-5 py-5 sm:px-9 sm:py-8')}>
        <div className="flex flex-wrap items-center gap-2">
          <KindBadge snapshot={snapshot} compact={compact} />
          {snapshot.list ? (
            <span className={cn('inline-flex items-center gap-1.5 font-bold text-muted-foreground', compact ? 'text-[10.5px]' : 'text-[12px]')}>
              <span aria-hidden="true" className={cn('size-2.5 rounded-full border border-card-line', COLOR_STYLES[snapshot.list.color].dot)} />
              {snapshot.list.name}
            </span>
          ) : null}
          <span className={cn('ml-auto font-bold text-muted-foreground', compact ? 'text-[10.5px]' : 'text-[12px]')}>
            shared by <span className="text-foreground">{snapshot.author}</span>
          </span>
        </div>

        <h2 className={cn('sq-display mt-2.5 text-balance', compact ? 'text-[23px] leading-[0.98]' : 'text-[34px] leading-[0.95] sm:text-[46px]')}>
          {snapshot.title}
        </h2>
        {snapshot.subtitle ? (
          <p className={cn('mt-1.5 font-bold text-muted-foreground', compact ? 'text-[11.5px]' : 'text-[13px] sm:text-[14px]')}>{snapshot.subtitle}</p>
        ) : null}

        {showTasks && total > 0 ? (
          <div className={cn('flex items-center gap-3', compact ? 'mt-3' : 'mt-5')}>
            <div
              role="progressbar"
              aria-label="Tasks ticked off"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={doneCount}
              className={cn('flex-1 overflow-hidden rounded-full border-2 border-card-line bg-background', compact ? 'h-3' : 'h-4')}
            >
              <div className="h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${percent}%` }} />
            </div>
            <span className={cn('shrink-0 font-extrabold tabular-nums', compact ? 'text-[11.5px]' : 'text-[13px]')}>
              {doneCount}/{total} · {percent}%
            </span>
          </div>
        ) : null}
      </header>

      {isEmpty ? (
        <div className={cn('text-center', compact ? 'px-4 py-8' : 'px-6 py-14 sm:px-9')}>
          <p className={cn('font-bold', compact ? 'text-[13px]' : 'text-[16px]')}>nothing here yet.</p>
          <p className={cn('mx-auto mt-1 max-w-[300px] text-pretty font-medium text-muted-foreground', compact ? 'text-[11px]' : 'text-[13px]')}>
            this plan is a blank page waiting for its first thing.
          </p>
        </div>
      ) : null}

      {showTasks && total > 0 ? <TaskRows snapshot={snapshot} compact={compact} ticked={ticked} onToggle={onToggle} /> : null}

      {showBlocks && snapshot.kind === 'today' && snapshot.blocks.length > 0 ? (
        <div className="border-t-2 border-card-line/10">
          <p className={cn('px-5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground sm:px-9', compact && 'px-4 pt-2.5 text-[9.5px]')}>
            on the clock
          </p>
          <ul className={cn('flex flex-col divide-y-2 divide-card-line/10', compact && 'pb-1')}>
            {(compact ? snapshot.blocks.slice(0, 3) : snapshot.blocks).map((block, index) => (
              <BlockLegendRow key={`${block.title}:${index}`} block={block} format={snapshot.timeFormat} compact={compact} />
            ))}
          </ul>
        </div>
      ) : null}

      {showBlocks && snapshot.kind === 'timetable' ? <TimetableBody snapshot={snapshot} compact={compact} /> : null}

      {!compact ? (
        <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t-2 border-card-line bg-foreground px-5 py-4 text-background sm:px-9">
          <span className="inline-flex items-center gap-0.5 text-[14px]">
            <span className="rounded-md bg-lime px-1.5 py-0.5 font-display text-[13px] font-black tracking-[-0.01em] text-lime-ink">SIDE</span>
            <span className="font-display text-[13px] font-black tracking-[-0.01em]">QUEST</span>
            <span className="ml-2 text-[11px] font-bold uppercase tracking-[0.14em] text-background/60">the gen z planner for real life</span>
          </span>
          {siteUrl ? <span className="text-[11.5px] font-bold tabular-nums text-background/70">{siteUrl}</span> : null}
        </footer>
      ) : null}
    </article>
  )
}

export function shareBlockSummary(snapshot: SharedSnapshot): string {
  if (snapshot.kind === 'timetable') return `${snapshot.blocks.length} block${snapshot.blocks.length === 1 ? '' : 's'} · ${formatShareDuration(snapshot.stats.minutes)} a week`
  if (snapshot.kind === 'today') return `${snapshot.blocks.length} block${snapshot.blocks.length === 1 ? '' : 's'} · ${formatShareDuration(snapshot.stats.minutes)}`
  return `${snapshot.tasks.length} task${snapshot.tasks.length === 1 ? '' : 's'}`
}
