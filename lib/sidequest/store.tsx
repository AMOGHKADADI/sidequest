'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import {
  LIBRARY_QUESTS,
  libraryQuestById,
  userQuestTone,
  type Quest,
  type QuestDomain,
  type QuestIcon,
  type QuestTone,
} from './library'

export const STATE_STORAGE_KEY = 'sidequest.state.v2'
export const THEME_STORAGE_KEY = 'sidequest.theme'

/* ------------------------------------------------------------------ */
/* XP rules — documented and idempotent per qualifying source event    */
/* ------------------------------------------------------------------ */

export const XP_RULES = {
  quest: 10,
  arcItem: 10,
  habit: 3,
  focus: 5,
  milestone: 15,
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

export function levelProgress(xp: number): {
  level: number
  current: number
  needed: number
  into: number
  percent: number
} {
  const level = levelForXp(xp)
  const current = xpForLevel(level)
  const next = xpForLevel(level + 1)
  const needed = next - current
  const into = Math.max(0, xp - current)
  return { level, current, needed, into, percent: Math.min(100, Math.round((into / needed) * 100)) }
}

/* ------------------------------------------------------------------ */
/* Date helpers (local time zone; instants stored as ISO UTC)          */
/* ------------------------------------------------------------------ */

export function localDateKey(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function startOfWeek(value: Date): Date {
  const date = new Date(value.getFullYear(), value.getMonth(), value.getDate())
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return date
}

export function addDays(value: Date, days: number): Date {
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return date
}

export function weekStartKey(value: Date): string {
  return localDateKey(startOfWeek(value))
}

export function formatWeekRange(weekStart: Date): string {
  const end = addDays(weekStart, 6)
  const fmt = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${fmt(weekStart)} – ${fmt(end)}`
}

/* ------------------------------------------------------------------ */
/* State shape                                                         */
/* ------------------------------------------------------------------ */

export type Mood = 'low' | 'meh' | 'good' | 'great'
export type HabitCadence = 'daily' | 'weekdays'

export interface ArcItem {
  id: string
  title: string
  done: boolean
  doneAt?: string
}

export interface UserQuest {
  id: string
  title: string
  premise: string
  domain: QuestDomain
  effort: string
  tone: QuestTone
  icon: QuestIcon
  status: 'idle' | 'active' | 'done'
  completedAt?: string
  saved?: boolean
  createdAt: string
}

export interface Habit {
  id: string
  name: string
  cadence: HabitCadence
  completions: string[]
  createdAt: string
}

export interface Milestone {
  id: string
  title: string
  done: boolean
  doneAt?: string
}

export interface Goal {
  id: string
  title: string
  domain: QuestDomain
  why: string
  milestones: Milestone[]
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
  /** Stored as a positive integer number of paise (minor units). */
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

export interface XpEvent {
  id: string
  points: number
  reason: string
  sourceId: string
  createdAt: string
}

export interface QuestProgress {
  status: 'idle' | 'active' | 'done'
  completedAt?: string
  saved?: boolean
}

export interface SideQuestState {
  version: 2
  profile: { name: string; statusLabel: string }
  quests: Record<string, QuestProgress>
  userQuests: UserQuest[]
  arc: { title: string; items: ArcItem[] }
  habits: Habit[]
  goals: Goal[]
  notes: Note[]
  money: MoneyEntry[]
  events: CalendarEvent[]
  focusSessions: FocusSession[]
  xpEvents: XpEvent[]
  mood: Mood | null
  energy: number | null
  recapBestMoments: Record<string, string>
}

export function createInitialState(): SideQuestState {
  return {
    version: 2,
    profile: { name: 'Amogh', statusLabel: 'trying' },
    quests: {},
    userQuests: [],
    arc: {
      title: 'lock in arc',
      items: [
        { id: 'arc-com', title: 'physics — COM lecture', done: false },
        { id: 'arc-math', title: 'math — straight lines (30 min)', done: false },
        { id: 'arc-sat', title: 'SAT — reading practice (20 min)', done: false },
      ],
    },
    habits: [
      { id: 'habit-walk', name: '10-minute walk', cadence: 'daily', completions: [], createdAt: new Date(2026, 0, 1).toISOString() },
      { id: 'habit-sleep', name: 'lights out before midnight', cadence: 'daily', completions: [], createdAt: new Date(2026, 0, 1).toISOString() },
    ],
    goals: [
      {
        id: 'goal-semester',
        title: 'get through this semester without losing it',
        domain: 'study',
        why: 'because passing is nice and so is sleeping',
        milestones: [
          { id: 'ms-com', title: 'finish COM lecture notes', done: false },
          { id: 'ms-lines', title: 'revise straight lines', done: false },
          { id: 'ms-sat', title: 'one full SAT reading section', done: false },
        ],
        createdAt: new Date(2026, 0, 1).toISOString(),
      },
    ],
    notes: [],
    money: [],
    events: [],
    focusSessions: [],
    xpEvents: [],
    mood: null,
    energy: null,
    recapBestMoments: {},
  }
}

/* ------------------------------------------------------------------ */
/* Derived metrics (always derived from stored records)                */
/* ------------------------------------------------------------------ */

export function computeXp(state: Pick<SideQuestState, 'xpEvents'>): number {
  return state.xpEvents.reduce((total, event) => total + event.points, 0)
}

function questCompletionDates(state: SideQuestState): string[] {
  const dates: string[] = []
  for (const progress of Object.values(state.quests)) {
    if (progress.status === 'done' && progress.completedAt) dates.push(progress.completedAt)
  }
  for (const quest of state.userQuests) {
    if (quest.status === 'done' && quest.completedAt) dates.push(quest.completedAt)
  }
  for (const item of state.arc.items) {
    if (item.done && item.doneAt) dates.push(item.doneAt)
  }
  return dates
}

export function completedQuestCount(state: SideQuestState): number {
  return questCompletionDates(state).length
}

export function completedTodayCount(state: SideQuestState, now: Date = new Date()): number {
  const today = localDateKey(now)
  const quests = questCompletionDates(state).filter((value) => localDateKey(value) === today).length
  const habits = state.habits.filter((habit) => habit.completions.includes(today)).length
  return quests + habits
}

/** Consecutive local days with any qualifying completion, ending today or yesterday. */
export function computeStreak(state: SideQuestState, now: Date = new Date()): number {
  const days = new Set<string>()
  for (const value of questCompletionDates(state)) days.add(localDateKey(value))
  for (const habit of state.habits) for (const day of habit.completions) days.add(day)
  for (const session of state.focusSessions) days.add(localDateKey(session.completedAt))
  for (const goal of state.goals) {
    for (const milestone of goal.milestones) {
      if (milestone.done && milestone.doneAt) days.add(localDateKey(milestone.doneAt))
    }
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let cursor = days.has(localDateKey(today)) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(localDateKey(cursor))) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function domainClears(state: SideQuestState): Record<QuestDomain, number> {
  const clears: Record<QuestDomain, number> = {
    study: 0,
    money: 0,
    body: 0,
    creative: 0,
    career: 0,
    irl: 0,
    chaos: 0,
    home: 0,
  }
  for (const quest of LIBRARY_QUESTS) {
    if (state.quests[quest.id]?.status === 'done') clears[quest.domain] += 1
  }
  for (const quest of state.userQuests) {
    if (quest.status === 'done') clears[quest.domain] += 1
  }
  return clears
}

export interface BadgeDefinition {
  id: string
  label: string
  condition: string
  icon: QuestIcon
  earned: (state: SideQuestState) => boolean
}

export const BADGES: readonly BadgeDefinition[] = [
  {
    id: 'consistent',
    label: 'Consistent',
    condition: 'Reach a 7-day streak',
    icon: 'spark',
    earned: (state) => computeStreak(state) >= 7,
  },
  {
    id: 'quest-hunter',
    label: 'Quest Hunter',
    condition: 'Complete 5 quests',
    icon: 'scroll',
    earned: (state) => completedQuestCount(state) >= 5,
  },
  {
    id: 'lock-in',
    label: 'Lock In',
    condition: 'Finish 5 qualifying focus sessions',
    icon: 'cap',
    earned: (state) => state.focusSessions.filter((session) => session.qualifying).length >= 5,
  },
  {
    id: 'touch-grass',
    label: 'Touch Grass',
    condition: 'Complete “touch grass before 4pm”',
    icon: 'footprints',
    earned: (state) => state.quests['touch-grass']?.status === 'done',
  },
  {
    id: 'no-spend',
    label: 'No Spend',
    condition: 'Complete “n0 spend day”',
    icon: 'wallet',
    earned: (state) => state.quests['n0-spend']?.status === 'done',
  },
]

export interface WeekMetrics {
  questsCleared: number
  focusMinutes: number
  habitsDone: number
  xpEarned: number
  focusSessions: number
}

export function getWeekMetrics(state: SideQuestState, now: Date = new Date()): WeekMetrics {
  const start = startOfWeek(now)
  const end = addDays(start, 7)
  const inWeek = (value: string | Date) => {
    const time = (typeof value === 'string' ? new Date(value) : value).getTime()
    return time >= start.getTime() && time < end.getTime()
  }
  const startKey = localDateKey(start)
  const endKey = localDateKey(end)

  const questsCleared = questCompletionDates(state).filter(inWeek).length
  const focusSessions = state.focusSessions.filter((session) => inWeek(session.completedAt))
  const focusMinutes = focusSessions.reduce((total, session) => total + session.minutes, 0)
  const habitsDone = state.habits.reduce(
    (total, habit) => total + habit.completions.filter((day) => day >= startKey && day < endKey).length,
    0,
  )
  const xpEarned = state.xpEvents.filter((event) => inWeek(event.createdAt)).reduce((total, event) => total + event.points, 0)

  return { questsCleared, focusMinutes, habitsDone, xpEarned, focusSessions: focusSessions.length }
}

/* ------------------------------------------------------------------ */
/* Resolution helpers                                                  */
/* ------------------------------------------------------------------ */

export interface ResolvedQuest extends Quest {
  status: 'idle' | 'active' | 'done'
  completedAt?: string
  saved: boolean
}

export function resolveFeedQuests(state: SideQuestState): ResolvedQuest[] {
  const library: ResolvedQuest[] = LIBRARY_QUESTS.map((quest) => {
    const progress = state.quests[quest.id]
    return {
      ...quest,
      status: progress?.status ?? 'idle',
      completedAt: progress?.completedAt,
      saved: progress?.saved === true,
    }
  })
  const mine: ResolvedQuest[] = state.userQuests.map((quest) => ({
    id: quest.id,
    title: quest.title,
    premise: quest.premise || 'yours. no notes.',
    domain: quest.domain,
    filters: ['For You'],
    icon: quest.icon,
    effort: quest.effort,
    tone: quest.tone,
    steps: ['set a tiny timer', 'do the thing', 'mark it done — that counts'],
    yours: true,
    status: quest.status,
    completedAt: quest.completedAt,
    saved: quest.saved === true,
  }))
  return [...mine, ...library]
}

/* ------------------------------------------------------------------ */
/* Store provider                                                      */
/* ------------------------------------------------------------------ */

type ThemePreference = 'system' | 'light' | 'dark'

export interface SideQuestActions {
  setMood: (mood: Mood) => void
  setEnergy: (value: number) => void
  toggleArcItem: (id: string) => void
  addArcItem: (title: string) => void
  toggleSaved: (questId: string) => void
  startQuest: (questId: string) => void
  completeQuest: (questId: string) => void
  undoQuest: (questId: string) => void
  addUserQuest: (input: { title: string; premise: string; domain: QuestDomain; effort: string }) => string
  addGoal: (input: { title: string; domain: QuestDomain; why: string; milestones: string[] }) => void
  toggleMilestone: (goalId: string, milestoneId: string) => void
  addHabit: (input: { name: string; cadence: HabitCadence }) => void
  toggleHabitToday: (habitId: string) => void
  addNote: (input: { title: string; body: string }) => string
  updateNote: (id: string, patch: { title?: string; body?: string }) => void
  deleteNote: (id: string) => void
  addMoneyEntry: (input: { type: 'expense' | 'income'; amountMinor: number; category: string; note: string }) => void
  deleteMoneyEntry: (id: string) => void
  addEvent: (input: { title: string; startsAt: string }) => void
  deleteEvent: (id: string) => void
  addFocusSession: (input: { minutes: number; label: string; qualifying: boolean }) => void
  setBestMoment: (weekStart: string, text: string) => void
  setProfile: (patch: { name?: string; statusLabel?: string }) => void
  resetAll: () => void
}

interface SideQuestContextValue {
  state: SideQuestState
  hydrated: boolean
  actions: SideQuestActions
  theme: ThemePreference
  setTheme: (theme: ThemePreference) => void
}

const SideQuestContext = createContext<SideQuestContextValue | null>(null)

export function useSideQuest(): SideQuestContextValue {
  const value = useContext(SideQuestContext)
  if (!value) throw new Error('useSideQuest must be used inside <SideQuestProvider>')
  return value
}

function newId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}`
}

function awardXp(events: XpEvent[], input: { points: number; reason: string; sourceId: string }): XpEvent[] {
  if (events.some((event) => event.sourceId === input.sourceId)) return events
  return [
    ...events,
    { id: input.sourceId, points: input.points, reason: input.reason, sourceId: input.sourceId, createdAt: new Date().toISOString() },
  ]
}

function revokeXp(events: XpEvent[], sourceId: string): XpEvent[] {
  return events.filter((event) => event.sourceId !== sourceId)
}

function loadState(): SideQuestState {
  const initial = createInitialState()
  try {
    const raw = window.localStorage.getItem(STATE_STORAGE_KEY)
    if (!raw) return initial
    const parsed = JSON.parse(raw) as Partial<SideQuestState>
    if (!parsed || parsed.version !== 2) return initial
    return {
      ...initial,
      profile: { ...initial.profile, ...(parsed.profile ?? {}) },
      quests: parsed.quests && typeof parsed.quests === 'object' ? parsed.quests : {},
      userQuests: Array.isArray(parsed.userQuests) ? parsed.userQuests : [],
      arc: parsed.arc && Array.isArray(parsed.arc.items) ? { ...initial.arc, ...parsed.arc } : initial.arc,
      habits: Array.isArray(parsed.habits) ? parsed.habits : initial.habits,
      goals: Array.isArray(parsed.goals) ? parsed.goals : initial.goals,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      money: Array.isArray(parsed.money) ? parsed.money : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      focusSessions: Array.isArray(parsed.focusSessions) ? parsed.focusSessions : [],
      xpEvents: Array.isArray(parsed.xpEvents) ? parsed.xpEvents : [],
      mood: parsed.mood ?? null,
      energy: typeof parsed.energy === 'number' ? parsed.energy : null,
      recapBestMoments: parsed.recapBestMoments && typeof parsed.recapBestMoments === 'object' ? parsed.recapBestMoments : {},
    }
  } catch {
    return initial
  }
}

function readStoredTheme(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (value === 'light' || value === 'dark') return value
  } catch {
    // ignore
  }
  return 'system'
}

export function SideQuestProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SideQuestState>(createInitialState)
  const [hydrated, setHydrated] = useState(false)
  const [theme, setThemeState] = useState<ThemePreference>('system')

  useEffect(() => {
    setState(loadState())
    setThemeState(readStoredTheme())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage unavailable — the session still works in memory.
    }
  }, [state, hydrated])

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next)
    try {
      if (next === 'system') window.localStorage.removeItem(THEME_STORAGE_KEY)
      else window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      root.classList.toggle('dark', dark)
      root.classList.toggle('light', !dark)
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  const actions = useMemo<SideQuestActions>(
    () => ({
      setMood: (mood) => setState((prev) => ({ ...prev, mood: prev.mood === mood ? null : mood })),
      setEnergy: (value) =>
        setState((prev) => ({ ...prev, energy: Math.min(100, Math.max(0, Math.round(value / 5) * 5)) })),

      toggleArcItem: (id) =>
        setState((prev) => {
          const item = prev.arc.items.find((entry) => entry.id === id)
          if (!item) return prev
          const nowDone = !item.done
          const items = prev.arc.items.map((entry) =>
            entry.id === id
              ? { ...entry, done: nowDone, doneAt: nowDone ? new Date().toISOString() : undefined }
              : entry,
          )
          const sourceId = `arc:${id}`
          const xpEvents = nowDone
            ? awardXp(prev.xpEvents, { points: XP_RULES.arcItem, reason: 'arc item done', sourceId })
            : revokeXp(prev.xpEvents, sourceId)
          return { ...prev, arc: { ...prev.arc, items }, xpEvents }
        }),

      addArcItem: (title) =>
        setState((prev) => {
          const trimmed = title.trim().slice(0, 80)
          if (!trimmed) return prev
          return {
            ...prev,
            arc: { ...prev.arc, items: [...prev.arc.items, { id: newId('arc'), title: trimmed, done: false }] },
          }
        }),

      toggleSaved: (questId) =>
        setState((prev) => {
          if (libraryQuestById(questId)) {
            const progress = prev.quests[questId] ?? { status: 'idle' as const }
            return {
              ...prev,
              quests: { ...prev.quests, [questId]: { ...progress, saved: !progress.saved } },
            }
          }
          return {
            ...prev,
            userQuests: prev.userQuests.map((quest) =>
              quest.id === questId ? { ...quest, saved: !quest.saved } : quest,
            ),
          }
        }),

      startQuest: (questId) =>
        setState((prev) => {
          if (libraryQuestById(questId)) {
            const progress = prev.quests[questId] ?? { status: 'idle' as const }
            if (progress.status === 'done') return prev
            return { ...prev, quests: { ...prev.quests, [questId]: { ...progress, status: 'active' } } }
          }
          return {
            ...prev,
            userQuests: prev.userQuests.map((quest) =>
              quest.id === questId && quest.status !== 'done' ? { ...quest, status: 'active' } : quest,
            ),
          }
        }),

      completeQuest: (questId) =>
        setState((prev) => {
          const now = new Date().toISOString()
          const sourceId = `quest:${questId}`
          const xpEvents = awardXp(prev.xpEvents, { points: XP_RULES.quest, reason: 'quest complete', sourceId })
          if (libraryQuestById(questId)) {
            const progress = prev.quests[questId] ?? { status: 'idle' as const }
            if (progress.status === 'done') return prev
            return {
              ...prev,
              quests: { ...prev.quests, [questId]: { ...progress, status: 'done', completedAt: now } },
              xpEvents,
            }
          }
          return {
            ...prev,
            userQuests: prev.userQuests.map((quest) =>
              quest.id === questId ? { ...quest, status: 'done', completedAt: now } : quest,
            ),
            xpEvents,
          }
        }),

      undoQuest: (questId) =>
        setState((prev) => {
          const sourceId = `quest:${questId}`
          const xpEvents = revokeXp(prev.xpEvents, sourceId)
          if (libraryQuestById(questId)) {
            const progress = prev.quests[questId]
            if (!progress) return prev
            return {
              ...prev,
              quests: { ...prev.quests, [questId]: { ...progress, status: 'idle', completedAt: undefined } },
              xpEvents,
            }
          }
          return {
            ...prev,
            userQuests: prev.userQuests.map((quest) =>
              quest.id === questId ? { ...quest, status: 'idle', completedAt: undefined } : quest,
            ),
            xpEvents,
          }
        }),

      addUserQuest: ({ title, premise, domain, effort }) => {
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
              tone: userQuestTone(prev.userQuests.length),
              icon: 'spark',
              status: 'idle',
              createdAt: new Date().toISOString(),
            },
            ...prev.userQuests,
          ],
        }))
        return id
      },

      addGoal: ({ title, domain, why, milestones }) =>
        setState((prev) => ({
          ...prev,
          goals: [
            {
              id: newId('goal'),
              title: title.trim().slice(0, 90),
              domain,
              why: why.trim().slice(0, 140),
              milestones: milestones
                .map((milestone) => milestone.trim().slice(0, 90))
                .filter(Boolean)
                .map((milestone) => ({ id: newId('ms'), title: milestone, done: false })),
              createdAt: new Date().toISOString(),
            },
            ...prev.goals,
          ],
        })),

      toggleMilestone: (goalId, milestoneId) =>
        setState((prev) => {
          let nowDone = false
          const goals = prev.goals.map((goal) => {
            if (goal.id !== goalId) return goal
            return {
              ...goal,
              milestones: goal.milestones.map((milestone) => {
                if (milestone.id !== milestoneId) return milestone
                nowDone = !milestone.done
                return {
                  ...milestone,
                  done: nowDone,
                  doneAt: nowDone ? new Date().toISOString() : undefined,
                }
              }),
            }
          })
          const sourceId = `milestone:${milestoneId}`
          const xpEvents = nowDone
            ? awardXp(prev.xpEvents, { points: XP_RULES.milestone, reason: 'milestone done', sourceId })
            : revokeXp(prev.xpEvents, sourceId)
          return { ...prev, goals, xpEvents }
        }),

      addHabit: ({ name, cadence }) =>
        setState((prev) => ({
          ...prev,
          habits: [
            ...prev.habits,
            { id: newId('habit'), name: name.trim().slice(0, 60), cadence, completions: [], createdAt: new Date().toISOString() },
          ],
        })),

      toggleHabitToday: (habitId) =>
        setState((prev) => {
          const today = localDateKey(new Date())
          const habit = prev.habits.find((entry) => entry.id === habitId)
          if (!habit) return prev
          const had = habit.completions.includes(today)
          const sourceId = `habit:${habitId}:${today}`
          const xpEvents = had
            ? revokeXp(prev.xpEvents, sourceId)
            : awardXp(prev.xpEvents, { points: XP_RULES.habit, reason: 'habit done', sourceId })
          return {
            ...prev,
            habits: prev.habits.map((entry) =>
              entry.id === habitId
                ? {
                    ...entry,
                    completions: had
                      ? entry.completions.filter((day) => day !== today)
                      : [...entry.completions, today],
                  }
                : entry,
            ),
            xpEvents,
          }
        }),

      addNote: ({ title, body }) => {
        const id = newId('note')
        const now = new Date().toISOString()
        setState((prev) => ({
          ...prev,
          notes: [{ id, title: title.trim().slice(0, 80) || 'untitled note', body: body.slice(0, 8000), updatedAt: now }, ...prev.notes],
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

      deleteNote: (id) =>
        setState((prev) => ({ ...prev, notes: prev.notes.filter((note) => note.id !== id) })),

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

      deleteMoneyEntry: (id) =>
        setState((prev) => ({ ...prev, money: prev.money.filter((entry) => entry.id !== id) })),

      addEvent: ({ title, startsAt }) =>
        setState((prev) => ({
          ...prev,
          events: [...prev.events, { id: newId('evt'), title: title.trim().slice(0, 80), startsAt }].sort((a, b) =>
            a.startsAt.localeCompare(b.startsAt),
          ),
        })),

      deleteEvent: (id) =>
        setState((prev) => ({ ...prev, events: prev.events.filter((event) => event.id !== id) })),

      addFocusSession: ({ minutes, label, qualifying }) =>
        setState((prev) => {
          const id = newId('focus')
          const session: FocusSession = {
            id,
            minutes: Math.max(1, Math.round(minutes)),
            label: label.trim().slice(0, 60) || 'side quest',
            completedAt: new Date().toISOString(),
            qualifying,
          }
          const xpEvents = qualifying
            ? awardXp(prev.xpEvents, { points: XP_RULES.focus, reason: 'focus session', sourceId: `focus:${id}` })
            : prev.xpEvents
          return { ...prev, focusSessions: [session, ...prev.focusSessions], xpEvents }
        }),

      setBestMoment: (weekKey, text) =>
        setState((prev) => {
          const clean = text.slice(0, 240)
          const recapBestMoments = { ...prev.recapBestMoments, [weekKey]: clean }
          const sourceId = `reflection:${weekKey}`
          const xpEvents =
            clean.trim().length > 0
              ? awardXp(prev.xpEvents, { points: XP_RULES.reflection, reason: 'weekly reflection', sourceId })
              : revokeXp(prev.xpEvents, sourceId)
          return { ...prev, recapBestMoments, xpEvents }
        }),

      setProfile: (patch) =>
        setState((prev) => ({
          ...prev,
          profile: {
            name: (patch.name ?? prev.profile.name).trim().slice(0, 30) || prev.profile.name,
            statusLabel: (patch.statusLabel ?? prev.profile.statusLabel).trim().slice(0, 40),
          },
        })),

      resetAll: () => {
        try {
          window.localStorage.removeItem(STATE_STORAGE_KEY)
        } catch {
          // ignore
        }
        setState(createInitialState())
      },
    }),
    [],
  )

  const value = useMemo<SideQuestContextValue>(
    () => ({ state, hydrated, actions, theme, setTheme }),
    [state, hydrated, actions, theme, setTheme],
  )

  return <SideQuestContext.Provider value={value}>{children}</SideQuestContext.Provider>
}
