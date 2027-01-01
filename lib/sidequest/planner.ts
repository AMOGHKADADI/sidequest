/**
 * Planner domain: user-owned to-do lists, timetable blocks and planning preferences.
 * Pure functions only (no React, no DOM) so the store, the UI, the server-side state gate
 * and the unit tests all share one definition of the rules.
 */

export const PLANNER_LIMITS = {
  lists: 40,
  categories: 40,
  tasks: 2000,
  blocks: 1000,
  subtasksPerTask: 40,
  tagsPerTask: 12,
  doneLogKeys: 800,
} as const

export const PLANNER_COLORS = ['lime', 'lavender', 'coral', 'sky', 'sun', 'paper'] as const
export type PlannerColor = (typeof PLANNER_COLORS)[number]

export type TaskPriority = 'none' | 'low' | 'medium' | 'high'
export type TaskRecurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly'
export type PlannerBlockKind = 'activity' | 'study' | 'break' | 'routine'
export type PlannerView = 'today' | 'tasks' | 'timetable' | 'calendar'
export type TimeFormat = '12h' | '24h'

export const TASK_PRIORITIES: readonly TaskPriority[] = ['none', 'low', 'medium', 'high']
export const TASK_RECURRENCES: readonly TaskRecurrence[] = ['none', 'daily', 'weekdays', 'weekly', 'monthly']
export const BLOCK_KINDS_IDS: readonly PlannerBlockKind[] = ['activity', 'study', 'break', 'routine']
export const PLANNER_VIEW_IDS: readonly PlannerView[] = ['today', 'tasks', 'timetable', 'calendar']
export const SLOT_MINUTES_OPTIONS = [15, 30, 60] as const
export const REMINDER_CHOICES = [-1, 0, 5, 10, 15, 30, 60, 120, 1440] as const

export interface PlannerList {
  id: string
  name: string
  color: PlannerColor
  createdAt: string
}

export interface PlannerCategory {
  id: string
  name: string
  color: PlannerColor
  createdAt: string
}

export interface PlannerSubtask {
  id: string
  title: string
  done: boolean
  doneAt?: string
}

export interface PlannerTask {
  id: string
  listId: string
  title: string
  notes: string
  done: boolean
  doneAt?: string
  priority: TaskPriority
  categoryId: string
  /** Local date key YYYY-MM-DD, or '' when the task has no deadline. */
  dueDate: string
  /** Local time HH:MM, or '' when the task has no time of day. */
  dueTime: string
  /** Minutes before the due moment to remind. -1 disables the reminder. */
  reminderMinutes: number
  recurrence: TaskRecurrence
  tags: string[]
  subtasks: PlannerSubtask[]
  createdAt: string
  order: number
  /** For a completed recurring task: the id of the next occurrence it spawned. */
  nextId?: string
}

export interface PlannerBlock {
  id: string
  title: string
  note: string
  kind: PlannerBlockKind
  categoryId: string
  color: PlannerColor
  /** Weekdays 0 (Sun) – 6 (Sat) this block recurs on. Empty when `date` is set. */
  days: number[]
  /** One-off date key YYYY-MM-DD. When set it overrides `days`. */
  date: string
  /** Minutes from midnight. */
  start: number
  /** Length in minutes. */
  duration: number
  reminderMinutes: number
  createdAt: string
}

export interface PlannerSettings {
  startHour: number
  endHour: number
  slotMinutes: number
  weekStartsOn: 0 | 1
  timeFormat: TimeFormat
  showCompleted: boolean
  defaultView: PlannerView
}

export interface PlannerState {
  lists: PlannerList[]
  categories: PlannerCategory[]
  tasks: PlannerTask[]
  blocks: PlannerBlock[]
  /** dateKey → number of tasks completed that day (drives progress and streaks). */
  doneLog: Record<string, number>
  settings: PlannerSettings
}

/* ------------------------------------------------------------------ */
/* Presentation metadata                                               */
/* ------------------------------------------------------------------ */

export const COLOR_STYLES: Record<PlannerColor, { bg: string; ink: string; dot: string; soft: string; border: string }> = {
  lime: { bg: 'bg-lime', ink: 'text-lime-ink', dot: 'bg-lime', soft: 'bg-lime/25', border: 'border-lime' },
  lavender: { bg: 'bg-lavender', ink: 'text-lavender-ink', dot: 'bg-lavender', soft: 'bg-lavender/25', border: 'border-lavender' },
  coral: { bg: 'bg-coral', ink: 'text-coral-ink', dot: 'bg-coral', soft: 'bg-coral/25', border: 'border-coral' },
  sky: { bg: 'bg-sky', ink: 'text-sky-ink', dot: 'bg-sky', soft: 'bg-sky/25', border: 'border-sky' },
  sun: { bg: 'bg-sun', ink: 'text-sun-ink', dot: 'bg-sun', soft: 'bg-sun/25', border: 'border-sun' },
  paper: { bg: 'bg-paper-tone', ink: 'text-paper-tone-ink', dot: 'bg-paper-tone', soft: 'bg-paper-tone/40', border: 'border-paper-tone' },
}

export const COLOR_LABELS: Record<PlannerColor, string> = {
  lime: 'Lime',
  lavender: 'Lavender',
  coral: 'Coral',
  sky: 'Sky',
  sun: 'Sun',
  paper: 'Paper',
}

export const PRIORITY_META: Record<TaskPriority, { label: string; short: string; rank: number; dot: string; chip: string }> = {
  none: { label: 'No priority', short: 'none', rank: 0, dot: 'bg-muted-foreground/35', chip: 'bg-muted text-foreground' },
  low: { label: 'Low', short: 'low', rank: 1, dot: 'bg-sky', chip: 'bg-sky text-sky-ink' },
  medium: { label: 'Medium', short: 'med', rank: 2, dot: 'bg-sun', chip: 'bg-sun text-sun-ink' },
  high: { label: 'High', short: 'high', rank: 3, dot: 'bg-coral', chip: 'bg-coral text-coral-ink' },
}

export const RECURRENCE_META: Record<TaskRecurrence, { label: string; short: string }> = {
  none: { label: 'Does not repeat', short: '' },
  daily: { label: 'Every day', short: 'daily' },
  weekdays: { label: 'Weekdays (Mon–Fri)', short: 'weekdays' },
  weekly: { label: 'Every week', short: 'weekly' },
  monthly: { label: 'Every month', short: 'monthly' },
}

export const BLOCK_KIND_META: Record<PlannerBlockKind, { label: string; defaultColor: PlannerColor }> = {
  study: { label: 'Study', defaultColor: 'lavender' },
  activity: { label: 'Activity', defaultColor: 'lime' },
  routine: { label: 'Routine', defaultColor: 'sky' },
  break: { label: 'Break', defaultColor: 'sun' },
}

export const PLANNER_VIEW_META: { id: PlannerView; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'tasks', label: 'Lists' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'calendar', label: 'Month' },
]

export function reminderLabel(minutes: number, subject: 'task' | 'block'): string {
  if (minutes < 0) return 'No reminder'
  if (minutes === 0) return subject === 'task' ? 'At due time' : 'When it starts'
  if (minutes === 1440) return '1 day before'
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes / 60 === 1 ? '' : 's'} before`
  return `${minutes} minutes before`
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAY_NARROW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/* ------------------------------------------------------------------ */
/* Defaults + id helpers                                               */
/* ------------------------------------------------------------------ */

export const DEFAULT_PLANNER_SETTINGS: PlannerSettings = {
  startHour: 6,
  endHour: 23,
  slotMinutes: 30,
  weekStartsOn: 1,
  timeFormat: '12h',
  showCompleted: true,
  defaultView: 'today',
}

const DEFAULT_LISTS: { name: string; color: PlannerColor }[] = [
  { name: 'My Day', color: 'lime' },
  { name: 'School', color: 'sky' },
  { name: 'Life', color: 'lavender' },
]

const DEFAULT_CATEGORIES: { name: string; color: PlannerColor }[] = [
  { name: 'Study', color: 'lavender' },
  { name: 'Health', color: 'coral' },
  { name: 'Chores', color: 'sun' },
  { name: 'Fun', color: 'lime' },
  { name: 'Work', color: 'sky' },
]

export function plannerId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}`
}

export function createInitialPlanner(now: Date = new Date()): PlannerState {
  const createdAt = now.toISOString()
  return {
    lists: DEFAULT_LISTS.map((list, index) => ({ id: `seed-list-${index + 1}`, name: list.name, color: list.color, createdAt })),
    categories: DEFAULT_CATEGORIES.map((category, index) => ({
      id: `seed-cat-${index + 1}`,
      name: category.name,
      color: category.color,
      createdAt,
    })),
    tasks: [],
    blocks: [],
    doneLog: {},
    settings: { ...DEFAULT_PLANNER_SETTINGS },
  }
}

/* ------------------------------------------------------------------ */
/* Small guards + cleaners                                             */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

function cleanLine(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

function cleanBlock(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function cleanColor(value: unknown, fallback: PlannerColor = 'lime'): PlannerColor {
  return typeof value === 'string' && (PLANNER_COLORS as readonly string[]).includes(value) ? (value as PlannerColor) : fallback
}

function cleanPriority(value: unknown): TaskPriority {
  return typeof value === 'string' && (TASK_PRIORITIES as readonly string[]).includes(value) ? (value as TaskPriority) : 'none'
}

function cleanRecurrence(value: unknown): TaskRecurrence {
  return typeof value === 'string' && (TASK_RECURRENCES as readonly string[]).includes(value) ? (value as TaskRecurrence) : 'none'
}

function cleanKind(value: unknown): PlannerBlockKind {
  return typeof value === 'string' && (BLOCK_KINDS_IDS as readonly string[]).includes(value) ? (value as PlannerBlockKind) : 'activity'
}

function cleanView(value: unknown, fallback: PlannerView): PlannerView {
  return typeof value === 'string' && (PLANNER_VIEW_IDS as readonly string[]).includes(value) ? (value as PlannerView) : fallback
}

export function cleanTag(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/^#+/, '').toLowerCase().slice(0, 20) : ''
}

export function cleanTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const tags: string[] = []
  for (const item of value) {
    const tag = cleanTag(item)
    if (tag && !tags.includes(tag)) tags.push(tag)
    if (tags.length >= PLANNER_LIMITS.tagsPerTask) break
  }
  return tags
}

function cleanReminder(value: unknown): number {
  const minutes = typeof value === 'number' ? value : Number(value)
  return (REMINDER_CHOICES as readonly number[]).includes(minutes) ? minutes : -1
}

/* ------------------------------------------------------------------ */
/* Date + time helpers (local timezone, date keys are YYYY-MM-DD)      */
/* ------------------------------------------------------------------ */

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export function dateToKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function keyToDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return false
  return dateToKey(keyToDate(value)) === value
}

export function isTimeString(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value)
}

export function todayKey(now: Date = new Date()): string {
  return dateToKey(now)
}

export function addDaysKey(key: string, days: number): string {
  const date = keyToDate(key)
  date.setDate(date.getDate() + days)
  return dateToKey(date)
}

export function addMonthsKey(key: string, months: number): string {
  const date = keyToDate(key)
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + months)
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, daysInMonth))
  return dateToKey(date)
}

export function weekdayOfKey(key: string): number {
  return keyToDate(key).getDay()
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetweenKeys(from: string, to: string): number {
  const a = Date.UTC(...(from.split('-').map(Number) as [number, number, number]))
  const b = Date.UTC(...(to.split('-').map(Number) as [number, number, number]))
  return Math.round((b - a) / 86_400_000)
}

export function weekStartKey(anchor: string, weekStartsOn: 0 | 1): string {
  const weekday = weekdayOfKey(anchor)
  const offset = (weekday - weekStartsOn + 7) % 7
  return addDaysKey(anchor, -offset)
}

export function weekKeys(anchor: string, weekStartsOn: 0 | 1): string[] {
  const start = weekStartKey(anchor, weekStartsOn)
  return Array.from({ length: 7 }, (_, index) => addDaysKey(start, index))
}

/** 42 date keys (6 rows) covering the month, aligned to the chosen week start. */
export function monthGridKeys(year: number, month: number, weekStartsOn: 0 | 1): string[] {
  const first = dateToKey(new Date(year, month, 1))
  const start = weekStartKey(first, weekStartsOn)
  return Array.from({ length: 42 }, (_, index) => addDaysKey(start, index))
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(year, month + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() }
}

export function weekdayOrder(weekStartsOn: 0 | 1): number[] {
  return weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6]
}

export function formatShortDate(key: string): string {
  return keyToDate(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function formatDayLabel(key: string, today: string): string {
  if (key === today) return 'Today'
  if (key === addDaysKey(today, 1)) return 'Tomorrow'
  if (key === addDaysKey(today, -1)) return 'Yesterday'
  return keyToDate(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function formatLongDate(key: string): string {
  return keyToDate(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function formatMonthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

export function parseTimeToMinutes(value: string): number | null {
  const match = TIME_RE.exec(value)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

export function minutesToTimeInput(minutes: number): string {
  const total = clampInt(minutes, 0, 1439, 0)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function formatMinutes(minutes: number, format: TimeFormat): string {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440
  const hours = Math.floor(total / 60)
  const mins = total % 60
  if (format === '24h') return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
  const suffix = hours >= 12 ? 'pm' : 'am'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hour12}:${String(mins).padStart(2, '0')} ${suffix}`
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  if (hours === 0) return `${mins}m`
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`
}

export function snapMinutes(minutes: number, slot: number, mode: 'round' | 'floor' = 'round'): number {
  const step = Math.max(5, slot)
  const value = mode === 'floor' ? Math.floor(minutes / step) * step : Math.round(minutes / step) * step
  return clampInt(value, 0, 1439, 0)
}

/* ------------------------------------------------------------------ */
/* Recurrence                                                          */
/* ------------------------------------------------------------------ */

export function nextRecurrenceKey(fromKey: string, recurrence: TaskRecurrence): string {
  const base = isDateKey(fromKey) ? fromKey : todayKey()
  if (recurrence === 'daily') return addDaysKey(base, 1)
  if (recurrence === 'weekdays') {
    let next = addDaysKey(base, 1)
    while (weekdayOfKey(next) === 0 || weekdayOfKey(next) === 6) next = addDaysKey(next, 1)
    return next
  }
  if (recurrence === 'weekly') return addDaysKey(base, 7)
  if (recurrence === 'monthly') return addMonthsKey(base, 1)
  return base
}

/* ------------------------------------------------------------------ */
/* Sanitizer — turns stored/legacy documents into a valid planner       */
/* ------------------------------------------------------------------ */

function sanitizeSettings(value: unknown): PlannerSettings {
  const source = isRecord(value) ? value : {}
  const startHour = clampInt(source.startHour, 0, 22, DEFAULT_PLANNER_SETTINGS.startHour)
  const endHour = clampInt(source.endHour, startHour + 2, 24, Math.max(startHour + 2, DEFAULT_PLANNER_SETTINGS.endHour))
  const slot = Number(source.slotMinutes)
  return {
    startHour,
    endHour,
    slotMinutes: (SLOT_MINUTES_OPTIONS as readonly number[]).includes(slot) ? slot : DEFAULT_PLANNER_SETTINGS.slotMinutes,
    weekStartsOn: source.weekStartsOn === 0 ? 0 : 1,
    timeFormat: source.timeFormat === '24h' ? '24h' : '12h',
    showCompleted: source.showCompleted !== false,
    defaultView: cleanView(source.defaultView, DEFAULT_PLANNER_SETTINGS.defaultView),
  }
}

function sanitizeSubtasks(value: unknown): PlannerSubtask[] {
  if (!Array.isArray(value)) return []
  const subtasks: PlannerSubtask[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    const title = cleanLine(item.title, 120)
    if (!title) continue
    const done = item.done === true
    subtasks.push({
      id: typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 60 ? item.id : plannerId('sub'),
      title,
      done,
      ...(done && typeof item.doneAt === 'string' && item.doneAt.length <= 40 ? { doneAt: item.doneAt } : {}),
    })
    if (subtasks.length >= PLANNER_LIMITS.subtasksPerTask) break
  }
  return subtasks
}

export function sanitizePlanner(value: unknown): PlannerState {
  if (!isRecord(value)) return createInitialPlanner()
  const now = new Date()
  const createdAt = now.toISOString()
  const fallback = createInitialPlanner(now)

  const lists: PlannerList[] = []
  if (Array.isArray(value.lists)) {
    for (const item of value.lists) {
      if (!isRecord(item)) continue
      const name = cleanLine(item.name, 40)
      if (!name) continue
      lists.push({
        id: typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 60 ? item.id : plannerId('list'),
        name,
        color: cleanColor(item.color),
        createdAt: typeof item.createdAt === 'string' && item.createdAt.length <= 40 ? item.createdAt : createdAt,
      })
      if (lists.length >= PLANNER_LIMITS.lists) break
    }
  }
  const safeLists = lists.length > 0 ? lists : fallback.lists

  const categories: PlannerCategory[] = []
  if (Array.isArray(value.categories)) {
    for (const item of value.categories) {
      if (!isRecord(item)) continue
      const name = cleanLine(item.name, 40)
      if (!name) continue
      categories.push({
        id: typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 60 ? item.id : plannerId('cat'),
        name,
        color: cleanColor(item.color),
        createdAt: typeof item.createdAt === 'string' && item.createdAt.length <= 40 ? item.createdAt : createdAt,
      })
      if (categories.length >= PLANNER_LIMITS.categories) break
    }
  }
  const categoryIds = new Set(categories.map((category) => category.id))
  const listIds = new Set(safeLists.map((list) => list.id))

  const tasks: PlannerTask[] = []
  if (Array.isArray(value.tasks)) {
    for (const item of value.tasks) {
      if (!isRecord(item)) continue
      const title = cleanLine(item.title, 120)
      if (!title) continue
      const done = item.done === true
      const dueDate = isDateKey(item.dueDate) ? item.dueDate : ''
      const dueTime = dueDate && isTimeString(item.dueTime) ? item.dueTime : ''
      const recurrence = cleanRecurrence(item.recurrence)
      tasks.push({
        id: typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 60 ? item.id : plannerId('task'),
        listId: typeof item.listId === 'string' && listIds.has(item.listId) ? item.listId : safeLists[0].id,
        title,
        notes: cleanBlock(item.notes, 500),
        done,
        ...(done && typeof item.doneAt === 'string' && item.doneAt.length <= 40 ? { doneAt: item.doneAt } : {}),
        priority: cleanPriority(item.priority),
        categoryId: typeof item.categoryId === 'string' && categoryIds.has(item.categoryId) ? item.categoryId : '',
        dueDate: recurrence !== 'none' && !dueDate ? dateToKey(now) : dueDate,
        dueTime,
        reminderMinutes: dueDate && dueTime ? cleanReminder(item.reminderMinutes) : -1,
        recurrence,
        tags: cleanTags(item.tags),
        subtasks: sanitizeSubtasks(item.subtasks),
        createdAt: typeof item.createdAt === 'string' && item.createdAt.length <= 40 ? item.createdAt : createdAt,
        order: clampInt(item.order, 0, 100_000, tasks.length),
        ...(typeof item.nextId === 'string' && item.nextId.length > 0 && item.nextId.length <= 60 ? { nextId: item.nextId } : {}),
      })
      if (tasks.length >= PLANNER_LIMITS.tasks) break
    }
  }

  const blocks: PlannerBlock[] = []
  if (Array.isArray(value.blocks)) {
    for (const item of value.blocks) {
      if (!isRecord(item)) continue
      const title = cleanLine(item.title, 80)
      if (!title) continue
      const date = isDateKey(item.date) ? item.date : ''
      const days = Array.isArray(item.days)
        ? Array.from(
            new Set(
              item.days.filter((day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6),
            ),
          ).sort((a, b) => a - b)
        : []
      if (!date && days.length === 0) continue
      const start = clampInt(item.start, 0, 1435, 9 * 60)
      const duration = clampInt(item.duration, 5, 1440 - start, Math.min(60, 1440 - start))
      const kind = cleanKind(item.kind)
      blocks.push({
        id: typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 60 ? item.id : plannerId('block'),
        title,
        note: cleanBlock(item.note, 300),
        kind,
        categoryId: typeof item.categoryId === 'string' && categoryIds.has(item.categoryId) ? item.categoryId : '',
        color: cleanColor(item.color, BLOCK_KIND_META[kind].defaultColor),
        days: date ? [] : days,
        date,
        start,
        duration,
        reminderMinutes: cleanReminder(item.reminderMinutes),
        createdAt: typeof item.createdAt === 'string' && item.createdAt.length <= 40 ? item.createdAt : createdAt,
      })
      if (blocks.length >= PLANNER_LIMITS.blocks) break
    }
  }

  const doneLog: Record<string, number> = {}
  if (isRecord(value.doneLog)) {
    let keys = 0
    for (const [day, count] of Object.entries(value.doneLog)) {
      if (!isDateKey(day)) continue
      const value = clampInt(count, 0, 10_000, 0)
      if (value <= 0) continue
      doneLog[day] = value
      keys += 1
      if (keys >= PLANNER_LIMITS.doneLogKeys) break
    }
  }

  return { lists: safeLists, categories, tasks, blocks, doneLog, settings: sanitizeSettings(value.settings) }
}

/* ------------------------------------------------------------------ */
/* Pure mutations — the store calls these inside setState              */
/* ------------------------------------------------------------------ */

export function findTask(planner: PlannerState, id: string): PlannerTask | undefined {
  return planner.tasks.find((task) => task.id === id)
}

function priorityRank(priority: TaskPriority): number {
  return PRIORITY_META[priority].rank
}

function sortByOrder(tasks: PlannerTask[]): PlannerTask[] {
  return [...tasks].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt))
}

function reassignActiveOrders(planner: PlannerState, listId: string, orderedActiveIds: string[]): PlannerTask[] {
  const listTasks = planner.tasks.filter((task) => task.listId === listId)
  const active = sortByOrder(listTasks.filter((task) => !task.done))
  const activeIds = new Set(active.map((task) => task.id))
  const order: string[] = []
  for (const id of orderedActiveIds) {
    if (activeIds.has(id) && !order.includes(id)) order.push(id)
  }
  for (const task of active) {
    if (!order.includes(task.id)) order.push(task.id)
  }
  const done = listTasks.filter((task) => task.done).sort((a, b) => a.order - b.order)
  const map = new Map<string, number>()
  order.forEach((id, index) => map.set(id, index))
  done.forEach((task, index) => map.set(task.id, order.length + index))
  return planner.tasks.map((task) => (map.has(task.id) ? { ...task, order: map.get(task.id) as number } : task))
}

export function addList(
  planner: PlannerState,
  input: { name: string; color?: PlannerColor },
  nowIso: string = new Date().toISOString(),
): { planner: PlannerState; id: string } {
  if (planner.lists.length >= PLANNER_LIMITS.lists) return { planner, id: '' }
  const name = cleanLine(input.name, 40)
  if (!name) return { planner, id: '' }
  const duplicate = planner.lists.some((list) => list.name.toLowerCase() === name.toLowerCase())
  if (duplicate) return { planner, id: '' }
  const list: PlannerList = { id: plannerId('list'), name, color: cleanColor(input.color), createdAt: nowIso }
  return { planner: { ...planner, lists: [...planner.lists, list] }, id: list.id }
}

export function updateList(planner: PlannerState, id: string, patch: { name?: string; color?: PlannerColor }): PlannerState {
  const current = planner.lists.find((list) => list.id === id)
  if (!current) return planner
  let name = current.name
  if (patch.name !== undefined) {
    const next = cleanLine(patch.name, 40)
    if (!next) return planner
    if (planner.lists.some((list) => list.id !== id && list.name.toLowerCase() === next.toLowerCase())) return planner
    name = next
  }
  return {
    ...planner,
    lists: planner.lists.map((list) =>
      list.id === id ? { ...list, name, color: patch.color !== undefined ? cleanColor(patch.color, list.color) : list.color } : list,
    ),
  }
}

export function deleteList(planner: PlannerState, id: string): PlannerState {
  if (planner.lists.length <= 1) return planner
  if (!planner.lists.some((list) => list.id === id)) return planner
  return {
    ...planner,
    lists: planner.lists.filter((list) => list.id !== id),
    tasks: planner.tasks.filter((task) => task.listId !== id),
  }
}

export function addCategory(
  planner: PlannerState,
  input: { name: string; color?: PlannerColor },
  nowIso: string = new Date().toISOString(),
): { planner: PlannerState; id: string } {
  if (planner.categories.length >= PLANNER_LIMITS.categories) return { planner, id: '' }
  const name = cleanLine(input.name, 40)
  if (!name) return { planner, id: '' }
  if (planner.categories.some((category) => category.name.toLowerCase() === name.toLowerCase())) return { planner, id: '' }
  const category: PlannerCategory = { id: plannerId('cat'), name, color: cleanColor(input.color), createdAt: nowIso }
  return { planner: { ...planner, categories: [...planner.categories, category] }, id: category.id }
}

export function updateCategory(
  planner: PlannerState,
  id: string,
  patch: { name?: string; color?: PlannerColor },
): PlannerState {
  const current = planner.categories.find((category) => category.id === id)
  if (!current) return planner
  let name = current.name
  if (patch.name !== undefined) {
    const next = cleanLine(patch.name, 40)
    if (!next) return planner
    if (planner.categories.some((category) => category.id !== id && category.name.toLowerCase() === next.toLowerCase())) {
      return planner
    }
    name = next
  }
  return {
    ...planner,
    categories: planner.categories.map((category) =>
      category.id === id
        ? { ...category, name, color: patch.color !== undefined ? cleanColor(patch.color, category.color) : category.color }
        : category,
    ),
  }
}

export function deleteCategory(planner: PlannerState, id: string): PlannerState {
  if (!planner.categories.some((category) => category.id === id)) return planner
  return {
    ...planner,
    categories: planner.categories.filter((category) => category.id !== id),
    tasks: planner.tasks.map((task) => (task.categoryId === id ? { ...task, categoryId: '' } : task)),
    blocks: planner.blocks.map((block) => (block.categoryId === id ? { ...block, categoryId: '' } : block)),
  }
}

export interface NewTaskInput {
  listId: string
  title: string
  notes?: string
  priority?: TaskPriority
  categoryId?: string
  dueDate?: string
  dueTime?: string
  reminderMinutes?: number
  recurrence?: TaskRecurrence
  tags?: string[]
  subtasks?: { title: string; done?: boolean }[]
}

export function addTask(
  planner: PlannerState,
  input: NewTaskInput,
  nowIso: string = new Date().toISOString(),
): { planner: PlannerState; id: string } {
  if (planner.tasks.length >= PLANNER_LIMITS.tasks) return { planner, id: '' }
  const title = cleanLine(input.title, 120)
  if (!title) return { planner, id: '' }
  const listId = planner.lists.some((list) => list.id === input.listId) ? input.listId : planner.lists[0].id
  const recurrence = cleanRecurrence(input.recurrence)
  const today = dateToKey(new Date(nowIso))
  const dueDate = isDateKey(input.dueDate) ? input.dueDate : recurrence !== 'none' ? today : ''
  const dueTime = dueDate && isTimeString(input.dueTime) ? input.dueTime : ''
  const categoryId =
    typeof input.categoryId === 'string' && planner.categories.some((category) => category.id === input.categoryId)
      ? input.categoryId
      : ''
  const subtasks: PlannerSubtask[] = []
  for (const subtask of input.subtasks ?? []) {
    const subtaskTitle = cleanLine(subtask.title, 120)
    if (!subtaskTitle) continue
    subtasks.push({ id: plannerId('sub'), title: subtaskTitle, done: subtask.done === true })
    if (subtasks.length >= PLANNER_LIMITS.subtasksPerTask) break
  }
  const task: PlannerTask = {
    id: plannerId('task'),
    listId,
    title,
    notes: cleanBlock(input.notes, 500),
    done: false,
    priority: cleanPriority(input.priority),
    categoryId,
    dueDate,
    dueTime,
    reminderMinutes: dueDate && dueTime ? cleanReminder(input.reminderMinutes) : -1,
    recurrence,
    tags: cleanTags(input.tags),
    subtasks,
    createdAt: nowIso,
    order: 0,
  }
  const nextTasks = reassignActiveOrders({ ...planner, tasks: [...planner.tasks, task] }, listId, [task.id])
  return { planner: { ...planner, tasks: nextTasks }, id: task.id }
}

export type TaskPatch = Partial<Omit<PlannerTask, 'id' | 'createdAt' | 'nextId'>>

export function updateTask(planner: PlannerState, id: string, patch: TaskPatch, today: string = dateToKey(new Date())): PlannerState {
  const current = findTask(planner, id)
  if (!current) return planner
  const next: PlannerTask = { ...current }

  if (patch.title !== undefined) {
    const title = cleanLine(patch.title, 120)
    if (title) next.title = title
  }
  if (patch.notes !== undefined) next.notes = cleanBlock(patch.notes, 500)
  if (patch.listId !== undefined && planner.lists.some((list) => list.id === patch.listId)) next.listId = patch.listId
  if (patch.priority !== undefined) next.priority = cleanPriority(patch.priority)
  if (patch.categoryId !== undefined) {
    next.categoryId = planner.categories.some((category) => category.id === patch.categoryId) ? patch.categoryId : ''
  }
  if (patch.tags !== undefined) next.tags = cleanTags(patch.tags)
  if (patch.subtasks !== undefined) next.subtasks = sanitizeSubtasks(patch.subtasks)
  if (patch.recurrence !== undefined) next.recurrence = cleanRecurrence(patch.recurrence)

  if (patch.dueDate !== undefined) next.dueDate = isDateKey(patch.dueDate) ? patch.dueDate : ''
  if (patch.dueTime !== undefined) next.dueTime = isTimeString(patch.dueTime) ? patch.dueTime : ''
  if (!next.dueDate) next.dueTime = ''
  if (patch.reminderMinutes !== undefined) next.reminderMinutes = cleanReminder(patch.reminderMinutes)
  if (next.recurrence !== 'none' && !next.dueDate) next.dueDate = isDateKey(today) ? today : dateToKey(new Date())
  if (!next.dueDate || !next.dueTime) next.reminderMinutes = -1

  let tasks = planner.tasks.map((task) => (task.id === id ? next : task))
  if (patch.order === undefined && next.listId !== current.listId) {
    tasks = reassignActiveOrders({ ...planner, tasks }, next.listId, [id])
  }
  return { ...planner, tasks }
}

function changeDoneLog(doneLog: Record<string, number>, day: string, delta: number): Record<string, number> {
  const next = { ...doneLog }
  const value = (next[day] ?? 0) + delta
  if (value <= 0) delete next[day]
  else next[day] = value
  return next
}

function pruneOldRecurringDone(tasks: PlannerTask[], now: Date): PlannerTask[] {
  const cutoff = now.getTime() - 14 * 86_400_000
  return tasks.filter((task) => {
    if (!task.done || task.recurrence === 'none' || !task.doneAt) return true
    const doneAt = new Date(task.doneAt).getTime()
    return Number.isNaN(doneAt) || doneAt >= cutoff
  })
}

export function toggleTask(planner: PlannerState, taskId: string, now: Date = new Date()): { planner: PlannerState; done: boolean } {
  const task = findTask(planner, taskId)
  if (!task) return { planner, done: false }
  const today = dateToKey(now)
  const nowIso = now.toISOString()

  if (!task.done) {
    if (task.recurrence === 'none') {
      const tasks = planner.tasks.map((item) => (item.id === taskId ? { ...item, done: true, doneAt: nowIso } : item))
      return { planner: { ...planner, tasks, doneLog: changeDoneLog(planner.doneLog, today, 1) }, done: true }
    }
    const nextDue = nextRecurrenceKey(task.dueDate || today, task.recurrence)
    const occurrence: PlannerTask = {
      ...task,
      id: plannerId('task'),
      done: false,
      dueDate: nextDue,
      subtasks: task.subtasks.map((subtask) => ({ id: plannerId('sub'), title: subtask.title, done: false })),
      createdAt: nowIso,
    }
    delete occurrence.doneAt
    delete occurrence.nextId
    let tasks = planner.tasks.flatMap((item) =>
      item.id === taskId ? [{ ...item, done: true, doneAt: nowIso, nextId: occurrence.id }, occurrence] : [item],
    )
    tasks = reassignActiveOrders({ ...planner, tasks }, task.listId, [occurrence.id])
    tasks = pruneOldRecurringDone(tasks, now)
    return { planner: { ...planner, tasks, doneLog: changeDoneLog(planner.doneLog, today, 1) }, done: true }
  }

  // Undo completion: remove the next occurrence this task spawned, and step the counter back.
  const spawned = task.nextId ? planner.tasks.find((item) => item.id === task.nextId && !item.done) : undefined
  const tasks = planner.tasks
    .filter((item) => !spawned || item.id !== spawned.id)
    .map((item) => {
      if (item.id !== taskId) return item
      const restored: PlannerTask = { ...item, done: false }
      delete restored.doneAt
      delete restored.nextId
      return restored
    })
  const doneDay = task.doneAt ? dateToKey(new Date(task.doneAt)) : today
  return { planner: { ...planner, tasks, doneLog: changeDoneLog(planner.doneLog, doneDay, -1) }, done: false }
}

export function deleteTask(planner: PlannerState, id: string): PlannerState {
  return { ...planner, tasks: planner.tasks.filter((task) => task.id !== id) }
}

export function reorderTasks(planner: PlannerState, listId: string, orderedActiveIds: string[]): PlannerState {
  return { ...planner, tasks: reassignActiveOrders(planner, listId, orderedActiveIds) }
}

export function addSubtask(planner: PlannerState, taskId: string, titleInput: string, nowIso: string = new Date().toISOString()): PlannerState {
  const title = cleanLine(titleInput, 120)
  if (!title) return planner
  return {
    ...planner,
    tasks: planner.tasks.map((task) => {
      if (task.id !== taskId || task.subtasks.length >= PLANNER_LIMITS.subtasksPerTask) return task
      return { ...task, subtasks: [...task.subtasks, { id: plannerId('sub'), title, done: false }] }
    }),
  }
}

export function toggleSubtask(
  planner: PlannerState,
  taskId: string,
  subtaskId: string,
  nowIso: string = new Date().toISOString(),
): PlannerState {
  return {
    ...planner,
    tasks: planner.tasks.map((task) => {
      if (task.id !== taskId) return task
      return {
        ...task,
        subtasks: task.subtasks.map((subtask) => {
          if (subtask.id !== subtaskId) return subtask
          const done = !subtask.done
          const next: PlannerSubtask = { ...subtask, done }
          if (done) next.doneAt = nowIso
          else delete next.doneAt
          return next
        }),
      }
    }),
  }
}

export function deleteSubtask(planner: PlannerState, taskId: string, subtaskId: string): PlannerState {
  return {
    ...planner,
    tasks: planner.tasks.map((task) =>
      task.id === taskId ? { ...task, subtasks: task.subtasks.filter((subtask) => subtask.id !== subtaskId) } : task,
    ),
  }
}

export function moveTaskToDate(planner: PlannerState, taskId: string, dateKey: string): PlannerState {
  if (!isDateKey(dateKey)) return planner
  return {
    ...planner,
    tasks: planner.tasks.map((task) => (task.id === taskId ? { ...task, dueDate: dateKey } : task)),
  }
}

export function removeTagEverywhere(planner: PlannerState, tagInput: string): PlannerState {
  const tag = cleanTag(tagInput)
  if (!tag) return planner
  return {
    ...planner,
    tasks: planner.tasks.map((task) =>
      task.tags.includes(tag) ? { ...task, tags: task.tags.filter((item) => item !== tag) } : task,
    ),
  }
}

export function allTags(planner: PlannerState): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const task of planner.tasks) {
    for (const tag of task.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}

/* ------------------------------------------------------------------ */
/* Quick add — "math homework !high #school @tomorrow"                 */
/* ------------------------------------------------------------------ */

export interface QuickAddResult {
  title: string
  priority: TaskPriority
  tags: string[]
  dueDate: string
}

const WEEKDAY_TOKENS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
}

function resolveDateToken(token: string, today: string): string {
  if (token === 'today' || token === 'tod') return today
  if (token === 'tomorrow' || token === 'tom' || token === 'tmr') return addDaysKey(today, 1)
  if (token === 'yesterday' || token === 'yest') return addDaysKey(today, -1)
  if (token === 'nextweek') return addDaysKey(today, 7)
  if (isDateKey(token)) return token
  const weekday = WEEKDAY_TOKENS[token]
  if (weekday !== undefined) {
    const delta = (weekday - weekdayOfKey(today) + 7) % 7
    return addDaysKey(today, delta)
  }
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(token)
  if (match) {
    const now = keyToDate(today)
    const candidate = dateToKey(new Date(now.getFullYear(), Number(match[1]) - 1, Number(match[2])))
    return isDateKey(candidate) && candidate >= today ? candidate : addDaysKey(candidate, 365)
  }
  return ''
}

export function parseQuickAdd(input: string, today: string): QuickAddResult | null {
  const words: string[] = []
  const tags: string[] = []
  let priority: TaskPriority = 'none'
  let dueDate = ''
  for (const raw of input.trim().split(/\s+/)) {
    if (!raw) continue
    const lower = raw.toLowerCase()
    if (raw.length > 1 && raw.startsWith('#')) {
      const tag = cleanTag(raw)
      if (tag && !tags.includes(tag) && tags.length < PLANNER_LIMITS.tagsPerTask) tags.push(tag)
      continue
    }
    if (lower === '!!!' || lower === '!high' || lower === '!urgent') {
      priority = 'high'
      continue
    }
    if (lower === '!!' || lower === '!medium' || lower === '!med') {
      priority = 'medium'
      continue
    }
    if (lower === '!' || lower === '!low') {
      priority = 'low'
      continue
    }
    if (lower === '!none' || lower === '!-') {
      priority = 'none'
      continue
    }
    if (raw.length > 1 && raw.startsWith('@')) {
      const resolved = resolveDateToken(lower.slice(1), today)
      if (resolved) {
        dueDate = resolved
        continue
      }
    }
    words.push(raw)
  }
  const title = words.join(' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  if (!title) return null
  return { title, priority, tags, dueDate }
}

export function quickAddTask(
  planner: PlannerState,
  listId: string,
  text: string,
  now: Date = new Date(),
  defaultDueDate = '',
): { planner: PlannerState; id: string; result: QuickAddResult } | null {
  const today = dateToKey(now)
  const result = parseQuickAdd(text, today)
  if (!result) return null
  const dueDate = result.dueDate || (isDateKey(defaultDueDate) ? defaultDueDate : '')
  const added = addTask(
    planner,
    {
      listId,
      title: result.title,
      priority: result.priority,
      tags: result.tags,
      dueDate,
    },
    now.toISOString(),
  )
  if (!added.id) return null
  return { planner: added.planner, id: added.id, result }
}

/* ------------------------------------------------------------------ */
/* Timetable blocks                                                    */
/* ------------------------------------------------------------------ */

export interface NewBlockInput {
  title: string
  note?: string
  kind?: PlannerBlockKind
  categoryId?: string
  color?: PlannerColor
  days?: number[]
  date?: string
  start: number
  duration: number
  reminderMinutes?: number
}

function cleanDays(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  return Array.from(
    new Set(value.filter((day): day is number => typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6)),
  ).sort((a, b) => a - b)
}

export function addBlock(
  planner: PlannerState,
  input: NewBlockInput,
  nowIso: string = new Date().toISOString(),
): { planner: PlannerState; id: string } {
  if (planner.blocks.length >= PLANNER_LIMITS.blocks) return { planner, id: '' }
  const title = cleanLine(input.title, 80)
  if (!title) return { planner, id: '' }
  const date = isDateKey(input.date) ? input.date : ''
  const days = date ? [] : cleanDays(input.days)
  if (!date && days.length === 0) return { planner, id: '' }
  const start = clampInt(input.start, 0, 1435, 9 * 60)
  const duration = clampInt(input.duration, 5, 1440 - start, Math.min(60, 1440 - start))
  const kind = cleanKind(input.kind)
  const category =
    typeof input.categoryId === 'string' ? planner.categories.find((item) => item.id === input.categoryId) : undefined
  const color = cleanColor(input.color ?? category?.color, BLOCK_KIND_META[kind].defaultColor)
  const block: PlannerBlock = {
    id: plannerId('block'),
    title,
    note: cleanBlock(input.note, 300),
    kind,
    categoryId: category?.id ?? '',
    color,
    days,
    date,
    start,
    duration,
    reminderMinutes: cleanReminder(input.reminderMinutes),
    createdAt: nowIso,
  }
  return { planner: { ...planner, blocks: [...planner.blocks, block] }, id: block.id }
}

export type BlockPatch = Partial<Omit<PlannerBlock, 'id' | 'createdAt'>>

export function updateBlock(planner: PlannerState, id: string, patch: BlockPatch): PlannerState {
  const current = planner.blocks.find((block) => block.id === id)
  if (!current) return planner
  const next: PlannerBlock = { ...current }

  if (patch.title !== undefined) {
    const title = cleanLine(patch.title, 80)
    if (title) next.title = title
  }
  if (patch.note !== undefined) next.note = cleanBlock(patch.note, 300)
  if (patch.kind !== undefined) next.kind = cleanKind(patch.kind)
  if (patch.categoryId !== undefined) {
    next.categoryId = planner.categories.some((category) => category.id === patch.categoryId) ? patch.categoryId : ''
  }
  if (patch.color !== undefined) next.color = cleanColor(patch.color, next.color)
  if (patch.start !== undefined) next.start = clampInt(patch.start, 0, 1435, next.start)
  if (patch.duration !== undefined) next.duration = clampInt(patch.duration, 5, 1440, next.duration)
  if (next.start > 1435) next.start = 1435
  if (next.start + next.duration > 1440) next.duration = Math.max(5, 1440 - next.start)
  if (patch.reminderMinutes !== undefined) next.reminderMinutes = cleanReminder(patch.reminderMinutes)

  const wantsDate = patch.date !== undefined
  const wantsDays = patch.days !== undefined
  if (wantsDate) {
    const date = isDateKey(patch.date) ? patch.date : ''
    if (date) {
      next.date = date
      next.days = []
    } else {
      next.date = ''
    }
  }
  if (wantsDays) {
    const days = cleanDays(patch.days)
    if (days.length > 0) {
      next.days = days
      next.date = ''
    } else if (next.date) {
      next.days = []
    }
  }
  if (!next.date && next.days.length === 0) return planner
  return { ...planner, blocks: planner.blocks.map((block) => (block.id === id ? next : block)) }
}

export function deleteBlock(planner: PlannerState, id: string): PlannerState {
  return { ...planner, blocks: planner.blocks.filter((block) => block.id !== id) }
}

/** Drag-and-drop reschedule: vertical move updates `start`, horizontal move updates `date`/weekday. */
export function moveBlock(
  planner: PlannerState,
  id: string,
  move: { start?: number; date?: string; weekday?: number },
): PlannerState {
  const block = planner.blocks.find((item) => item.id === id)
  if (!block) return planner
  const slot = planner.settings.slotMinutes
  const next: PlannerBlock = { ...block }
  if (move.start !== undefined) {
    const snapped = snapMinutes(move.start, slot)
    next.start = clampInt(snapped, 0, 1440 - next.duration, next.start)
  }
  if (move.date !== undefined && isDateKey(move.date)) {
    next.date = move.date
    next.days = []
  } else if (move.weekday !== undefined && move.weekday >= 0 && move.weekday <= 6 && !block.date && block.days.length === 1) {
    next.days = [move.weekday]
  }
  return { ...planner, blocks: planner.blocks.map((item) => (item.id === id ? next : item)) }
}

export function updateSettings(planner: PlannerState, patch: Partial<PlannerSettings>): PlannerState {
  const current = planner.settings
  const startHour = patch.startHour !== undefined ? clampInt(patch.startHour, 0, 22, current.startHour) : current.startHour
  let endHour = patch.endHour !== undefined ? clampInt(patch.endHour, 1, 24, current.endHour) : current.endHour
  if (endHour <= startHour + 1) endHour = Math.min(24, startHour + 2)
  const slot = Number(patch.slotMinutes ?? current.slotMinutes)
  const next: PlannerSettings = {
    startHour,
    endHour,
    slotMinutes: (SLOT_MINUTES_OPTIONS as readonly number[]).includes(slot) ? slot : current.slotMinutes,
    weekStartsOn: patch.weekStartsOn !== undefined ? (patch.weekStartsOn === 0 ? 0 : 1) : current.weekStartsOn,
    timeFormat: patch.timeFormat !== undefined ? (patch.timeFormat === '24h' ? '24h' : '12h') : current.timeFormat,
    showCompleted: patch.showCompleted !== undefined ? patch.showCompleted === true : current.showCompleted,
    defaultView: patch.defaultView !== undefined ? cleanView(patch.defaultView, current.defaultView) : current.defaultView,
  }
  return { ...planner, settings: next }
}

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

export function tasksForList(planner: PlannerState, listId: string): { active: PlannerTask[]; done: PlannerTask[] } {
  const listTasks = planner.tasks.filter((task) => task.listId === listId)
  const active = sortByOrder(listTasks.filter((task) => !task.done))
  const done = listTasks
    .filter((task) => task.done)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '') || a.order - b.order)
  return { active, done }
}

function compareToday(a: PlannerTask, b: PlannerTask): number {
  const aTime = a.dueTime || '99:99'
  const bTime = b.dueTime || '99:99'
  if (aTime !== bTime) return aTime.localeCompare(bTime)
  const rank = priorityRank(b.priority) - priorityRank(a.priority)
  if (rank !== 0) return rank
  return a.order - b.order || a.createdAt.localeCompare(b.createdAt)
}

export function todayTasks(planner: PlannerState, today: string): { overdue: PlannerTask[]; due: PlannerTask[] } {
  const overdue: PlannerTask[] = []
  const due: PlannerTask[] = []
  for (const task of planner.tasks) {
    if (task.done || !task.dueDate) continue
    if (task.dueDate < today) overdue.push(task)
    else if (task.dueDate === today) due.push(task)
  }
  overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || compareToday(a, b))
  due.sort(compareToday)
  return { overdue, due }
}

export function upcomingDeadlines(planner: PlannerState, today: string, withinDays: number): PlannerTask[] {
  const limit = addDaysKey(today, withinDays)
  return planner.tasks
    .filter((task) => !task.done && task.dueDate && task.dueDate > today && task.dueDate <= limit)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || compareToday(a, b))
}

export function blockOccursOn(block: PlannerBlock, dateKey: string): boolean {
  if (block.date) return block.date === dateKey
  return block.days.includes(weekdayOfKey(dateKey))
}

export function blocksOnDate(planner: PlannerState, dateKey: string): PlannerBlock[] {
  return planner.blocks
    .filter((block) => blockOccursOn(block, dateKey))
    .sort((a, b) => a.start - b.start || b.duration - a.duration)
}

export interface LaidOutBlock {
  block: PlannerBlock
  lane: number
  lanes: number
}

/** Assigns side-by-side lanes to overlapping blocks in a single day. */
export function layoutDayBlocks(blocks: PlannerBlock[]): LaidOutBlock[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || b.duration - a.duration)
  const result: LaidOutBlock[] = []
  let cluster: LaidOutBlock[] = []
  let clusterEnd = -1

  const flush = () => {
    if (cluster.length === 0) return
    const laneCount = Math.max(...cluster.map((item) => item.lane)) + 1
    for (const item of cluster) result.push({ block: item.block, lane: item.lane, lanes: laneCount })
    cluster = []
    clusterEnd = -1
  }

  for (const block of sorted) {
    const end = block.start + block.duration
    if (cluster.length > 0 && block.start >= clusterEnd) flush()
    const used = new Set(cluster.filter((item) => item.block.start + item.block.duration > block.start).map((item) => item.lane))
    let lane = 0
    while (used.has(lane)) lane += 1
    cluster.push({ block, lane, lanes: 1 })
    clusterEnd = Math.max(clusterEnd, end)
  }
  flush()
  return result
}

export function blocksOverlapping(
  planner: PlannerState,
  candidate: { id?: string; start: number; duration: number; days: number[]; date: string },
): PlannerBlock[] {
  const end = candidate.start + candidate.duration
  return planner.blocks.filter((block) => {
    if (candidate.id && block.id === candidate.id) return false
    const sharesDay = candidate.date
      ? blockOccursOn(block, candidate.date)
      : candidate.days.some((day) => (block.date ? weekdayOfKey(block.date) === day : block.days.includes(day)))
    if (!sharesDay) return false
    const blockEnd = block.start + block.duration
    return block.start < end && blockEnd > candidate.start
  })
}

export interface PlannerProgress {
  todayDone: number
  todayRemaining: number
  todayPercent: number
  overdueCount: number
  plannedMinutesToday: number
  blocksToday: number
  week: { day: string; count: number }[]
  weekDone: number
  activeTotal: number
}

export function plannerProgress(planner: PlannerState, today: string): PlannerProgress {
  const { overdue, due } = todayTasks(planner, today)
  const todayDone = planner.doneLog[today] ?? 0
  const todayRemaining = overdue.length + due.length
  const total = todayDone + todayRemaining
  const blocks = blocksOnDate(planner, today)
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = addDaysKey(today, index - 6)
    return { day, count: planner.doneLog[day] ?? 0 }
  })
  return {
    todayDone,
    todayRemaining,
    todayPercent: total === 0 ? 0 : Math.round((todayDone / total) * 100),
    overdueCount: overdue.length,
    plannedMinutesToday: blocks.reduce((sum, block) => sum + block.duration, 0),
    blocksToday: blocks.length,
    week,
    weekDone: week.reduce((sum, item) => sum + item.count, 0),
    activeTotal: planner.tasks.filter((task) => !task.done).length,
  }
}

export interface PlannerReminder {
  key: string
  kind: 'task' | 'block'
  id: string
  title: string
  detail: string
}

/** Reminders whose moment has arrived within the trailing window (fired once by the app). */
export function collectPlannerReminders(planner: PlannerState, now: Date = new Date(), windowMinutes = 15): PlannerReminder[] {
  const nowMs = now.getTime()
  const windowMs = windowMinutes * 60_000
  const inWindow = (at: number) => at <= nowMs && nowMs - at <= windowMs
  const reminders: PlannerReminder[] = []
  const format = planner.settings.timeFormat

  for (const task of planner.tasks) {
    if (task.done || !task.dueDate || !task.dueTime || task.reminderMinutes < 0) continue
    const due = keyToDate(task.dueDate)
    const minutes = parseTimeToMinutes(task.dueTime)
    if (minutes === null) continue
    due.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0)
    const at = due.getTime() - task.reminderMinutes * 60_000
    if (inWindow(at)) {
      reminders.push({
        key: `task:${task.id}:${task.dueDate}:${task.dueTime}`,
        kind: 'task',
        id: task.id,
        title: task.title,
        detail: task.reminderMinutes === 0 ? 'due now' : `due at ${formatMinutes(minutes, format)}`,
      })
    }
  }

  for (const block of planner.blocks) {
    if (block.reminderMinutes < 0) continue
    const today = dateToKey(now)
    for (let offset = 0; offset <= 8; offset += 1) {
      const day = addDaysKey(today, offset)
      if (!blockOccursOn(block, day)) continue
      const atDate = keyToDate(day)
      atDate.setHours(Math.floor(block.start / 60), block.start % 60, 0, 0)
      const at = atDate.getTime() - block.reminderMinutes * 60_000
      if (inWindow(at)) {
        reminders.push({
          key: `block:${block.id}:${day}:${block.start}`,
          kind: 'block',
          id: block.id,
          title: block.title,
          detail: `${block.reminderMinutes === 0 ? 'starts now' : `starts at ${formatMinutes(block.start, format)}`}`,
        })
      }
      if (at >= nowMs - windowMs) break
    }
  }

  return reminders
}
