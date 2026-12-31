import { dbGet, dbRun } from './db.server'

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
}

/**
 * Fixed-window counter backed by Postgres. Good enough to stop credential stuffing, sign-up floods
 * and guest-account farming from a single source without adding another service.
 */
export async function hitRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): Promise<RateLimitResult> {
  const windowStartCutoff = now - windowMs
  const row = await dbGet<{ count: number; window_start: string }>(
    `INSERT INTO rate_limits (key, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start <= $3 THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start <= $3 THEN $4 ELSE rate_limits.window_start END
     RETURNING count, window_start`,
    [key, now, windowStartCutoff, now],
  )

  if (!row) return { allowed: true, retryAfterSeconds: 0 }
  const count = Number(row.count)
  if (count <= limit) return { allowed: true, retryAfterSeconds: 0 }
  const retryAfterSeconds = Math.max(1, Math.ceil((Number(row.window_start) + windowMs - now) / 1000))
  return { allowed: false, retryAfterSeconds }
}

export async function clearRateLimit(key: string): Promise<void> {
  await dbRun('DELETE FROM rate_limits WHERE key = $1', [key])
}

export function clientKeyFromHeaders(headerStore: Headers): string {
  const forwarded = headerStore.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim()
  return headerStore.get('x-real-ip')?.trim() || 'unknown'
}
