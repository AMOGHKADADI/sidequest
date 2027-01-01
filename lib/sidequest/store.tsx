'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { DOMAIN_MAP, templateById, type DomainId, type QuestIcon, type QuestTone } from './library'
import {
  EMPTY_ANSWERS,
  addDays,
  arcTitleFor,
  dailyQuestCount,
  generateDailyQuests,
  generatePlan,
  localDateKey,
  startOfWeek,
  type DailyQuest,
  type OnboardingAnswers,
} from './plan'
import { analyzeWinAnswer, isWinAnswerAnalysis, type WinInterpretation } from './win-interview'
import {
  addBlock,
  addCategory,
  addList,
  addSubtask,
  addTask,
  createInitialPlanner,
  deleteBlock,
  deleteCategory,
  deleteList,
  deleteSubtask,
  deleteTask,
  moveBlock,
  moveTaskToDate,
  quickAddTask,
  removeTagEverywhere,
  reorderTasks,
  sanitizePlanner,
  toggleSubtask,
  toggleTask,
  updateBlock,
  updateCategory,
  updateList,
  updateSettings,
  updateTask,
  type BlockPatch,
  type NewBlockInput,
  type NewTaskInput,
  type PlannerBlockKind,
  type PlannerCategory,
  type PlannerColor,
  type PlannerList,
  type PlannerSettings,
  type PlannerState,
  type PlannerTask,
  type PlannerView,
  type QuickAddResult,
  type TaskPatch,
  type TaskPriority,
  type TaskRecurrence,
} from './planner'

export const STATE_STORAGE_KEY = 'sidequest.state.v3'

/* ------------------------------------------------------------------ */
/* XP rules — derived from stored records, so they can never drift     */
/* ------------------------------------------------------------------ */

export const XP_RULES = {
  quest: 10,
  milestone: 15,
  habit: 3,
  focus: 5,
  reflection: 5,
} as const

/** Cumulative XP needed to reach a level: 30·L·(L−1). L1=0, L2=60, L3=180… */
export const XP_LEVEL_STEP = 30

export function xpForLevel(level: number): number {
  return XP_LEVEL_STEP * level * (level - 1)
}

export function levelForXp(xp: number): number {
  let level = 1
  while (level < 99 && xp >= xpForLevel(level + 1)) level += 1
  return level
}

export function levelProgress(xp: number): { level: number; current: number; needed: number; into: number; percent: number } {
  const level = levelForXp(xp)
  const current = xpForLevel(level)
  const next = xpForLevel(level + 1)
  const needed = next - current
  const into = Math.max(0, xp - current)
  return { level, current, needed, into, percent: Math.min(100, Math.round((into / needed) * 100)) }
}

/* ------------------------------------------------------------------ */
/* State shape                                                         */
/* ------------------------------------------------------------------ */

export type Mood = 'low' | 'meh' | 'good' | 'great'

export interface Milestone {
  id: string
  title: string
  done: boolean
  doneAt?: string
}

export interface Goal {
  id: string
  domain: DomainId
  title: string
  why: string
  pinned?: boolean
  source: 'plan' | 'user'
  /** Structured reading of the confirmed win answer. Present on the pinned goal. */
  interpretation?: WinInterpretation
  milestones: Milestone[]
  createdAt: string
}

export interface UserQuest {
  id: string
  title: string
  premise: string
  domain: DomainId
  effort: string
  tone: QuestTone
  icon: QuestIcon
  steps: string[]
  saved?: boolean
  createdAt: string
}

export interface ArcExtra {
  id: string
  title: string
  createdAt: string
}

export interface Habit {
  id: string
  name: string
  domain: DomainId
  cadence: 'daily' | 'weekdays'
  completions: string[]
  createdAt: string
}

export interface Note {
  id: string
  title: string
  body: string
  updatedAt: string
}

export interface MoneyEntry {
  id: string
  type: 'expense' | 'income'
  /** Positive integer number of paise (minor units). */
  amountMinor: number
  category: string
  note: string
  occurredAt: string
}

export interface CalendarEvent {
  id: string
  title: string
  startsAt: string
}

export interface FocusSession {
  id: string
  minutes: number
  label: string
  completedAt: string
  qualifying: boolean
}

export interface SideQuestState {
  version: 3
  onboarded: boolean
  answers: OnboardingAnswers
  goals: Goal[]
  /** quest id → ISO completion timestamp. Covers daily quests, arc extras and user quests. */
  completions: Record<string, string>
  userQuests: UserQuest[]
  /** Saved template ids (daily quests) or user quest ids. */
  saved: string[]
  /** Custom "add to today's arc" items, keyed by dateKey. */
  arcExtras: Record<string, ArcExtra[]>
  habits: Habit[]
  notes: Note[]
  money: MoneyEntry[]
  events: CalendarEvent[]
  focusSessions: FocusSession[]
  moods: Record<string, Mood>
  energy: Record<string, number>
  recapBestMoments: Record<string, string>
  /** Custom to-do lists, timetable and planning preferences. */
  planner: PlannerState
  /** True once the person says the suggested 2027 archetype isn't them. */
  archetypeOptOut?: boolean
}

export type {
  PlannerBlockKind,
  PlannerCategory,
  PlannerColor,
  PlannerList,
  PlannerSettings,
  PlannerState,
  PlannerTask,
  PlannerView,
  QuickAddResult,
  TaskPriority,
  TaskRecurrence,
}

export function createInitialState(): SideQuestState {
  return {
    version: 3,
    onboarded: false,
    answers: { ...EMPTY_ANSWERS, domains: [] },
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
    planner: createInitialPlanner(),
  }
}

function newId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}`
}

/* ------------------------------------------------------------------ */
/* Resolved quests                                                     */
/* ------------------------------------------------------------------ */

export interface ResolvedQuest extends DailyQuest {
  done: boolean
  doneAt?: string
  saved: boolean
  yours?: boolean
}

export function resolveDailyQuests(state: SideQuestState, now: Date = new Date()): ResolvedQuest[] {
  const dateKey = localDateKey(now)
  return generateDailyQuests(state.answers, dateKey).map((quest) => ({
    ...quest,
    saved: state.saved.includes(quest.templateId),
    done: Boolean(state.completions[quest.id]),
    doneAt: state.completions[quest.id],
  }))
}

export function resolveUserQuests(state: SideQuestState): ResolvedQuest[] {
  return state.userQuests.map((quest) => ({
    id: quest.id,
    templateId: '',
    dateKey: '',
    arc: false,
    title: quest.title,
    premise: quest.premise || 'yours. no notes.',
    effort: quest.effort,
    tone: quest.tone,
    icon: quest.icon,
    domain: quest.domain,
    steps: quest.steps,
    tags: ['chaos'],
    yours: true,
    saved: quest.saved === true,
    done: Boolean(state.completions[quest.id]),
    doneAt: state.completions[quest.id],
  }))
}

export interface ResolvedArcItem {
  id: string
  title: string
  done: boolean
  custom?: boolean
}

export function resolveArc(state: SideQuestState, now: Date = new Date()): { title: string; items: ResolvedArcItem[] } {
  const today = resolveDailyQuests(state, now)
  const dateKey = localDateKey(now)
  const arc = today.filter((quest) => quest.arc).map((quest) => ({ id: quest.id, title: quest.title, done: quest.done }))
  const extras = (state.arcExtras[dateKey] ?? []).map((extra) => ({
    id: extra.id,
    title: extra.title,
    done: Boolean(state.completions[extra.id]),
    custom: true,
  }))
  return { title: arcTitleFor(state.answers), items: [...arc, ...extras] }
}

/* ------------------------------------------------------------------ */
/* Derived metrics (always derived from stored records)                */
/* ------------------------------------------------------------------ */

export type EventKind = 'quest' | 'extra' | 'user' | 'habit' | 'focus' | 'milestone'

export interface DayEvent {
  day: string
  kind: EventKind
  domain: DomainId | null
  id: string
}

function completionDomain(state: SideQuestState, id: string): DomainId | null {
  if (id.includes('#')) {
    const templateId = id.slice(id.indexOf('#') + 1)
    return templateById(templateId)?.domain ?? null
  }
  if (id.startsWith('extra:')) return state.answers.domains[0] ?? 'irl'
  return state.userQuests.find((quest) => quest.id === id)?.domain ?? null
}

export function collectEvents(state: SideQuestState): DayEvent[] {
  const events: DayEvent[] = []
  for (const [id, completedAt] of Object.entries(state.completions)) {
    const day = localDateKey(completedAt)
    const kind: EventKind = id.includes('#') ? 'quest' : id.startsWith('extra:') ? 'extra' : 'user'
    events.push({ day, kind, domain: completionDomain(state, id), id })
  }
  for (const habit of state.habits) {
    for (const day of habit.completions) events.push({ day, kind: 'habit', domain: habit.domain, id: `habit:${habit.id}:${day}` })
  }
  for (const session of state.focusSessions) {
    events.push({ day: localDateKey(session.completedAt), kind: 'focus', domain: null, id: `focus:${session.id}` })
  }
  for (const goal of state.goals) {
    for (const milestone of goal.milestones) {
      if (milestone.done && milestone.doneAt) {
        events.push({ day: localDateKey(milestone.doneAt), kind: 'milestone', domain: goal.domain, id: `ms:${milestone.id}` })
      }
    }
  }
  return events
}

export function computeXp(state: SideQuestState): number {
  const events = collectEvents(state)
  let xp = 0
  for (const event of events) {
    if (event.kind === 'quest' || event.kind === 'extra' || event.kind === 'user') xp += XP_RULES.quest
    else if (event.kind === 'milestone') xp += XP_RULES.milestone
    else if (event.kind === 'habit') xp += XP_RULES.habit
    else if (event.kind === 'focus') xp += XP_RULES.focus
  }
  xp += Object.values(state.recapBestMoments).filter((text) => text.trim().length > 0).length * XP_RULES.reflection
  return xp
}

export function completedTodayCount(state: SideQuestState, now: Date = new Date()): number {
  const today = localDateKey(now)
  return collectEvents(state).filter((event) => event.day === today).length
}

/** Consecutive local days with any qualifying completion, ending today or yesterday. */
export function computeStreak(state: SideQuestState, now: Date = new Date()): number {
  const days = new Set(collectEvents(state).map((event) => event.day))
  if (days.size === 0) return 0
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let cursor = days.has(localDateKey(today)) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(localDateKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function lastNDays(now: Date, n: number): string[] {
  const days: string[] = []
  for (let i = 0; i < n; i += 1) days.push(localDateKey(addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -i)))
  return days
}

/**
 * Life-domain score = half 2027 checklist progress, half how many of the last
 * 7 days had at least one completed thing in that domain. 0–100.
 */
export function domainScore(state: SideQuestState, domain: DomainId, now: Date = new Date()): number {
  const goals = state.goals.filter((goal) => goal.domain === domain)
  let total = 0
  let done = 0
  for (const goal of goals) {
    for (const milestone of goal.milestones) {
      total += 1
      if (milestone.done) done += 1
    }
  }
  const goalRatio = total > 0 ? done / total : 0

  const week = new Set(lastNDays(now, 7))
  const activeDays = new Set(
    collectEvents(state)
      .filter(
        (event) =>
          week.has(event.day) &&
          event.domain === domain &&
          (event.kind === 'quest' || event.kind === 'extra' || event.kind === 'user' || event.kind === 'habit'),
      )
      .map((event) => event.day),
  )
  const consistency = activeDays.size / 7

  return Math.max(0, Math.min(100, Math.round((goalRatio * 0.5 + consistency * 0.5) * 100)))
}

/** 0–100: average of the last 7 days, where clearing 3 quests counts as a full day. */
export function mainCharacterEnergy(state: SideQuestState, now: Date = new Date()): number {
  const days = lastNDays(now, 7)
  const perDay = new Map<string, number>()
  for (const event of collectEvents(state)) {
    if (event.kind === 'quest' || event.kind === 'extra' || event.kind === 'user') {
      perDay.set(event.day, (perDay.get(event.day) ?? 0) + 1)
    }
  }
  const total = days.reduce((sum, day) => sum + Math.min(1, (perDay.get(day) ?? 0) / 3), 0)
  return Math.round((total / 7) * 100)
}

export function hasClearedArcOn(state: SideQuestState, dateKey: string): boolean {
  const quests = generateDailyQuests(state.answers, dateKey).filter((quest) => quest.arc)
  return quests.length > 0 && quests.every((quest) => Boolean(state.completions[quest.id]))
}

function everClearedArc(state: SideQuestState): boolean {
  const days = new Set(Object.keys(state.completions).filter((id) => id.includes('#')).map((id) => id.slice(0, id.indexOf('#'))))
  for (const day of days) {
    if (hasClearedArcOn(state, day)) return true
  }
  return false
}

export function totalFocusMinutes(state: SideQuestState): number {
  return state.focusSessions.filter((session) => session.qualifying).reduce((total, session) => total + session.minutes, 0)
}

export function totalQuestCompletions(state: SideQuestState): number {
  return collectEvents(state).filter((event) => event.kind === 'quest' || event.kind === 'user' || event.kind === 'extra').length
}

export interface BadgeDefinition {
  id: string
  label: string
  tag: string
  condition: string
  icon: QuestIcon
  earned: (state: SideQuestState, now?: Date) => boolean
}

export const BADGES: readonly BadgeDefinition[] = [
  {
    id: 'consistent',
    label: 'Consistent',
    tag: '(7d)',
    condition: 'Reach a 7-day streak',
    icon: 'flame',
    earned: (state) => computeStreak(state) >= 7,
  },
  {
    id: 'quest-hunter',
    label: 'Quest Hunter',
    tag: '',
    condition: 'Complete 10 quests',
    icon: 'target',
    earned: (state) => totalQuestCompletions(state) >= 10,
  },
  {
    id: 'lock-in',
    label: 'Lock In',
    tag: '(10h+)',
    condition: 'Log 10 hours of focus sessions',
    icon: 'bolt',
    earned: (state) => totalFocusMinutes(state) >= 600,
  },
  {
    id: 'touch-grass',
    label: 'Touch Grass',
    tag: '',
    condition: 'Complete “touch grass before 4pm”',
    icon: 'leaf',
    earned: (state) => Object.keys(state.completions).some((id) => id.endsWith('#touch-grass')),
  },
  {
    id: 'no-spend',
    label: 'No Spend',
    tag: '(1d)',
    condition: 'Complete a ₹0 spend day',
    icon: 'star',
    earned: (state) => Object.keys(state.completions).some((id) => id.endsWith('#n0-spend')),
  },
  {
    id: 'arc-starter',
    label: 'Arc Starter',
    tag: '',
    condition: 'Clear all 3 quests in Today’s Arc',
    icon: 'check',
    earned: (state) => everClearedArc(state),
  },
]

export interface WeekMetrics {
  questsCleared: number
  prevWeekQuests: number
  /** Week-over-week % change in cleared quests. Null = first week of data. */
  questDelta: number | null
  focusMinutes: number
  lockedInLabel: string
  crashoutsAvoided: number
  habitsDone: number
  xpEarned: number
  energy: number
}

function formatFocus(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`
}

export function getWeekMetrics(state: SideQuestState, now: Date = new Date()): WeekMetrics {
  const start = startOfWeek(now)
  const startKey = localDateKey(start)
  const endKey = localDateKey(addDays(start, 7))
  const prevStartKey = localDateKey(addDays(start, -7))
  const inWeek = (day: string) => day >= startKey && day < endKey
  const inPrevWeek = (day: string) => day >= prevStartKey && day < startKey

  const events = collectEvents(state)
  const questEvents = events.filter((event) => event.kind === 'quest' || event.kind === 'extra' || event.kind === 'user')
  const questsCleared = questEvents.filter((event) => inWeek(event.day)).length
  const prevWeekQuests = questEvents.filter((event) => inPrevWeek(event.day)).length
  const questDelta = prevWeekQuests === 0 ? (questsCleared > 0 ? null : 0) : Math.round(((questsCleared - prevWeekQuests) / prevWeekQuests) * 100)

  const sessions = state.focusSessions.filter((session) => inWeek(localDateKey(session.completedAt)))
  const focusMinutes = sessions.reduce((total, session) => total + session.minutes, 0)

  const habitsDone = state.habits.reduce(
    (total, habit) => total + habit.completions.filter((day) => inWeek(day)).length,
    0,
  )

  const xpEarned =
    questEvents.filter((event) => inWeek(event.day)).length * XP_RULES.quest +
    events.filter((event) => event.kind === 'milestone' && inWeek(event.day)).length * XP_RULES.milestone +
    events.filter((event) => event.kind === 'habit' && inWeek(event.day)).length * XP_RULES.habit +
    sessions.filter((session) => session.qualifying).length * XP_RULES.focus +
    Object.entries(state.recapBestMoments).filter(([weekKey, text]) => weekKey === startKey && text.trim().length > 0).length *
      XP_RULES.reflection

  // A rough day that still got one thing done. That is a crashout avoided.
  let crashoutsAvoided = 0
  for (let i = 0; i < 7; i += 1) {
    const day = localDateKey(addDays(start, i))
    if (day > localDateKey(now)) break
    const mood = state.moods[day]
    const energy = state.energy[day]
    const rough = mood === 'low' || mood === 'meh' || (typeof energy === 'number' && energy < 40)
    if (!rough) continue
    const didSomething = events.some(
      (event) => event.day === day && (event.kind === 'quest' || event.kind === 'extra' || event.kind === 'user' || event.kind === 'habit' || event.kind === 'focus'),
    )
    if (didSomething) crashoutsAvoided += 1
  }

  return {
    questsCleared,
    prevWeekQuests,
    questDelta,
    focusMinutes,
    lockedInLabel: formatFocus(focusMinutes),
    crashoutsAvoided,
    habitsDone,
    xpEarned,
    energy: mainCharacterEnergy(state, now),
  }
}

/* ------------------------------------------------------------------ */
/* Nudges — the reminders behind the bell                              */
/* ------------------------------------------------------------------ */

export interface Nudge {
  id: string
  tone: 'lime' | 'lavender' | 'coral'
  icon: QuestIcon
  text: string
  detail: string
}

export function buildNudges(state: SideQuestState, now: Date = new Date()): Nudge[] {
  const nudges: Nudge[] = []
  const today = localDateKey(now)
  const events = collectEvents(state)
  const todayEvents = events.filter((event) => event.day === today)
  const arc = resolveArc(state, now)
  const arcLeft = arc.items.filter((item) => !item.done).length
  const streak = computeStreak(state, now)
  const hour = now.getHours()

  if (arc.items.length > 0 && arcLeft > 0 && hour >= 15) {
    nudges.push({
      id: 'arc-left',
      tone: 'lime',
      icon: 'target',
      text: `${arcLeft} of ${arc.items.length} arc quests left today.`,
      detail: 'start with the smallest one. it still counts.',
    })
  }

  if (streak >= 1 && todayEvents.length === 0) {
    nudges.push({
      id: 'streak-risk',
      tone: 'coral',
      icon: 'flame',
      text: `your ${streak}-day streak is waiting for one tiny thing.`,
      detail: 'a 2-minute quest keeps the arc alive.',
    })
  }

  if (todayEvents.length === 0 && streak === 0) {
    nudges.push({
      id: 'fresh-day',
      tone: 'lavender',
      icon: 'spark',
      text: `${dailyQuestCount(state.answers.timeBudget)} fresh quests are waiting on your feed.`,
      detail: 'pick one. ten minutes counts as locked in.',
    })
  }

  const domains = state.answers.domains
  const quietDay = localDateKey(addDays(now, -1))
  for (const domain of domains) {
    const recentlyActive = events.some(
      (event) => (event.day === today || event.day === quietDay) && event.domain === domain,
    )
    if (!recentlyActive) {
      const meta = DOMAIN_MAP[domain]
      nudges.push({
        id: `quiet-${domain}`,
        tone: 'lavender',
        icon: meta.icon,
        text: `${meta.label} has been quiet for 2 days.`,
        detail: 'one 5-minute quest restarts the domain.',
      })
      break
    }
  }

  const nextMilestone = state.goals.flatMap((goal) => goal.milestones.filter((milestone) => !milestone.done)).at(0)
  if (nextMilestone) {
    nudges.push({
      id: 'plan-next',
      tone: 'lime',
      icon: 'check',
      text: `2027 checklist: next up — “${nextMilestone.title}”.`,
      detail: 'tick it off whenever it is actually done. no rush.',
    })
  }

  const weekKey = localDateKey(startOfWeek(now))
  if (!state.recapBestMoments[weekKey]?.trim() && events.some((event) => event.day >= weekKey)) {
    nudges.push({
      id: 'lore',
      tone: 'lavender',
      icon: 'note',
      text: 'you have lore to log this week.',
      detail: 'write your best moment in Recap before you forget it.',
    })
  }

  return nudges.slice(0, 5)
}

/* ------------------------------------------------------------------ */
/* Store provider                                                      */
/* ------------------------------------------------------------------ */

export interface SideQuestActions {
  completeOnboarding: (answers: OnboardingAnswers) => void
  restartOnboarding: () => void
  setProfile: (patch: { name?: string; statusLabel?: string }) => void
  setNudgeTime: (time: string) => void
  setMood: (mood: Mood) => void
  setEnergy: (value: number) => void
  toggleCompletion: (questId: string) => void
  toggleSaved: (key: string, questId?: string) => void
  addArcExtra: (title: string) => void
  addUserQuest: (input: { title: string; premise: string; domain: DomainId; effort: string; steps?: string[] }) => string
  deleteUserQuest: (id: string) => void
  addGoal: (input: { title: string; domain: DomainId; why: string; milestones: string[] }) => void
  toggleMilestone: (goalId: string, milestoneId: string) => void
  deleteGoal: (goalId: string) => void
  addHabit: (input: { name: string; domain: DomainId; cadence: 'daily' | 'weekdays' }) => void
  toggleHabitToday: (habitId: string) => void
  deleteHabit: (habitId: string) => void
  addNote: (input: { title: string; body: string }) => string
  updateNote: (id: string, patch: { title?: string; body?: string }) => void
  deleteNote: (id: string) => void
  addMoneyEntry: (input: { type: 'expense' | 'income'; amountMinor: number; category: string; note: string }) => void
  deleteMoneyEntry: (id: string) => void
  addEvent: (input: { title: string; startsAt: string }) => void
  deleteEvent: (id: string) => void
  addFocusSession: (input: { minutes: number; label: string; qualifying: boolean }) => void
  setBestMoment: (weekKey: string, text: string) => void
  setArchetypeOptOut: (hidden: boolean) => void
  /* Planner — custom lists, tasks, timetable blocks and preferences. */
  addPlannerList: (input: { name: string; color?: PlannerColor }) => boolean
  updatePlannerList: (id: string, patch: { name?: string; color?: PlannerColor }) => void
  deletePlannerList: (id: string) => boolean
  addPlannerCategory: (input: { name: string; color?: PlannerColor }) => boolean
  updatePlannerCategory: (id: string, patch: { name?: string; color?: PlannerColor }) => void
  deletePlannerCategory: (id: string) => void
  addPlannerTask: (input: NewTaskInput) => void
  quickAddPlannerTask: (listId: string, text: string, defaultDueDate?: string) => QuickAddResult | null
  updatePlannerTask: (id: string, patch: TaskPatch) => void
  togglePlannerTask: (id: string) => void
  deletePlannerTask: (id: string) => void
  reorderPlannerTasks: (listId: string, orderedIds: string[]) => void
  addPlannerSubtask: (taskId: string, title: string) => void
  togglePlannerSubtask: (taskId: string, subtaskId: string) => void
  deletePlannerSubtask: (taskId: string, subtaskId: string) => void
  movePlannerTaskToDay: (taskId: string, dateKey: string) => void
  removePlannerTag: (tag: string) => void
  addPlannerBlock: (input: NewBlockInput) => void
  updatePlannerBlock: (id: string, patch: BlockPatch) => void
  deletePlannerBlock: (id: string) => void
  movePlannerBlock: (id: string, move: { start?: number; date?: string; weekday?: number }) => void
  updatePlannerSettings: (patch: Partial<PlannerSettings>) => void
  resetAll: () => void
}

export interface SaveStatus {
  status: 'saved' | 'saving' | 'error'
  /** ISO timestamp of the last confirmed server save, or null before the first one. */
  at: string | null
}

interface SideQuestContextValue {
  state: SideQuestState
  hydrated: boolean
  actions: SideQuestActions
  saveStatus: SaveStatus
  retrySave: () => void
}

const SideQuestContext = createContext<SideQuestContextValue | null>(null)

export function useSideQuest(): SideQuestContextValue {
  const value = useContext(SideQuestContext)
  if (!value) throw new Error('useSideQuest must be used inside <SideQuestProvider>')
  return value
}

function buildGoals(answers: OnboardingAnswers): Goal[] {
  const now = new Date().toISOString()
  return generatePlan(answers).map((seed) => ({
    id: seed.id,
    domain: seed.domain,
    title: seed.title,
    why: seed.why,
    pinned: seed.pinned,
    interpretation: seed.interpretation,
    source: 'plan' as const,
    milestones: seed.milestones.map((title, index) => ({ id: `${seed.id}-ms-${index}`, title, done: false })),
    createdAt: now,
  }))
}

function parseStoredState(raw: string | null): SideQuestState | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<SideQuestState>
    if (!parsed || parsed.version !== 3) return null
    const storedAnswers = { ...EMPTY_ANSWERS, ...(parsed.answers ?? {}) }
    const answers: OnboardingAnswers = isWinAnswerAnalysis(storedAnswers.winAnalysis)
      ? storedAnswers
      : { ...storedAnswers, winAnalysis: undefined }
    return {
      ...createInitialState(),
      onboarded: parsed.onboarded === true,
      answers,
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      completions: parsed.completions && typeof parsed.completions === 'object' ? parsed.completions : {},
      userQuests: Array.isArray(parsed.userQuests) ? parsed.userQuests : [],
      saved: Array.isArray(parsed.saved) ? parsed.saved : [],
      arcExtras: parsed.arcExtras && typeof parsed.arcExtras === 'object' ? parsed.arcExtras : {},
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      money: Array.isArray(parsed.money) ? parsed.money : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions : [],
      moods: parsed.moods && typeof parsed.moods === 'object' ? parsed.moods : {},
      energy: parsed.energy && typeof parsed.energy === 'object' ? parsed.energy : {},
      recapBestMoments:
        parsed.recapBestMoments && typeof parsed.recapBestMoments === 'object' ? parsed.recapBestMoments : {},
      planner: sanitizePlanner(parsed.planner),
      archetypeOptOut: parsed.archetypeOptOut === true,
    }
  } catch {
    return null
  }
}

function readLocalState(key: string): SideQuestState | null {
  try {
    return parseStoredState(window.localStorage.getItem(key))
  } catch {
    return null
  }
}

function withDisplayName(state: SideQuestState, displayName: string): SideQuestState {
  const name = displayName.trim().slice(0, 40)
  if (!name || state.answers.name === name) return state
  return { ...state, answers: { ...state.answers, name } }
}

async function pushStateToServer(state: SideQuestState): Promise<boolean> {
  try {
    const response = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: state }),
      credentials: 'same-origin',
    })
    return response.ok
  } catch {
    return false
  }
}

interface SideQuestProviderProps {
  children: ReactNode
  userId: string
  /** Serialized state saved on the account, or null for a brand-new account. */
  initialStateJson: string | null
  /** Account-level display name — the single source for the in-app name. */
  displayName: string
}

export function SideQuestProvider({ children, userId, initialStateJson, displayName }: SideQuestProviderProps) {
  const [state, setState] = useState<SideQuestState>(createInitialState)
  const [hydrated, setHydrated] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ status: 'saved', at: null })
  // Per-account cache key so two accounts sharing a device never read each other's data.
  const storageKey = `${STATE_STORAGE_KEY}:${userId}`
  // True while device-only progress is being adopted; cleared once the server has it.
  const legacyPending = useRef(false)
  const stateRef = useRef(state)
  stateRef.current = state

  const persistCurrent = useCallback(async (): Promise<boolean> => {
    setSaveStatus((prev) => ({ status: 'saving', at: prev.at }))
    const saved = await pushStateToServer(stateRef.current)
    if (saved) {
      setSaveStatus({ status: 'saved', at: new Date().toISOString() })
      if (legacyPending.current) {
        // The server holds the adopted copy now; retire the device-only key for the next account.
        legacyPending.current = false
        try {
          window.localStorage.removeItem(STATE_STORAGE_KEY)
        } catch {
          // ignore
        }
      }
    } else {
      setSaveStatus((prev) => ({ status: 'error', at: prev.at }))
    }
    return saved
  }, [])

  useEffect(() => {
    let next = parseStoredState(initialStateJson)
    if (!next) {
      next = readLocalState(storageKey)
      if (!next) {
        // First account on this device: carry over progress saved before accounts existed.
        next = readLocalState(STATE_STORAGE_KEY)
        legacyPending.current = Boolean(next)
      }
      if (!next) next = createInitialState()
    }
    setState(withDisplayName(next, displayName))
    setHydrated(true)
    // Hydrates once per account; later prop refreshes must not overwrite in-flight edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state))
    } catch {
      // Storage unavailable — the session still works in memory.
    }
    const timer = window.setTimeout(() => {
      void persistCurrent()
    }, 700)
    return () => window.clearTimeout(timer)
  }, [state, hydrated, storageKey, persistCurrent])

  // A dropped connection retries on its own as soon as the browser is back online.
  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return
    const onOnline = () => {
      void persistCurrent()
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [hydrated, persistCurrent])

  const mutatePlanner = useCallback((update: (planner: PlannerState) => PlannerState) => {
    setState((prev) => {
      const next = update(prev.planner)
      return next === prev.planner ? prev : { ...prev, planner: next }
    })
  }, [])

  const actions = useMemo<SideQuestActions>(
    () => ({
      completeOnboarding: (answers) =>
        setState((prev) => {
          const domains = answers.domains.length > 0 ? answers.domains : (['study'] as DomainId[])
          const win = answers.win.trim().slice(0, 160)
          const clean: OnboardingAnswers = {
            name: answers.name.trim().slice(0, 40) || 'legend',
            domains,
            win,
            // Always re-derived from the confirmed text — stored input is never trusted.
            winAnalysis: analyzeWinAnswer(win),
            timeBudget: answers.timeBudget,
            status: answers.status.trim().slice(0, 24) || 'trying',
            extra: answers.extra.trim().slice(0, 240),
            nudgeTime: answers.nudgeTime,
          }
          // Keep anything the user checked off before; refresh plan goals around it.
          const doneMilestones = new Map<string, string>()
          for (const goal of prev.goals) {
            for (const milestone of goal.milestones) {
              if (milestone.done && milestone.doneAt) doneMilestones.set(`${goal.id}:${milestone.title}`, milestone.doneAt)
            }
          }
          const nextGoals = buildGoals(clean).map((goal) => ({
            ...goal,
            milestones: goal.milestones.map((milestone) => {
              const doneAt = doneMilestones.get(`${goal.id}:${milestone.title}`)
              return doneAt ? { ...milestone, done: true, doneAt } : milestone
            }),
          }))
          const userGoals = prev.goals.filter((goal) => goal.source === 'user')
          return { ...prev, onboarded: true, answers: clean, goals: [...nextGoals, ...userGoals] }
        }),

      restartOnboarding: () => setState((prev) => ({ ...prev, onboarded: false })),

      setProfile: (patch) =>
        setState((prev) => ({
          ...prev,
          answers: {
            ...prev.answers,
            name: (patch.name ?? prev.answers.name).trim().slice(0, 40) || prev.answers.name,
            status: (patch.statusLabel ?? prev.answers.status).trim().slice(0, 24),
          },
        })),

      setNudgeTime: (time) => setState((prev) => ({ ...prev, answers: { ...prev.answers, nudgeTime: time } })),

      setMood: (mood) =>
        setState((prev) => {
          const today = localDateKey(new Date())
          const next = { ...prev.moods }
          if (next[today] === mood) delete next[today]
          else next[today] = mood
          return { ...prev, moods: next }
        }),

      setEnergy: (value) =>
        setState((prev) => ({
          ...prev,
          energy: { ...prev.energy, [localDateKey(new Date())]: Math.min(100, Math.max(0, Math.round(value / 5) * 5)) },
        })),

      toggleCompletion: (questId) =>
        setState((prev) => {
          const next = { ...prev.completions }
          if (next[questId]) delete next[questId]
          else next[questId] = new Date().toISOString()
          return { ...prev, completions: next }
        }),

      toggleSaved: (key) =>
        setState((prev) => ({
          ...prev,
          saved: prev.saved.includes(key) ? prev.saved.filter((item) => item !== key) : [...prev.saved, key],
        })),

      addArcExtra: (title) =>
        setState((prev) => {
          const trimmed = title.trim().slice(0, 80)
          if (!trimmed) return prev
          const today = localDateKey(new Date())
          const existing = prev.arcExtras[today] ?? []
          return {
            ...prev,
            arcExtras: { ...prev.arcExtras, [today]: [...existing, { id: newId('extra'), title: trimmed, createdAt: new Date().toISOString() }] },
          }
        }),

      addUserQuest: ({ title, premise, domain, effort, steps }) => {
        const id = newId('uq')
        setState((prev) => ({
          ...prev,
          userQuests: [
            {
              id,
              title: title.trim().slice(0, 80),
              premise: premise.trim().slice(0, 120),
              domain,
              effort: effort.trim().slice(0, 20) || '10 min',
              tone: ['lavender', 'paper', 'coral'][prev.userQuests.length % 3] as QuestTone,
              icon: DOMAIN_MAP[domain].icon,
              steps: steps && steps.length > 0 ? steps : ['set a tiny timer', 'do the thing', 'mark it done — that counts'],
              createdAt: new Date().toISOString(),
            },
            ...prev.userQuests,
          ],
        }))
        return id
      },

      deleteUserQuest: (id) =>
        setState((prev) => {
          const completions = { ...prev.completions }
          delete completions[id]
          return { ...prev, userQuests: prev.userQuests.filter((quest) => quest.id !== id), completions }
        }),

      addGoal: ({ title, domain, why, milestones }) =>
        setState((prev) => ({
          ...prev,
          goals: [
            ...prev.goals,
            {
              id: newId('goal'),
              domain,
              title: title.trim().slice(0, 90),
              why: why.trim().slice(0, 140),
              source: 'user',
              milestones: milestones
                .map((milestone) => milestone.trim().slice(0, 90))
                .filter(Boolean)
                .map((title) => ({ id: newId('ms'), title, done: false })),
              createdAt: new Date().toISOString(),
            },
          ],
        })),

      toggleMilestone: (goalId, milestoneId) =>
        setState((prev) => {
          const nowDone = !prev.goals.find((goal) => goal.id === goalId)?.milestones.find((ms) => ms.id === milestoneId)?.done
          return {
            ...prev,
            goals: prev.goals.map((goal) =>
              goal.id !== goalId
                ? goal
                : {
                    ...goal,
                    milestones: goal.milestones.map((milestone) =>
                      milestone.id !== milestoneId
                        ? milestone
                        : { ...milestone, done: nowDone, doneAt: nowDone ? new Date().toISOString() : undefined },
                    ),
                  },
            ),
          }
        }),

      deleteGoal: (goalId) =>
        setState((prev) => ({ ...prev, goals: prev.goals.filter((goal) => goal.id !== goalId) })),

      addHabit: ({ name, domain, cadence }) =>
        setState((prev) => ({
          ...prev,
          habits: [
            ...prev.habits,
            { id: newId('habit'), name: name.trim().slice(0, 60), domain, cadence, completions: [], createdAt: new Date().toISOString() },
          ],
        })),

      toggleHabitToday: (habitId) =>
        setState((prev) => {
          const today = localDateKey(new Date())
          return {
            ...prev,
            habits: prev.habits.map((habit) => {
              if (habit.id !== habitId) return habit
              const had = habit.completions.includes(today)
              return {
                ...habit,
                completions: had ? habit.completions.filter((day) => day !== today) : [...habit.completions, today],
              }
            }),
          }
        }),

      deleteHabit: (habitId) => setState((prev) => ({ ...prev, habits: prev.habits.filter((habit) => habit.id !== habitId) })),

      addNote: ({ title, body }) => {
        const id = newId('note')
        setState((prev) => ({
          ...prev,
          notes: [
            { id, title: title.trim().slice(0, 80) || 'untitled note', body: body.slice(0, 8000), updatedAt: new Date().toISOString() },
            ...prev.notes,
          ],
        }))
        return id
      },

      updateNote: (id, patch) =>
        setState((prev) => ({
          ...prev,
          notes: prev.notes.map((note) =>
            note.id === id
              ? {
                  ...note,
                  title: (patch.title ?? note.title).trim().slice(0, 80) || 'untitled note',
                  body: (patch.body ?? note.body).slice(0, 8000),
                  updatedAt: new Date().toISOString(),
                }
              : note,
          ),
        })),

      deleteNote: (id) => setState((prev) => ({ ...prev, notes: prev.notes.filter((note) => note.id !== id) })),

      addMoneyEntry: ({ type, amountMinor, category, note }) =>
        setState((prev) => ({
          ...prev,
          money: [
            {
              id: newId('txn'),
              type,
              amountMinor: Math.max(1, Math.round(amountMinor)),
              category: category.trim().slice(0, 30) || 'misc',
              note: note.trim().slice(0, 80),
              occurredAt: new Date().toISOString(),
            },
            ...prev.money,
          ],
        })),

      deleteMoneyEntry: (id) => setState((prev) => ({ ...prev, money: prev.money.filter((entry) => entry.id !== id) })),

      addEvent: ({ title, startsAt }) =>
        setState((prev) => ({
          ...prev,
          events: [...prev.events, { id: newId('evt'), title: title.trim().slice(0, 80), startsAt }].sort((a, b) =>
            a.startsAt.localeCompare(b.startsAt),
          ),
        })),

      deleteEvent: (id) => setState((prev) => ({ ...prev, events: prev.events.filter((event) => event.id !== id) })),

      addFocusSession: ({ minutes, label, qualifying }) =>
        setState((prev) => ({
          ...prev,
          focusSessions: [
            {
              id: newId('focus'),
              minutes: Math.max(1, Math.round(minutes)),
              label: label.trim().slice(0, 60) || 'side quest',
              completedAt: new Date().toISOString(),
              qualifying,
            },
            ...prev.focusSessions,
          ],
        })),

      setBestMoment: (weekKey, text) =>
        setState((prev) => ({
          ...prev,
          recapBestMoments: { ...prev.recapBestMoments, [weekKey]: text.slice(0, 240) },
        })),

      setArchetypeOptOut: (hidden) => setState((prev) => ({ ...prev, archetypeOptOut: hidden })),

      addPlannerList: (input) => {
        const result = addList(stateRef.current.planner, input)
        if (!result.id) return false
        mutatePlanner((planner) => addList(planner, input).planner)
        return true
      },

      updatePlannerList: (id, patch) => mutatePlanner((planner) => updateList(planner, id, patch)),

      deletePlannerList: (id) => {
        const planner = stateRef.current.planner
        if (planner.lists.length <= 1 || !planner.lists.some((list) => list.id === id)) return false
        mutatePlanner((current) => deleteList(current, id))
        return true
      },

      addPlannerCategory: (input) => {
        const result = addCategory(stateRef.current.planner, input)
        if (!result.id) return false
        mutatePlanner((planner) => addCategory(planner, input).planner)
        return true
      },

      updatePlannerCategory: (id, patch) => mutatePlanner((planner) => updateCategory(planner, id, patch)),

      deletePlannerCategory: (id) => mutatePlanner((planner) => deleteCategory(planner, id)),

      addPlannerTask: (input) => mutatePlanner((planner) => addTask(planner, input).planner),

      quickAddPlannerTask: (listId, text, defaultDueDate = '') => {
        const result = quickAddTask(stateRef.current.planner, listId, text, new Date(), defaultDueDate)
        if (!result) return null
        mutatePlanner((planner) => quickAddTask(planner, listId, text, new Date(), defaultDueDate)?.planner ?? planner)
        return result.result
      },

      updatePlannerTask: (id, patch) => mutatePlanner((planner) => updateTask(planner, id, patch)),

      togglePlannerTask: (id) => mutatePlanner((planner) => toggleTask(planner, id).planner),

      deletePlannerTask: (id) => mutatePlanner((planner) => deleteTask(planner, id)),

      reorderPlannerTasks: (listId, orderedIds) => mutatePlanner((planner) => reorderTasks(planner, listId, orderedIds)),

      addPlannerSubtask: (taskId, title) => mutatePlanner((planner) => addSubtask(planner, taskId, title)),

      togglePlannerSubtask: (taskId, subtaskId) => mutatePlanner((planner) => toggleSubtask(planner, taskId, subtaskId)),

      deletePlannerSubtask: (taskId, subtaskId) => mutatePlanner((planner) => deleteSubtask(planner, taskId, subtaskId)),

      movePlannerTaskToDay: (taskId, dateKey) => mutatePlanner((planner) => moveTaskToDate(planner, taskId, dateKey)),

      removePlannerTag: (tag) => mutatePlanner((planner) => removeTagEverywhere(planner, tag)),

      addPlannerBlock: (input) => mutatePlanner((planner) => addBlock(planner, input).planner),

      updatePlannerBlock: (id, patch) => mutatePlanner((planner) => updateBlock(planner, id, patch)),

      deletePlannerBlock: (id) => mutatePlanner((planner) => deleteBlock(planner, id)),

      movePlannerBlock: (id, move) => mutatePlanner((planner) => moveBlock(planner, id, move)),

      updatePlannerSettings: (patch) => mutatePlanner((planner) => updateSettings(planner, patch)),

      resetAll: () => {
        try {
          window.localStorage.removeItem(storageKey)
          window.localStorage.removeItem(STATE_STORAGE_KEY)
        } catch {
          // ignore
        }
        // The account profile (and its display name) survives a data wipe.
        setState((prev) => withDisplayName(createInitialState(), prev.answers.name))
      },
    }),
    [storageKey, mutatePlanner],
  )

  const retrySave = useCallback(() => {
    void persistCurrent()
  }, [persistCurrent])

  const value = useMemo<SideQuestContextValue>(
    () => ({ state, hydrated, actions, saveStatus, retrySave }),
    [state, hydrated, actions, saveStatus, retrySave],
  )

  return <SideQuestContext.Provider value={value}>{children}</SideQuestContext.Provider>
}
