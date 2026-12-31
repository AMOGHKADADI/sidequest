/**
 * Server-side gate for the per-account 2027 plan document. The browser is never trusted to send a
 * well-formed or bounded payload: every top-level collection is type-checked and capped before it
 * reaches Postgres (the jsonb column plus the route's byte limit are the outer guards).
 */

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
  }
}
