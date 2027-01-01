import { randomBytes } from 'node:crypto'

import { dbGet, dbQuery, dbRun } from '../auth/db.server'
import { sanitizeShareSnapshot, type ShareKind, type SharedSnapshot } from '../sidequest/share'

/** 12 URL-safe characters (72 bits): unguessable and encodes no account id. */
export const SHARE_CODE_PATTERN = /^[A-Za-z0-9_-]{8,32}$/
export const SHARE_LIMITS = {
  activePerUser: 60,
  payloadChars: 90_000,
  listSize: 40,
} as const

const ALLOWED_EXPIRY_DAYS = [7, 30, 0]

export class ShareValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ShareValidationError'
  }
}

export class ShareLimitError extends Error {
  constructor() {
    super('too many active links')
    this.name = 'ShareLimitError'
  }
}

export interface ShareRow {
  code: string
  kind: ShareKind
  title: string
  viewCount: number
  createdAt: string
  expiresAt: string | null
  lastViewedAt: string | null
}

export interface PublicShare {
  code: string
  createdAt: string
  expiresAt: string | null
  viewCount: number
  snapshot: SharedSnapshot
}

interface ShareDbRow {
  code: string
  kind: ShareKind
  title: string
  snapshot?: unknown
  view_count: number
  created_at: string
  expires_at: string | null
  last_viewed_at?: string | null
}

function toShareRow(row: ShareDbRow): ShareRow {
  return {
    code: row.code,
    kind: row.kind,
    title: row.title,
    viewCount: Number(row.view_count) || 0,
    createdAt: row.created_at,
    expiresAt: row.expires_at ?? null,
    lastViewedAt: row.last_viewed_at ?? null,
  }
}

function normalizeExpiryDays(value: unknown): number {
  const days = typeof value === 'number' ? value : Number(value)
  return ALLOWED_EXPIRY_DAYS.includes(days) ? days : 0
}

export async function createPlannerShare(input: {
  userId: string
  snapshot: unknown
  expiresInDays?: unknown
}): Promise<ShareRow> {
  const snapshot = sanitizeShareSnapshot(input.snapshot)
  if (!snapshot) throw new ShareValidationError('that plan could not be packaged for sharing')

  const payload = JSON.stringify(snapshot)
  if (payload.length > SHARE_LIMITS.payloadChars) throw new ShareValidationError('this plan is too large to share as-is')

  const active = await dbGet<{ count: string }>(
    `SELECT count(*)::text AS count FROM planner_shares
     WHERE user_id = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`,
    [input.userId],
  )
  if (Number(active?.count ?? 0) >= SHARE_LIMITS.activePerUser) throw new ShareLimitError()

  const days = normalizeExpiryDays(input.expiresInDays)
  const expiresAt = days === 0 ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomBytes(9).toString('base64url')
    try {
      const row = await dbGet<ShareDbRow>(
        `INSERT INTO planner_shares (code, user_id, kind, title, snapshot, expires_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)
         RETURNING code, kind, title, view_count, created_at, expires_at, last_viewed_at`,
        [code, input.userId, snapshot.kind, snapshot.title, payload, expiresAt],
      )
      if (row) return toShareRow(row)
    } catch (error) {
      // Unique collision on the generated code: pick another one.
      if ((error as { code?: string }).code !== '23505') throw error
    }
  }
  throw new ShareValidationError('could not allocate a link right now')
}

export async function listPlannerShares(userId: string, limit = SHARE_LIMITS.listSize): Promise<ShareRow[]> {
  const rows = await dbQuery<ShareDbRow>(
    `SELECT code, kind, title, view_count, created_at, expires_at, last_viewed_at
     FROM planner_shares
     WHERE user_id = $1 AND revoked_at IS NULL
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, Math.min(SHARE_LIMITS.listSize, Math.max(1, limit))],
  )
  return rows.map(toShareRow)
}

export async function revokePlannerShare(userId: string, code: string): Promise<boolean> {
  if (!SHARE_CODE_PATTERN.test(code)) return false
  const affected = await dbRun(
    'UPDATE planner_shares SET revoked_at = now() WHERE code = $1 AND user_id = $2 AND revoked_at IS NULL',
    [code, userId],
  )
  return affected > 0
}

/** Resolves an unlisted link. Revoked, expired, malformed and unknown codes all look the same. */
export async function getPublicShare(code: string): Promise<PublicShare | null> {
  if (typeof code !== 'string' || !SHARE_CODE_PATTERN.test(code)) return null
  const row = await dbGet<ShareDbRow>(
    `SELECT code, kind, title, snapshot, view_count, created_at, expires_at
     FROM planner_shares
     WHERE code = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`,
    [code],
  )
  if (!row) return null
  const snapshot = sanitizeShareSnapshot(row.snapshot)
  if (!snapshot) return null
  return {
    code: row.code,
    createdAt: row.created_at,
    expiresAt: row.expires_at ?? null,
    viewCount: Number(row.view_count) || 0,
    snapshot,
  }
}

export async function recordShareView(code: string): Promise<void> {
  if (!SHARE_CODE_PATTERN.test(code)) return
  await dbRun('UPDATE planner_shares SET view_count = view_count + 1, last_viewed_at = now() WHERE code = $1', [code])
}
