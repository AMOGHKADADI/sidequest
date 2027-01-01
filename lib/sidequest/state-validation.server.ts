/**
 * Server-side gate for the per-account 2027 plan document. The browser is never trusted to send a
 * well-formed or bounded payload: every top-level collection is type-checked and capped before it
 * reaches Postgres (the jsonb column plus the route's byte limit are the outer guards).
 */

import {
  BLOCK_KINDS_IDS,
  DEFAULT_PLANNER_SETTINGS,
  PLANNER_COLORS,
  PLANNER_LIMITS,
  PLANNER_VIEW_IDS,
  REMINDER_CHOICES,
  SLOT_MINUTES_OPTIONS,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  isDateKey,
  isTimeString,
} from './planner'

type Json = Record<string, unknown>

const LIMITS = {
  goals: 150,
  userQuests: 300,
  habits: 150,
  notes: 300,
  money: 5000,
  events: 1000,
  focusSessions: 5000,
  saved: 1000,
  completions: 10000,
  arcExtrasKeys: 400,
} as const

function isPlainObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 2000 && value.every((item) => typeof item === 'string')
}

export type StateValidationResult = { ok: true; value: Json } | { ok: false; error: string }

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 60
}

function isBoundedString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.length >= min && value.length <= max
}

function isEnum<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

function isIntBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

const TIME_FORMATS = ['12h', '24h'] as const
const PRIORITY_VALUES = TASK_PRIORITIES
const RECURRENCE_VALUES = TASK_RECURRENCES
const KIND_VALUES = BLOCK_KINDS_IDS
const VIEW_VALUES = PLANNER_VIEW_IDS

/** Validates the optional planner slice of the state document. Bounded, typed, referentially sound. */
function validatePlanner(input: unknown): string | null {
  if (!isPlainObject(input)) return 'invalid planner'
  const { lists, categories, tasks, blocks, doneLog, settings } = input

  if (!Array.isArray(lists) || lists.length > PLANNER_LIMITS.lists) return 'invalid planner lists'
  const listIds = new Set<string>()
  for (const list of lists) {
    if (!isPlainObject(list)) return 'invalid planner list'
    if (!isId(list.id) || listIds.has(list.id)) return 'invalid planner list id'
    if (!isBoundedString(list.name, 1, 40)) return 'invalid planner list name'
    if (!isEnum(list.color, PLANNER_COLORS)) return 'invalid planner list color'
    if (!isBoundedString(list.createdAt, 1, 40)) return 'invalid planner list timestamp'
    listIds.add(list.id)
  }

  if (!Array.isArray(categories) || categories.length > PLANNER_LIMITS.categories) return 'invalid planner categories'
  const categoryIds = new Set<string>()
  for (const category of categories) {
    if (!isPlainObject(category)) return 'invalid planner category'
    if (!isId(category.id) || categoryIds.has(category.id)) return 'invalid planner category id'
    if (!isBoundedString(category.name, 1, 40)) return 'invalid planner category name'
    if (!isEnum(category.color, PLANNER_COLORS)) return 'invalid planner category color'
    if (!isBoundedString(category.createdAt, 1, 40)) return 'invalid planner category timestamp'
    categoryIds.add(category.id)
  }

  if (!Array.isArray(tasks) || tasks.length > PLANNER_LIMITS.tasks) return 'invalid planner tasks'
  const taskIds = new Set<string>()
  for (const task of tasks) {
    if (!isPlainObject(task)) return 'invalid planner task'
    if (!isId(task.id) || taskIds.has(task.id)) return 'invalid planner task id'
    taskIds.add(task.id)
    if (!isBoundedString(task.title, 1, 120)) return 'invalid task title'
    if (!isBoundedString(task.notes, 0, 500)) return 'invalid task notes'
    if (typeof task.done !== 'boolean') return 'invalid task state'
    if (task.doneAt !== undefined && !isBoundedString(task.doneAt, 1, 40)) return 'invalid task completion time'
    if (!isEnum(task.priority, PRIORITY_VALUES)) return 'invalid task priority'
    if (!isId(task.listId) || !listIds.has(task.listId)) return 'invalid task list'
    if (typeof task.categoryId !== 'string') return 'invalid task category'
    if (task.categoryId !== '' && (task.categoryId.length > 60 || !categoryIds.has(task.categoryId))) {
      return 'invalid task category'
    }
    if (task.dueDate !== '' && !isDateKey(task.dueDate)) return 'invalid task due date'
    if (task.dueTime !== '' && !isTimeString(task.dueTime)) return 'invalid task due time'
    if (typeof task.reminderMinutes !== 'number' || !(REMINDER_CHOICES as readonly number[]).includes(task.reminderMinutes)) {
      return 'invalid task reminder'
    }
    if (!isEnum(task.recurrence, RECURRENCE_VALUES)) return 'invalid task recurrence'
    if (
      !Array.isArray(task.tags) ||
      task.tags.length > PLANNER_LIMITS.tagsPerTask ||
      !task.tags.every((tag) => isBoundedString(tag, 1, 20))
    ) {
      return 'invalid task tags'
    }
    if (!Array.isArray(task.subtasks) || task.subtasks.length > PLANNER_LIMITS.subtasksPerTask) {
      return 'invalid task subtasks'
    }
    const subtaskIds = new Set<string>()
    for (const subtask of task.subtasks) {
      if (!isPlainObject(subtask)) return 'invalid subtask'
      if (!isId(subtask.id) || subtaskIds.has(subtask.id)) return 'invalid subtask id'
      subtaskIds.add(subtask.id)
      if (!isBoundedString(subtask.title, 1, 120)) return 'invalid subtask title'
      if (typeof subtask.done !== 'boolean') return 'invalid subtask state'
      if (subtask.doneAt !== undefined && !isBoundedString(subtask.doneAt, 1, 40)) return 'invalid subtask completion'
    }
    if (!isBoundedString(task.createdAt, 1, 40)) return 'invalid task timestamp'
    if (!isIntBetween(task.order, 0, 100_000)) return 'invalid task order'
    if (task.nextId !== undefined && !isId(task.nextId)) return 'invalid task link'
  }

  if (!Array.isArray(blocks) || blocks.length > PLANNER_LIMITS.blocks) return 'invalid planner blocks'
  const blockIds = new Set<string>()
  for (const block of blocks) {
    if (!isPlainObject(block)) return 'invalid planner block'
    if (!isId(block.id) || blockIds.has(block.id)) return 'invalid planner block id'
    blockIds.add(block.id)
    if (!isBoundedString(block.title, 1, 80)) return 'invalid block title'
    if (!isBoundedString(block.note, 0, 300)) return 'invalid block note'
    if (!isEnum(block.kind, KIND_VALUES)) return 'invalid block kind'
    if (typeof block.categoryId !== 'string') return 'invalid block category'
    if (block.categoryId !== '' && (block.categoryId.length > 60 || !categoryIds.has(block.categoryId))) {
      return 'invalid block category'
    }
    if (!isEnum(block.color, PLANNER_COLORS)) return 'invalid block color'
    if (
      !Array.isArray(block.days) ||
      block.days.length > 7 ||
      !block.days.every((day) => isIntBetween(day, 0, 6)) ||
      new Set(block.days).size !== block.days.length
    ) {
      return 'invalid block days'
    }
    if (typeof block.date !== 'string' || (block.date !== '' && !isDateKey(block.date))) return 'invalid block date'
    if (block.date === '' && block.days.length === 0) return 'block needs a day or date'
    if (!isIntBetween(block.start, 0, 1435)) return 'invalid block start'
    if (!isIntBetween(block.duration, 5, 1440) || block.start + block.duration > 1440) return 'invalid block duration'
    if (typeof block.reminderMinutes !== 'number' || !(REMINDER_CHOICES as readonly number[]).includes(block.reminderMinutes)) {
      return 'invalid block reminder'
    }
    if (!isBoundedString(block.createdAt, 1, 40)) return 'invalid block timestamp'
  }

  if (!isPlainObject(doneLog)) return 'invalid planner progress'
  const doneEntries = Object.entries(doneLog)
  if (doneEntries.length > PLANNER_LIMITS.doneLogKeys) return 'too many planner progress entries'
  for (const [day, count] of doneEntries) {
    if (!isDateKey(day) || !isIntBetween(count, 0, 10_000)) return 'invalid planner progress entry'
  }

  if (!isPlainObject(settings)) return 'invalid planner settings'
  const { startHour, endHour, slotMinutes, weekStartsOn, timeFormat, showCompleted, defaultView } = settings
  if (!isIntBetween(startHour, 0, 22)) return 'invalid planner day start'
  if (!isIntBetween(endHour, 1, 24) || endHour <= startHour + 1) return 'invalid planner day end'
  if (!isIntBetween(slotMinutes, 15, 60) || !(SLOT_MINUTES_OPTIONS as readonly number[]).includes(slotMinutes)) {
    return 'invalid planner slot size'
  }
  if (weekStartsOn !== 0 && weekStartsOn !== 1) return 'invalid planner week start'
  if (!isEnum(timeFormat, TIME_FORMATS)) return 'invalid planner time format'
  if (typeof showCompleted !== 'boolean') return 'invalid planner completed preference'
  if (!isEnum(defaultView, VIEW_VALUES)) return 'invalid planner default view'

  return null
}

export function validateSideQuestState(input: unknown): StateValidationResult {
  if (!isPlainObject(input)) return { ok: false, error: 'state must be an object' }
  if (input.version !== 3) return { ok: false, error: 'unsupported state version' }

  const { goals, userQuests, habits, notes, money, events, focusSessions, saved, completions, arcExtras, moods, energy, recapBestMoments, answers } =
    input

  if (!Array.isArray(goals) || goals.length > LIMITS.goals || !goals.every(isPlainObject)) {
    return { ok: false, error: 'invalid goals' }
  }
  if (!Array.isArray(userQuests) || userQuests.length > LIMITS.userQuests || !userQuests.every(isPlainObject)) {
    return { ok: false, error: 'invalid quests' }
  }
  if (!Array.isArray(habits) || habits.length > LIMITS.habits || !habits.every(isPlainObject)) {
    return { ok: false, error: 'invalid habits' }
  }
  if (!Array.isArray(notes) || notes.length > LIMITS.notes || !notes.every(isPlainObject)) {
    return { ok: false, error: 'invalid notes' }
  }
  if (!Array.isArray(money) || money.length > LIMITS.money || !money.every(isPlainObject)) {
    return { ok: false, error: 'invalid money entries' }
  }
  if (!Array.isArray(events) || events.length > LIMITS.events || !events.every(isPlainObject)) {
    return { ok: false, error: 'invalid events' }
  }
  if (!Array.isArray(focusSessions) || focusSessions.length > LIMITS.focusSessions || !focusSessions.every(isPlainObject)) {
    return { ok: false, error: 'invalid focus sessions' }
  }
  if (!isStringArray(saved) || saved.length > LIMITS.saved) return { ok: false, error: 'invalid saved list' }

  if (!isPlainObject(completions)) return { ok: false, error: 'invalid completions' }
  const completionEntries = Object.entries(completions)
  if (completionEntries.length > LIMITS.completions) return { ok: false, error: 'too many completions' }
  if (!completionEntries.every(([key, at]) => key.length <= 120 && typeof at === 'string' && at.length <= 40)) {
    return { ok: false, error: 'invalid completion entry' }
  }

  if (!isPlainObject(arcExtras)) return { ok: false, error: 'invalid arc extras' }
  const extraKeys = Object.keys(arcExtras)
  if (extraKeys.length > LIMITS.arcExtrasKeys) return { ok: false, error: 'too many arc extras' }
  for (const key of extraKeys) {
    const items = arcExtras[key]
    if (!Array.isArray(items) || items.length > 50 || !items.every(isPlainObject)) {
      return { ok: false, error: 'invalid arc extra' }
    }
  }

  if (!isPlainObject(moods) || Object.keys(moods).length > 3660) return { ok: false, error: 'invalid moods' }
  if (!isPlainObject(energy) || Object.keys(energy).length > 3660) return { ok: false, error: 'invalid energy' }
  if (!isPlainObject(recapBestMoments) || Object.keys(recapBestMoments).length > 400) {
    return { ok: false, error: 'invalid recap notes' }
  }
  if (!isPlainObject(answers)) return { ok: false, error: 'invalid answers' }
  if (input.archetypeOptOut !== undefined && typeof input.archetypeOptOut !== 'boolean') {
    return { ok: false, error: 'invalid archetype preference' }
  }

  if (input.planner !== undefined) {
    const plannerError = validatePlanner(input.planner)
    if (plannerError) return { ok: false, error: plannerError }
  }

  return { ok: true, value: input }
}

/** Builds a safe minimal state from a partial document, mirroring the client's parser. */
export function emptyStateDocument(): Json {
  return {
    version: 3,
    onboarded: false,
    answers: { name: '', domains: [], win: '', timeBudget: '', status: '', extra: '', nudgeTime: '' },
    goals: [],
    completions: {},
    userQuests: [],
    saved: [],
    arcExtras: {},
    habits: [],
    notes: [],
    money: [],
    events: [],
    focusSessions: [],
    moods: {},
    energy: {},
    recapBestMoments: {},
    planner: {
      lists: [],
      categories: [],
      tasks: [],
      blocks: [],
      doneLog: {},
      settings: { ...DEFAULT_PLANNER_SETTINGS },
    },
  }
}
