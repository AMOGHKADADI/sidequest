'use client'

import { CalendarClock, CalendarDays, ListTodo, Settings2, Share2, SunMedium } from 'lucide-react'
import { useState } from 'react'

import { PLANNER_VIEW_META, todayKey, type PlannerView } from '@/lib/sidequest/planner'
import type { ShareKind } from '@/lib/sidequest/share'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { BlockSheet } from './block-sheet'
import { CalendarPanel } from './calendar-panel'
import { PlannerCustomizeSheet, type CustomizeSection } from './customize-sheet'
import { ShareSheet } from './share-sheet'
import { TaskSheet } from './task-sheet'
import { TasksPanel } from './tasks-panel'
import { TimetablePanel } from './timetable-panel'
import { TodayPanel } from './today-panel'

const VIEW_HEADLINES: Record<PlannerView, string> = {
  today: 'today’s plan',
  tasks: 'your lists',
  timetable: 'your timetable',
  calendar: 'month view',
}

const VIEW_ICONS: Record<PlannerView, typeof ListTodo> = {
  today: SunMedium,
  tasks: ListTodo,
  timetable: CalendarClock,
  calendar: CalendarDays,
}

interface PlanScreenProps {
  notify: (message: string) => void
}

export function PlanScreen({ notify }: PlanScreenProps) {
  const { state } = useSideQuest()
  const planner = state.planner
  const [view, setView] = useState<PlannerView>(planner.settings.defaultView)
  const [selectedDate, setSelectedDate] = useState<string>(todayKey())
  const [selectedListId, setSelectedListId] = useState<string>(planner.lists[0]?.id ?? '')
  const [taskSheet, setTaskSheet] = useState<{ taskId: string | null; defaults?: { listId?: string; dueDate?: string } } | null>(null)
  const [blockSheet, setBlockSheet] = useState<{ blockId: string | null; defaults?: { date?: string; start?: number; mode?: 'weekly' | 'date' } } | null>(null)
  const [customize, setCustomize] = useState<{ section?: CustomizeSection } | null>(null)
  const [shareSheet, setShareSheet] = useState<{ kind: ShareKind; listId?: string } | null>(null)

  const activeListId = planner.lists.some((list) => list.id === selectedListId) ? selectedListId : planner.lists[0]?.id ?? ''

  // Share what the person is looking at: the open list, the timetable, or today's plan.
  const openShare = () =>
    setShareSheet({
      kind: view === 'timetable' ? 'timetable' : view === 'tasks' ? 'list' : 'today',
      listId: activeListId,
    })

  const openTask = (taskId: string) => setTaskSheet({ taskId })
  const openNewTask = (defaults?: { listId?: string; dueDate?: string }) =>
    setTaskSheet({ taskId: null, defaults: { listId: defaults?.listId ?? activeListId, dueDate: defaults?.dueDate } })
  const openBlock = (blockId: string) => setBlockSheet({ blockId })
  const openNewBlock = (defaults?: { date?: string; start?: number; mode?: 'weekly' | 'date' }) =>
    setBlockSheet({ blockId: null, defaults: defaults ?? { date: selectedDate } })

  return (
    <div className="sq-rise px-5 pb-6 pt-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.13em] text-muted-foreground">
            <span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-lime ring-2 ring-card-line" />
            planner · yours to shape
          </p>
          <h1 className="sq-display mt-1.5 text-balance text-[34px] leading-[0.95]">{VIEW_HEADLINES[view]}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={openShare}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-card-line bg-lime px-3.5 text-[12.5px] font-extrabold text-lime-ink shadow-[2px_2px_0_0_var(--card-line)] transition hover:brightness-95 active:translate-y-px active:shadow-none"
          >
            <Share2 className="size-4" strokeWidth={2.8} aria-hidden="true" />
            share
          </button>
          <button
            type="button"
            onClick={() => setCustomize({ section: 'schedule' })}
            aria-label="Customize planner"
            className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-card-line bg-card text-foreground transition hover:bg-muted active:translate-y-px"
          >
            <Settings2 className="size-5" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        role="group"
        aria-label="Planner views"
        className="mt-4 grid grid-cols-4 gap-1 rounded-[26px] border-2 border-card-line/15 bg-card p-1"
      >
        {PLANNER_VIEW_META.map((item) => {
          const active = view === item.id
          const Icon = VIEW_ICONS[item.id]
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setView(item.id)}
              className={cn(
                'flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-[20px] px-1 text-[10.5px] font-extrabold tracking-[0.01em] transition active:translate-y-px',
                active ? 'bg-foreground text-background' : 'text-foreground/70 hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className={cn('size-[18px]', active ? 'text-lime' : 'text-foreground/60')} strokeWidth={2.6} aria-hidden="true" />
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="mt-4">
        {view === 'today' ? (
          <TodayPanel
            notify={notify}
            onOpenTask={openTask}
            onNewTask={openNewTask}
            onEditBlock={openBlock}
            onAddBlock={openNewBlock}
            onGoView={setView}
          />
        ) : null}

        {view === 'tasks' ? (
          <TasksPanel
            notify={notify}
            selectedListId={activeListId}
            onSelectList={setSelectedListId}
            onOpenTask={openTask}
            onNewTask={(defaults) => openNewTask({ listId: defaults?.listId ?? activeListId })}
            onOpenCustomize={() => setCustomize({ section: 'lists' })}
          />
        ) : null}

        {view === 'timetable' ? (
          <TimetablePanel
            notify={notify}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onEditBlock={openBlock}
            onAddBlock={openNewBlock}
          />
        ) : null}

        {view === 'calendar' ? (
          <CalendarPanel
            notify={notify}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onOpenTask={openTask}
            onNewTask={(defaults) => openNewTask({ dueDate: defaults?.dueDate ?? selectedDate })}
            onEditBlock={openBlock}
            onAddBlock={openNewBlock}
          />
        ) : null}
      </div>

      {taskSheet ? (
        <TaskSheet
          open
          onClose={() => setTaskSheet(null)}
          taskId={taskSheet.taskId}
          defaults={taskSheet.defaults}
          notify={notify}
        />
      ) : null}

      {blockSheet ? (
        <BlockSheet
          open
          onClose={() => setBlockSheet(null)}
          blockId={blockSheet.blockId}
          defaults={blockSheet.defaults}
          notify={notify}
        />
      ) : null}

      {customize ? (
        <PlannerCustomizeSheet
          open
          onClose={() => setCustomize(null)}
          notify={notify}
          initialSection={customize.section}
        />
      ) : null}

      {shareSheet ? (
        <ShareSheet
          open
          onClose={() => setShareSheet(null)}
          notify={notify}
          initialKind={shareSheet.kind}
          initialListId={shareSheet.listId}
        />
      ) : null}
    </div>
  )
}
