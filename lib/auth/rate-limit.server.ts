import { getDb } from './db.server'

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
}

/**
 * Fixed-window counter backed by SQLite. Good enough to stop credential stuffing, sign-up floods
 * and guest-account farming from a single source without adding another service.
 */
export function hitRateLimit(key: string, limit: number, windowMs: number, now: number = Date.now()): RateLimitResult {
  const db = getDb()
  const windowStartCutoff = now - windowMs
  const row = db
    .prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN rate_limits.window_start <= ? THEN 1 ELSE rate_limits.count + 1 END,
         window_start = CASE WHEN rate_limits.window_start <= ? THEN ? ELSE rate_limits.window_start END
       RETURNING count, window_start`,
    )
    .get(key, now, windowStartCutoff, windowStartCutoff, now) as { count: number; window_start: number }

  if (row.count <= limit) return { allowed: true, retryAfterSeconds: 0 }
  const retryAfterSeconds = Math.max(1, Math.ceil((row.window_start + windowMs - now) / 1000))
  return { allowed: false, retryAfterSeconds }
}

export function clearRateLimit(key: string): void {
  getDb().prepare('DELETE FROM rate_limits WHERE key = ?').run(key)
}

export function clientKeyFromHeaders(headerStore: Headers): string {
  const forwarded = headerStore.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim()
  return headerStore.get('x-real-ip')?.trim() || 'unknown'
}
