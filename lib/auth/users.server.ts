import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'

import type { EmailPreferences } from '../email/catalog'
import { EMAIL_CATEGORIES, normalizePreferences, preferenceChanges } from '../email/catalog'

import { dbGet, dbQuery, withTransaction, type Queryable } from './db.server'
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
  email_verified: boolean
  password_hash: string | null
  display_name: string | null
  display_name_set_at: string | null
  email_prefs_completed_at: string | null
  weekly_recap: boolean
  goal_reminders: boolean
  monthly_summary: boolean
  product_updates: boolean
  created_at: string
  last_sign_in_at: string | null
}

const USER_COLUMNS =
  'id, provider, provider_subject, email, email_verified, password_hash, display_name, display_name_set_at, email_prefs_completed_at, weekly_recap, goal_reminders, monthly_summary, product_updates, created_at, last_sign_in_at'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    provider: row.provider,
    providerSubject: row.provider_subject,
    email: row.email,
    emailVerified: row.email_verified === true,
    passwordHash: row.password_hash,
    displayName: row.display_name,
    displayNameSetAt: row.display_name_set_at,
    emailPrefsCompletedAt: row.email_prefs_completed_at,
    preferences: {
      weeklyRecap: row.weekly_recap === true,
      goalReminders: row.goal_reminders === true,
      monthlySummary: row.monthly_summary === true,
      productUpdates: row.product_updates === true,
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

async function findUserByIdWith(db: Queryable, id: string): Promise<UserRecord | null> {
  if (!UUID_PATTERN.test(id)) return null
  const row = await db.query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id])
  return row.rows[0] ? toRecord(row.rows[0]) : null
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  if (!UUID_PATTERN.test(id)) return null
  const row = await dbGet<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id])
  return row ? toRecord(row) : null
}

export async function findUserByIdentity(provider: AuthProvider, subject: string): Promise<UserRecord | null> {
  const row = await dbGet<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE provider = $1 AND provider_subject = $2`, [
    provider,
    subject,
  ])
  return row ? toRecord(row) : null
}

export async function findEmailUser(email: string): Promise<UserRecord | null> {
  const row = await dbGet<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE provider = 'email' AND email = $1`, [email])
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
export async function createUser(input: CreateUserInput): Promise<{ user: UserRecord; created: boolean }> {
  const now = new Date().toISOString()
  const id = randomUUID()
  const subject = input.provider === 'guest' ? null : (input.providerSubject ?? null)
  const email = input.provider === 'email' || input.provider === 'google' ? (input.email ?? null) : null

  if (input.provider !== 'guest' && subject) {
    const existing = await findUserByIdentity(input.provider, subject)
    if (existing) return { user: existing, created: false }
  }

  try {
    await dbQuery(
      `INSERT INTO users (id, provider, provider_subject, email, email_verified, password_hash, display_name, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, input.provider, subject, email, input.emailVerified === true, input.passwordHash ?? null, input.displayName ?? null, now],
    )
  } catch (error) {
    // Lost a race against a concurrent request for the same identity — return the winner.
    const code = (error as { code?: string }).code
    if (code === '23505' && input.provider !== 'guest' && subject) {
      const existing = await findUserByIdentity(input.provider, subject)
      if (existing) return { user: existing, created: false }
    }
    throw error
  }

  const created = await findUserById(id)
  if (!created) throw new Error('user insert did not persist')
  return { user: created, created: true }
}

export async function touchLastSignIn(userId: string, when: string = new Date().toISOString()): Promise<void> {
  await dbQuery('UPDATE users SET last_sign_in_at = $1 WHERE id = $2', [when, userId])
}

export async function refreshProviderEmail(userId: string, email: string, verified: boolean): Promise<void> {
  await dbQuery('UPDATE users SET email = $1, email_verified = $2 WHERE id = $3', [email, verified === true, userId])
}

export async function setDisplayName(userId: string, displayName: string): Promise<UserRecord | null> {
  await dbQuery('UPDATE users SET display_name = $1, display_name_set_at = $2 WHERE id = $3', [
    displayName,
    new Date().toISOString(),
    userId,
  ])
  return findUserById(userId)
}

export type ConsentSource = 'display_name_step' | 'onboarding_preferences' | 'onboarding_skipped' | 'settings'

/**
 * Stores the optional email preferences for one account and writes an append-only consent log entry
 * for every category whose state changed. Only the row for `userId` is ever touched.
 */
export async function saveEmailPreferences(
  userId: string,
  next: Partial<Record<keyof EmailPreferences, unknown>>,
  source: ConsentSource,
  markCompleted = true,
): Promise<UserRecord | null> {
  return withTransaction(async (client) => {
    const current = await findUserByIdWith(client, userId)
    if (!current) return null
    const normalized = normalizePreferences(next)
    const changed = preferenceChanges(current.preferences, normalized)
    const now = new Date().toISOString()

    await client.query(
      `UPDATE users
          SET weekly_recap = $1, goal_reminders = $2, monthly_summary = $3, product_updates = $4,
              email_prefs_completed_at = CASE WHEN $5 THEN COALESCE(email_prefs_completed_at, $6) ELSE email_prefs_completed_at END
        WHERE id = $7`,
      [
        normalized.weeklyRecap,
        normalized.goalReminders,
        normalized.monthlySummary,
        normalized.productUpdates,
        markCompleted,
        now,
        userId,
      ],
    )

    for (const key of changed) {
      const category = EMAIL_CATEGORIES.find((item) => item.preference === key)
      if (!category) continue
      await client.query(
        'INSERT INTO email_consent_events (user_id, category, granted, source, created_at) VALUES ($1, $2, $3, $4, $5)',
        [userId, category.id, normalized[key] === true, source, now],
      )
    }

    return findUserByIdWith(client, userId)
  })
}

export interface ConsentEvent {
  category: string
  granted: boolean
  source: string
  createdAt: string
}

export async function listConsentEvents(userId: string, limit = 50): Promise<ConsentEvent[]> {
  const rows = await dbQuery<{ category: string; granted: boolean; source: string; created_at: string }>(
    'SELECT category, granted, source, created_at FROM email_consent_events WHERE user_id = $1 ORDER BY id DESC LIMIT $2',
    [userId, limit],
  )
  return rows.map((row) => ({ category: row.category, granted: row.granted === true, source: row.source, createdAt: row.created_at }))
}

/* ------------------------------------------------------------------ */
/* Per-account app state (bucket list, quests, progress)               */
/* ------------------------------------------------------------------ */

export const MAX_STATE_BYTES = 512_000

export async function getAppState(userId: string): Promise<{ data: string; updatedAt: string } | null> {
  const row = await dbGet<{ data: unknown; updated_at: string }>(
    'SELECT data, updated_at FROM app_states WHERE user_id = $1',
    [userId],
  )
  if (!row) return null
  return { data: JSON.stringify(row.data), updatedAt: row.updated_at }
}

export async function saveAppState(userId: string, data: unknown): Promise<{ updatedAt: string; revision: number }> {
  const json = JSON.stringify(data)
  if (typeof json !== 'string' || Buffer.byteLength(json, 'utf8') > MAX_STATE_BYTES) throw new Error('state payload too large')
  const row = await dbGet<{ updated_at: string; revision: string }>(
    `INSERT INTO app_states (user_id, data, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, revision = app_states.revision + 1
     RETURNING updated_at, revision`,
    [userId, json],
  )
  if (!row) throw new Error('state write did not persist')
  return { updatedAt: row.updated_at, revision: Number(row.revision) }
}

/* ------------------------------------------------------------------ */
/* Guest → account carry-over                                          */
/* ------------------------------------------------------------------ */

/**
 * When a guest decides to create an account, carry their explicitly chosen display name and their
 * saved progress over to the brand-new account. Returns nothing; all steps share one transaction.
 */
export async function adoptGuestData(guestUserId: string, targetUserId: string): Promise<void> {
  if (guestUserId === targetUserId) return
  await withTransaction(async (client: PoolClient) => {
    const guest = await findUserByIdWith(client, guestUserId)
    const target = await findUserByIdWith(client, targetUserId)
    if (!guest || guest.provider !== 'guest' || !target || target.provider === 'guest') return

    if (!target.displayName && guest.displayName) {
      await client.query('UPDATE users SET display_name = $1, display_name_set_at = $2 WHERE id = $3', [
        guest.displayName,
        new Date().toISOString(),
        target.id,
      ])
    }
    // Only an empty target hands over to the guest copy, so existing account progress is never replaced.
    await client.query(
      `UPDATE app_states SET user_id = $1
        WHERE user_id = $2 AND NOT EXISTS (SELECT 1 FROM app_states WHERE user_id = $1)`,
      [target.id, guest.id],
    )
    // The guest row (and its sessions) is done — its data now belongs to the real account.
    await client.query('DELETE FROM users WHERE id = $1', [guest.id])
  })
}

/** Permanently removes an account and everything that hangs off it (sessions, state, outbox). */
export async function deleteAccount(userId: string): Promise<void> {
  await dbQuery('DELETE FROM users WHERE id = $1', [userId])
}
