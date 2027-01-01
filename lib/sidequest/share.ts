/**
 * Share domain: immutable snapshots of what someone chose to show the world — a to-do list,
 * a weekly timetable or today's plan. Pure functions only, so the share sheet, the server,
 * the public page and the image renderer all agree on one shape and one set of rules.
 *
 * Snapshots deliberately never carry task notes, list/category ids, reminders or account data:
 * a share contains exactly the fields a person would read on the shared card.
 */

import {
  blocksOnDate,
  dateToKey,
  formatLongDate,
  formatMinutes,
  formatShortDate,
  todayKey,
  todayTasks,
  tasksForList,
  weekdayOfKey,
  WEEKDAY_SHORT,
  type PlannerBlock,
  type PlannerBlockKind,
  type PlannerColor,
  type PlannerSettings,
  type PlannerState,
  type PlannerTask,
  type TaskPriority,
  type TimeFormat,
} from './planner'

export const SHARE_KINDS = ['list', 'timetable', 'today'] as const
export type ShareKind = (typeof SHARE_KINDS)[number]

/** 0 means the link stays up until it is turned off. */
export const SHARE_EXPIRY_CHOICES: readonly { days: number; label: string; short: string }[] = [
  { days: 7, label: 'Expires in 7 days', short: '7 days' },
  { days: 30, label: 'Expires in 30 days', short: '30 days' },
  { days: 0, label: 'Never expires', short: 'never' },
]

export const SHARE_LIMITS = {
  tasks: 150,
  blocks: 200,
  subtasks: 20,
  tags: 8,
  title: 80,
  subtitle: 120,
  author: 40,
  taskTitle: 160,
  tagLength: 20,
} as const

export const SHARE_KIND_META: Record<ShareKind, { label: string; noun: string; description: string }> = {
  list: { label: 'To-do list', noun: 'list', description: 'A single list with its tasks, priorities and deadlines.' },
  timetable: { label: 'Timetable', noun: 'timetable', description: 'Your weekly blocks laid out on a clean week grid.' },
  today: { label: 'Today', noun: 'day', description: "Today's tasks and blocks, laid out hour by hour." },
}

export interface SharedTask {
  title: string
  done: boolean
  priority: TaskPriority
  /** Local date key YYYY-MM-DD, or '' when there is no deadline. */
  dueDate: string
  /** Local time HH:MM, or ''. */
  dueTime: string
  category: string
  categoryColor: PlannerColor
  tags: string[]
  subtasks: { title: string; done: boolean }[]
}

export interface SharedBlock {
  title: string
  kind: PlannerBlockKind
  color: PlannerColor
  days: number[]
  date: string
  /** Minutes from midnight. */
  start: number
  /** Length in minutes. */
  duration: number
}

export interface SharedSnapshot {
  version: 1
  kind: ShareKind
  title: string
  subtitle: string
  author: string
  list?: { name: string; color: PlannerColor }
  tasks: SharedTask[]
  blocks: SharedBlock[]
  weekStartsOn: 0 | 1
  startHour: number
  endHour: number
  timeFormat: TimeFormat
  dateKey: string
  stats: { total: number; done: number; minutes: number }
}

/** Hex mirrors of the poster palette so the PNG card (rendered outside CSS) matches the app. */
export const SHARE_HEX = {
  backdrop: '#e4d9fa',
  cream: '#fbf8f1',
  card: '#ffffff',
  ink: '#121212',
  muted: '#6b6760',
  line: '#e3dfd4',
  lime: '#d9f94b',
  lavender: '#cdbdf8',
  coral: '#ff8a82',
  sky: '#a9dcff',
  sun: '#ffd166',
  paper: '#efece4',
} as const

export const SHARE_COLOR_HEX: Record<PlannerColor, string> = {
  lime: SHARE_HEX.lime,
  lavender: SHARE_HEX.lavender,
  coral: SHARE_HEX.coral,
  sky: SHARE_HEX.sky,
  sun: SHARE_HEX.sun,
  paper: SHARE_HEX.paper,
}

export const SHARE_COLOR_SOFT: Record<PlannerColor, string> = {
  lime: '#f0fcc0',
  lavender: '#ece5fd',
  coral: '#ffe0dd',
  sky: '#dff2ff',
  sun: '#fff0cf',
  paper: '#f6f4ef',
}

/* ------------------------------------------------------------------ */
/* First name only — shares never publish someone's full name          */
/* ------------------------------------------------------------------ */

export function shareAuthorName(displayName: string | null | undefined): string {
  const cleaned = typeof displayName === 'string' ? displayName.replace(/\s+/g, ' ').trim() : ''
  if (!cleaned) return 'a sidequester'
  const first = cleaned.split(' ')[0]
  return first.slice(0, 24) || 'a sidequester'
}

/* ------------------------------------------------------------------ */
/* Builders (planner → snapshot)                                       */
/* ------------------------------------------------------------------ */

export interface ShareBuildOptions {
  author: string
  includeCompleted: boolean
  /** Reference "today" for the today snapshot. Defaults to the local date. */
  today?: string
}

function toSharedTask(task: PlannerTask, planner: PlannerState): SharedTask {
  const category = planner.categories.find((item) => item.id === task.categoryId)
  return {
    title: task.title,
    done: task.done,
    priority: task.priority,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
    category: category?.name ?? '',
    categoryColor: category?.color ?? 'paper',
    tags: [...task.tags],
    subtasks: task.subtasks.map((subtask) => ({ title: subtask.title, done: subtask.done })),
  }
}

function toSharedBlock(block: PlannerBlock): SharedBlock {
  return {
    title: block.title,
    kind: block.kind,
    color: block.color,
    days: block.date ? [] : [...block.days],
    date: block.date,
    start: block.start,
    duration: block.duration,
  }
}

function settingsOf(settings: PlannerSettings): Pick<SharedSnapshot, 'weekStartsOn' | 'startHour' | 'endHour' | 'timeFormat'> {
  return {
    weekStartsOn: settings.weekStartsOn,
    startHour: settings.startHour,
    endHour: settings.endHour,
    timeFormat: settings.timeFormat,
  }
}

function countDone(tasks: SharedTask[]): number {
  return tasks.filter((task) => task.done).length
}

export function buildListShare(planner: PlannerState, listId: string, options: ShareBuildOptions): SharedSnapshot | null {
  const list = planner.lists.find((item) => item.id === listId)
  if (!list) return null
  const { active, done } = tasksForList(planner, listId)
  const listed = options.includeCompleted ? [...active, ...done] : active
  const tasks = listed.map((task) => toSharedTask(task, planner))
  const totalAll = active.length + done.length
  const subtitle =
    totalAll === 0
      ? 'an empty list, for now'
      : done.length === 0
        ? `${totalAll} thing${totalAll === 1 ? '' : 's'} to do`
        : `${done.length} of ${totalAll} done`

  return {
    version: 1,
    kind: 'list',
    title: list.name || 'My list',
    subtitle,
    author: options.author,
    list: { name: list.name, color: list.color },
    tasks,
    blocks: [],
    ...settingsOf(planner.settings),
    dateKey: todayKey(),
    stats: { total: tasks.length, done: countDone(tasks), minutes: 0 },
  }
}

export function buildTimetableShare(planner: PlannerState, options: ShareBuildOptions): SharedSnapshot {
  const sorted = planner.blocks.slice().sort((a, b) => a.start - b.start || a.duration - b.duration)
  const blocks = sorted.map(toSharedBlock)
  const weeklyMinutes = planner.blocks.reduce((sum, block) => sum + block.duration * (block.date ? 1 : Math.max(1, block.days.length)), 0)
  const subtitle =
    blocks.length === 0
      ? 'a blank canvas'
      : `${blocks.length} block${blocks.length === 1 ? '' : 's'} · ${formatShareDuration(weeklyMinutes)} a week`

  return {
    version: 1,
    kind: 'timetable',
    title: 'My timetable',
    subtitle,
    author: options.author,
    tasks: [],
    blocks,
    ...settingsOf(planner.settings),
    dateKey: options.today ?? todayKey(),
    stats: { total: blocks.length, done: 0, minutes: weeklyMinutes },
  }
}

export function buildTodayShare(planner: PlannerState, options: ShareBuildOptions): SharedSnapshot {
  const today = options.today ?? todayKey()
  const { overdue, due } = todayTasks(planner, today)
  const completedToday = planner.tasks.filter((task) => task.done && task.doneAt && dateToKey(new Date(task.doneAt)) === today)
  const seen = new Set<string>()
  const picked: PlannerTask[] = []
  for (const task of [...due, ...(options.includeCompleted ? completedToday : []), ...overdue]) {
    if (seen.has(task.id)) continue
    seen.add(task.id)
    picked.push(task)
  }
  const blocks = blocksOnDate(planner, today).map(toSharedBlock)
  const tasks = picked.map((task) => toSharedTask(task, planner))

  return {
    version: 1,
    kind: 'today',
    title: 'Today’s plan',
    subtitle: formatLongDate(today),
    author: options.author,
    tasks,
    blocks,
    ...settingsOf(planner.settings),
    dateKey: today,
    stats: { total: tasks.length, done: countDone(tasks), minutes: blocks.reduce((sum, block) => sum + block.duration, 0) },
  }
}

/* ------------------------------------------------------------------ */
/* Sanitizer — every snapshot is rebuilt from an allowlist of fields    */
/* ------------------------------------------------------------------ */

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const PRIORITIES: readonly TaskPriority[] = ['none', 'low', 'medium', 'high']
const KINDS: readonly PlannerBlockKind[] = ['activity', 'study', 'break', 'routine']
const COLORS: readonly PlannerColor[] = ['lime', 'lavender', 'coral', 'sky', 'sun', 'paper']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanLine(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

function cleanColor(value: unknown, fallback: PlannerColor = 'paper'): PlannerColor {
  return typeof value === 'string' && (COLORS as readonly string[]).includes(value) ? (value as PlannerColor) : fallback
}

function cleanDateKey(value: unknown): string {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return ''
  const [year, month, day] = value.split('-').map(Number)
  const probe = new Date(year, month - 1, day)
  return probe.getFullYear() === year && probe.getMonth() === month - 1 && probe.getDate() === day ? value : ''
}

function cleanTasks(value: unknown): SharedTask[] {
  if (!Array.isArray(value)) return []
  const tasks: SharedTask[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    const title = cleanLine(item.title, SHARE_LIMITS.taskTitle)
    if (!title) continue
    const subtasks: SharedTask['subtasks'] = []
    if (Array.isArray(item.subtasks)) {
      for (const raw of item.subtasks) {
        if (!isRecord(raw)) continue
        const subTitle = cleanLine(raw.title, 140)
        if (!subTitle) continue
        subtasks.push({ title: subTitle, done: raw.done === true })
        if (subtasks.length >= SHARE_LIMITS.subtasks) break
      }
    }
    const tags: string[] = []
    if (Array.isArray(item.tags)) {
      for (const raw of item.tags) {
        const tag = typeof raw === 'string' ? raw.replace(/^#+/, '').toLowerCase().slice(0, SHARE_LIMITS.tagLength) : ''
        if (tag && !tags.includes(tag)) tags.push(tag)
        if (tags.length >= SHARE_LIMITS.tags) break
      }
    }
    tasks.push({
      title,
      done: item.done === true,
      priority: typeof item.priority === 'string' && (PRIORITIES as readonly string[]).includes(item.priority) ? (item.priority as TaskPriority) : 'none',
      dueDate: cleanDateKey(item.dueDate),
      dueTime: typeof item.dueTime === 'string' && TIME_RE.test(item.dueTime) ? item.dueTime : '',
      category: cleanLine(item.category, 40),
      categoryColor: cleanColor(item.categoryColor),
      tags,
      subtasks,
    })
    if (tasks.length >= SHARE_LIMITS.tasks) break
  }
  return tasks
}

function cleanBlocks(value: unknown): SharedBlock[] {
  if (!Array.isArray(value)) return []
  const blocks: SharedBlock[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    const title = cleanLine(item.title, 80)
    if (!title) continue
    const date = cleanDateKey(item.date)
    const days: number[] = []
    if (!date && Array.isArray(item.days)) {
      for (const raw of item.days) {
        const day = typeof raw === 'number' ? raw : Number(raw)
        if (Number.isInteger(day) && day >= 0 && day <= 6 && !days.includes(day)) days.push(day)
      }
      days.sort((a, b) => a - b)
    }
    blocks.push({
      title,
      kind: typeof item.kind === 'string' && (KINDS as readonly string[]).includes(item.kind) ? (item.kind as PlannerBlockKind) : 'activity',
      color: cleanColor(item.color, 'lime'),
      days,
      date,
      start: clampInt(item.start, 0, 1439, 540),
      duration: clampInt(item.duration, 5, 1440, 60),
    })
    if (blocks.length >= SHARE_LIMITS.blocks) break
  }
  return blocks
}

export function sanitizeShareSnapshot(value: unknown): SharedSnapshot | null {
  if (!isRecord(value)) return null
  const kind = typeof value.kind === 'string' && (SHARE_KINDS as readonly string[]).includes(value.kind) ? (value.kind as ShareKind) : null
  if (!kind) return null
  const title = cleanLine(value.title, SHARE_LIMITS.title)
  if (!title) return null

  const tasks = kind === 'timetable' ? [] : cleanTasks(value.tasks)
  const blocks = kind === 'list' ? [] : cleanBlocks(value.blocks)
  const startHour = clampInt(value.startHour, 0, 22, 6)
  const endHour = clampInt(value.endHour, startHour + 2, 24, Math.max(startHour + 2, 23))
  const listValue = isRecord(value.list) ? value.list : null

  const snapshot: SharedSnapshot = {
    version: 1,
    kind,
    title,
    subtitle: cleanLine(value.subtitle, SHARE_LIMITS.subtitle),
    author: cleanLine(value.author, SHARE_LIMITS.author) || 'a sidequester',
    tasks,
    blocks,
    weekStartsOn: value.weekStartsOn === 0 ? 0 : 1,
    startHour,
    endHour,
    timeFormat: value.timeFormat === '24h' ? '24h' : '12h',
    dateKey: cleanDateKey(value.dateKey) || todayKey(),
    stats: { total: tasks.length || blocks.length, done: countDone(tasks), minutes: 0 },
  }
  if (kind === 'list' && listValue) {
    snapshot.list = { name: cleanLine(listValue.name, 40) || title, color: cleanColor(listValue.color, 'lime') }
  }
  if (kind !== 'list') {
    snapshot.stats.minutes = clampInt(isRecord(value.stats) ? value.stats.minutes : 0, 0, 100_000, 0)
  }
  return snapshot
}

/* ------------------------------------------------------------------ */
/* Presentation helpers                                                */
/* ------------------------------------------------------------------ */

export function formatShareDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  if (hours === 0) return `${mins}m`
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`
}

export function shareTimeRange(block: Pick<SharedBlock, 'start' | 'duration'>, format: TimeFormat): string {
  return `${formatMinutes(block.start, format)} – ${formatMinutes(block.start + block.duration, format)}`
}

export function shareDonePercent(snapshot: Pick<SharedSnapshot, 'stats' | 'tasks'>): number {
  const total = snapshot.tasks.length
  if (total === 0) return 0
  const done = snapshot.stats.done > total ? total : Math.max(0, snapshot.stats.done)
  return Math.round((done / total) * 100)
}

export function sharedBlockOccursOn(block: SharedBlock, dateKey: string): boolean {
  if (block.date) return block.date === dateKey
  return block.days.includes(weekdayOfKey(dateKey))
}

export function shareKindHeadline(kind: ShareKind): string {
  if (kind === 'timetable') return 'week at a glance'
  if (kind === 'today') return 'the day, laid out'
  return 'the list'
}

/** Short human description used for meta tags and previews. */
export function describeShare(snapshot: SharedSnapshot): string {
  const by = snapshot.author === 'a sidequester' ? 'Someone' : snapshot.author
  if (snapshot.kind === 'timetable') {
    return `${by} shared their weekly timetable on SideQuest — ${snapshot.subtitle}.`
  }
  if (snapshot.kind === 'today') {
    const count = snapshot.tasks.length
    return `${by} shared today’s plan on SideQuest — ${count === 0 ? 'a clear day' : `${count} task${count === 1 ? '' : 's'}`} and ${snapshot.blocks.length} block${snapshot.blocks.length === 1 ? '' : 's'}.`
  }
  return `${by} shared “${snapshot.title}” on SideQuest — ${snapshot.subtitle}. ${snapshot.stats.total} task${snapshot.stats.total === 1 ? '' : 's'} inside.`
}

export function shareKindLabelOf(snapshot: SharedSnapshot): string {
  if (snapshot.kind === 'timetable') return `Week of ${formatShortDate(snapshot.dateKey)}`
  if (snapshot.kind === 'today') return formatLongDate(snapshot.dateKey)
  return SHARE_KIND_META.list.label
}

export function shareWeekdayLabels(weekStartsOn: 0 | 1): { day: number; short: string }[] {
  const order = weekStartsOn === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6]
  return order.map((day) => ({ day, short: WEEKDAY_SHORT[day] }))
}
