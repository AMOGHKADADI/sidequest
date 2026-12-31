import { randomUUID } from 'node:crypto'

import type { EmailPreferences } from '../email/catalog'
import { EMAIL_CATEGORIES, normalizePreferences, preferenceChanges } from '../email/catalog'

import { getDb, withTransaction } from './db.server'
import type { AuthProvider, PublicUser } from './types'

export type { AuthProvider, PublicUser }

export interface UserRecord {
  id: string
  provider: AuthProvider
  providerSubject: string | null
  email: string | null
  emailVerified: boolean
  passwordHash: string | null
  displayName: string | null
  displayNameSetAt: string | null
  emailPrefsCompletedAt: string | null
  preferences: EmailPreferences
  createdAt: string
  lastSignInAt: string | null
}

interface UserRow {
  id: string
  provider: AuthProvider
  provider_subject: string | null
  email: string | null
  email_verified: number
  password_hash: string | null
  display_name: string | null
  display_name_set_at: string | null
  email_prefs_completed_at: string | null
  weekly_recap: number
  goal_reminders: number
  monthly_summary: number
  product_updates: number
  created_at: string
  last_sign_in_at: string | null
}

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    provider: row.provider,
    providerSubject: row.provider_subject,
    email: row.email,
    emailVerified: row.email_verified === 1,
    passwordHash: row.password_hash,
    displayName: row.display_name,
    displayNameSetAt: row.display_name_set_at,
    emailPrefsCompletedAt: row.email_prefs_completed_at,
    preferences: {
      weeklyRecap: row.weekly_recap === 1,
      goalReminders: row.goal_reminders === 1,
      monthlySummary: row.monthly_summary === 1,
      productUpdates: row.product_updates === 1,
    },
    createdAt: row.created_at,
    lastSignInAt: row.last_sign_in_at,
  }
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    provider: user.provider,
    isGuest: user.provider === 'guest',
    email: user.email,
    emailVerified: user.emailVerified,
    displayName: user.displayName,
    preferences: user.preferences,
    emailPrefsCompletedAt: user.emailPrefsCompletedAt,
    createdAt: user.createdAt,
  }
}

export function findUserById(id: string): UserRecord | null {
  const row = getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined
  return row ? toRecord(row) : null
}

export function findUserByIdentity(provider: AuthProvider, subject: string): UserRecord | null {
  const row = getDb()
    .prepare('SELECT * FROM users WHERE provider = ? AND provider_subject = ?')
    .get(provider, subject) as UserRow | undefined
  return row ? toRecord(row) : null
}

export function findEmailUser(email: string): UserRecord | null {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE provider = 'email' AND email = ?")
    .get(email) as UserRow | undefined
  return row ? toRecord(row) : null
}

interface CreateUserInput {
  provider: AuthProvider
  providerSubject?: string | null
  email?: string | null
  emailVerified?: boolean
  passwordHash?: string | null
  displayName?: string | null
}

/**
 * Creates an identity row exactly once. A second call for the same provider identity returns the
 * existing account instead of creating a duplicate, which keeps OAuth retries and double-submits safe.
 */
export function createUser(input: CreateUserInput): { user: UserRecord; created: boolean } {
  const db = getDb()
  const now = new Date().toISOString()
  const id = randomUUID()
  const subject = input.provider === 'guest' ? null : (input.providerSubject ?? null)
  const email = input.provider === 'email' || input.provider === 'google' ? (input.email ?? null) : null

  if (input.provider !== 'guest' && subject) {
    const existing = findUserByIdentity(input.provider, subject)
    if (existing) return { user: existing, created: false }
  }

  try {
    db.prepare(
      `INSERT INTO users (id, provider, provider_subject, email, email_verified, password_hash, display_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.provider,
      subject,
      email,
      input.emailVerified ? 1 : 0,
      input.passwordHash ?? null,
      input.displayName ?? null,
      now,
    )
  } catch (error) {
    // Lost a race against a concurrent request for the same identity — return the winner.
    if (input.provider !== 'guest' && subject) {
      const existing = findUserByIdentity(input.provider, subject)
      if (existing) return { user: existing, created: false }
    }
    throw error
  }

  return { user: findUserById(id)!, created: true }
}

export function touchLastSignIn(userId: string, when: string = new Date().toISOString()): void {
  getDb().prepare('UPDATE users SET last_sign_in_at = ? WHERE id = ?').run(when, userId)
}

export function refreshProviderEmail(userId: string, email: string, verified: boolean): void {
  getDb().prepare('UPDATE users SET email = ?, email_verified = ? WHERE id = ?').run(email, verified ? 1 : 0, userId)
}

export function setDisplayName(userId: string, displayName: string): UserRecord | null {
  const now = new Date().toISOString()
  getDb()
    .prepare('UPDATE users SET display_name = ?, display_name_set_at = ? WHERE id = ?')
    .run(displayName, now, userId)
  return findUserById(userId)
}

export type ConsentSource = 'display_name_step' | 'onboarding_preferences' | 'onboarding_skipped' | 'settings'

/**
 * Stores the optional email preferences for one account and writes an append-only consent log entry
 * for every category whose state changed. Only the row for `userId` is ever touched.
 */
export function saveEmailPreferences(
  userId: string,
  next: Partial<Record<keyof EmailPreferences, unknown>>,
  source: ConsentSource,
  markCompleted = true,
): UserRecord | null {
  return withTransaction(() => {
    const current = findUserById(userId)
    if (!current) return null
    const normalized = normalizePreferences(next)
    const changed = preferenceChanges(current.preferences, normalized)
    const now = new Date().toISOString()
    const db = getDb()

    db.prepare(
      `UPDATE users
          SET weekly_recap = ?, goal_reminders = ?, monthly_summary = ?, product_updates = ?,
              email_prefs_completed_at = CASE WHEN ? = 1 THEN COALESCE(email_prefs_completed_at, ?) ELSE email_prefs_completed_at END
        WHERE id = ?`,
    ).run(
      normalized.weeklyRecap ? 1 : 0,
      normalized.goalReminders ? 1 : 0,
      normalized.monthlySummary ? 1 : 0,
      normalized.productUpdates ? 1 : 0,
      markCompleted ? 1 : 0,
      now,
      userId,
    )

    const insertEvent = db.prepare(
      'INSERT INTO email_consent_events (user_id, category, granted, source, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    for (const key of changed) {
      const category = EMAIL_CATEGORIES.find((item) => item.preference === key)
      if (!category) continue
      insertEvent.run(userId, category.id, normalized[key] ? 1 : 0, source, now)
    }

    return findUserById(userId)
  })
}

export interface ConsentEvent {
  category: string
  granted: boolean
  source: string
  createdAt: string
}

export function listConsentEvents(userId: string, limit = 50): ConsentEvent[] {
  const rows = getDb()
    .prepare(
      'SELECT category, granted, source, created_at FROM email_consent_events WHERE user_id = ? ORDER BY id DESC LIMIT ?',
    )
    .all(userId, limit) as { category: string; granted: number; source: string; created_at: string }[]
  return rows.map((row) => ({ category: row.category, granted: row.granted === 1, source: row.source, createdAt: row.created_at }))
}

/* ------------------------------------------------------------------ */
/* Per-account app state (bucket list, quests, progress)               */
/* ------------------------------------------------------------------ */

export function getAppState(userId: string): { data: string; updatedAt: string } | null {
  const row = getDb().prepare('SELECT data, updated_at FROM app_states WHERE user_id = ?').get(userId) as
    | { data: string; updated_at: string }
    | undefined
  return row ? { data: row.data, updatedAt: row.updated_at } : null
}

export function saveAppState(userId: string, data: unknown): void {
  const now = new Date().toISOString()
  const json = JSON.stringify(data)
  if (typeof json !== 'string' || json.length > 512_000) throw new Error('state payload too large')
  getDb()
    .prepare(
      `INSERT INTO app_states (user_id, data, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    )
    .run(userId, json, now)
}

/* ------------------------------------------------------------------ */
/* Guest → account carry-over                                          */
/* ------------------------------------------------------------------ */

/**
 * When a guest decides to create an account, carry their explicitly chosen display name and their
 * saved progress over to the brand-new account. Returns the account id that now owns the data.
 */
export function adoptGuestData(guestUserId: string, targetUserId: string): void {
  if (guestUserId === targetUserId) return
  withTransaction(() => {
    const guest = findUserById(guestUserId)
    const target = findUserById(targetUserId)
    if (!guest || guest.provider !== 'guest' || !target || target.provider === 'guest') return

    if (!target.displayName && guest.displayName) {
      setDisplayName(target.id, guest.displayName)
    }
    const guestState = getAppState(guest.id)
    if (guestState && !getAppState(target.id)) {
      getDb().prepare('UPDATE app_states SET user_id = ? WHERE user_id = ?').run(target.id, guest.id)
    }
    // The guest row (and its sessions) is done — its data now belongs to the real account.
    getDb().prepare('DELETE FROM users WHERE id = ?').run(guest.id)
  })
}
