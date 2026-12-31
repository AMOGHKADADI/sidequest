import { createHash, randomBytes } from 'node:crypto'
import { cache } from 'react'
import { cookies, headers } from 'next/headers'

import { getDb } from './db.server'
import { findUserById, type UserRecord } from './users.server'

export const SESSION_COOKIE = 'sq_session'
export const SESSION_TTL_DAYS = 60
export const GUEST_SESSION_TTL_DAYS = 30
const RENEW_WINDOW_MS = 15 * 24 * 60 * 60 * 1000

export type Viewer =
  | { status: 'active'; user: UserRecord; sessionId: string; renew: boolean }
  | { status: 'expired' }
  | { status: 'none' }

/** Only the SHA-256 of a session token is stored, so a leaked database row cannot be replayed. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

async function isSecureTransport(): Promise<boolean> {
  const proto = (await headers()).get('x-forwarded-proto')?.split(',')[0]?.trim()
  if (proto) return proto === 'https'
  return process.env.NODE_ENV === 'production'
}

/**
 * Secure, http-only session cookie. On HTTPS (including the embedded preview iframe) it is
 * SameSite=None; Secure so the session survives third-party framing; plain-http local dev falls
 * back to SameSite=Lax, which works without TLS.
 */
async function setSessionCookie(token: string, maxAgeSeconds: number): Promise<void> {
  const secure = await isSecureTransport()
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeSeconds,
  })
}

export async function createSession(
  userId: string,
  options: { ttlDays?: number; userAgent?: string | null } = {},
): Promise<void> {
  const ttlDays = options.ttlDays ?? SESSION_TTL_DAYS
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const createdAt = new Date(now).toISOString()
  const expiresAt = new Date(now + ttlDays * 24 * 60 * 60 * 1000).toISOString()

  getDb()
    .prepare(
      'INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(hashToken(token), userId, createdAt, expiresAt, createdAt, options.userAgent?.slice(0, 200) ?? null)

  await setSessionCookie(token, ttlDays * 24 * 60 * 60)
}

export const getViewer = cache(async (): Promise<Viewer> => {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return { status: 'none' }

  const db = getDb()
  const row = db.prepare('SELECT id, user_id, expires_at FROM sessions WHERE id = ?').get(hashToken(token)) as
    | { id: string; user_id: string; expires_at: string }
    | undefined
  if (!row) return { status: 'expired' }

  const expiresAt = Date.parse(row.expires_at)
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.id)
    return { status: 'expired' }
  }

  const user = findUserById(row.user_id)
  if (!user) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.id)
    return { status: 'expired' }
  }

  const now = Date.now()
  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(new Date(now).toISOString(), row.id)

  let renew = false
  if (expiresAt - now < RENEW_WINDOW_MS) {
    const nextExpiry = new Date(now + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
    db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').run(nextExpiry, row.id)
    renew = true
  }

  return { status: 'active', user, sessionId: row.id, renew }
})

/** Slides the browser cookie forward. Only call from a Route Handler or Server Action. */
export async function refreshSessionCookie(): Promise<void> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return
  await setSessionCookie(token, SESSION_TTL_DAYS * 24 * 60 * 60)
}

export async function destroySession(): Promise<void> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (token) getDb().prepare('DELETE FROM sessions WHERE id = ?').run(hashToken(token))
  const secure = await isSecureTransport()
  jar.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
    maxAge: 0,
  })
}
