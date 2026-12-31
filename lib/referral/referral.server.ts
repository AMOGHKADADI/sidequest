import { randomBytes, randomUUID } from 'node:crypto'

import { dbGet, dbRun, withTransaction } from '../auth/db.server'

export const REFERRAL_COOKIE = 'sq_ref'
export const REFERRAL_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30
export const REFERRAL_REWARD_TYPE = 'invite_badge'

// 11 URL-safe characters from 64 bits of entropy: unguessable, and it encodes no account id.
const CODE_PATTERN = /^[A-Za-z0-9_-]{8,24}$/

export function isValidReferralCode(code: string | null | undefined): code is string {
  return typeof code === 'string' && CODE_PATTERN.test(code)
}

/** Cosmetic rewards stay off until the flag is explicitly enabled for an environment. */
export function rewardsEnabled(): boolean {
  return process.env.REFERRAL_REWARDS_ENABLED === 'true'
}

interface ReferrerRow {
  id: string
  email: string | null
  provider: string
}

export async function findReferrerByCode(code: string): Promise<ReferrerRow | null> {
  if (!isValidReferralCode(code)) return null
  return dbGet<ReferrerRow>(
    "SELECT id, email, provider FROM users WHERE referral_code = $1 AND provider <> 'guest'",
    [code],
  )
}

/** Every real account gets one stable invite code, generated on first request. */
export async function getOrCreateReferralCode(userId: string): Promise<string> {
  const existing = await dbGet<{ referral_code: string | null }>('SELECT referral_code FROM users WHERE id = $1', [userId])
  if (existing?.referral_code) return existing.referral_code

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = randomBytes(8).toString('base64url')
    try {
      const row = await dbGet<{ referral_code: string }>(
        'UPDATE users SET referral_code = $1 WHERE id = $2 AND referral_code IS NULL RETURNING referral_code',
        [code, userId],
      )
      if (row?.referral_code) return row.referral_code
      const raced = await dbGet<{ referral_code: string | null }>('SELECT referral_code FROM users WHERE id = $1', [userId])
      if (raced?.referral_code) return raced.referral_code
    } catch (error) {
      // Unique collision on the generated code: try another one.
      if ((error as { code?: string }).code !== '23505') throw error
    }
  }
  throw new Error('could not allocate a referral code')
}

export type AttachResult =
  | { attached: true; referralId: string }
  | { attached: false; reason: 'invalid_code' | 'self' | 'already_attributed' | 'same_identity' | 'existing_account' }

/** An invite only counts while the account it lands on is still brand new. */
const ATTRIBUTION_WINDOW_MS = 15 * 60 * 1000

/**
 * Binds an invite to a brand-new account. Called on the server right after account creation, so the
 * visitor can never choose the referrer id, the reward amount or whether it qualifies.
 */
export async function attachReferral(input: {
  code: string
  referredUserId: string
  referredEmail: string | null
}): Promise<AttachResult> {
  if (!isValidReferralCode(input.code)) return { attached: false, reason: 'invalid_code' }
  const referrer = await findReferrerByCode(input.code)
  if (!referrer) return { attached: false, reason: 'invalid_code' }
  if (referrer.id === input.referredUserId) return { attached: false, reason: 'self' }
  if (
    input.referredEmail &&
    referrer.email &&
    input.referredEmail.trim().toLowerCase() === referrer.email.trim().toLowerCase()
  ) {
    return { attached: false, reason: 'same_identity' }
  }

  // An account that already existed before this signup is never re-attributed to a new invite.
  const referred = await dbGet<{ created_at: string }>('SELECT created_at FROM users WHERE id = $1', [input.referredUserId])
  if (!referred) return { attached: false, reason: 'invalid_code' }
  if (Date.now() - Date.parse(referred.created_at) > ATTRIBUTION_WINDOW_MS) {
    return { attached: false, reason: 'existing_account' }
  }

  const existing = await dbGet<{ id: string }>('SELECT id FROM referrals WHERE referred_user_id = $1 AND status <> $2', [
    input.referredUserId,
    'rejected',
  ])
  if (existing) return { attached: false, reason: 'already_attributed' }

  const inserted = await dbGet<{ id: string }>(
    `INSERT INTO referrals (id, code, referrer_user_id, referred_user_id, status, joined_at, created_at)
     VALUES ($1, $2, $3, $4, 'joined', now(), now())
     ON CONFLICT (referred_user_id) WHERE referred_user_id IS NOT NULL AND status <> 'rejected' DO NOTHING
     RETURNING id`,
    [randomUUID(), input.code, referrer.id, input.referredUserId],
  )
  if (!inserted) return { attached: false, reason: 'already_attributed' }
  return { attached: true, referralId: inserted.id }
}

export interface QualificationResult {
  qualified: boolean
  rewarded: boolean
}

/**
 * Qualifies a joined referral once the referred account completes its profile and creates its
 * first 2027 goal. Idempotent: the status transition and the reward rows can only happen once.
 */
export async function qualifyReferralForUser(userId: string): Promise<QualificationResult> {
  return withTransaction(async (client) => {
    const qualified = await client.query<{ id: string; referrer_user_id: string }>(
      `UPDATE referrals SET status = 'qualified', qualified_at = now()
        WHERE referred_user_id = $1 AND status = 'joined'
        RETURNING id, referrer_user_id`,
      [userId],
    )
    const referral = qualified.rows[0]
    if (!referral) return { qualified: false, rewarded: false }

    if (!rewardsEnabled()) return { qualified: true, rewarded: false }

    // Both sides earn the same cosmetic badge; the unique index makes a retry a no-op.
    await client.query(
      `INSERT INTO reward_ledger (id, referral_id, user_id, reward_type)
       VALUES ($1, $2, $3, $4), ($5, $2, $6, $4)
       ON CONFLICT (referral_id, user_id, reward_type) DO NOTHING`,
      [randomUUID(), referral.id, referral.referrer_user_id, REFERRAL_REWARD_TYPE, randomUUID(), userId],
    )
    return { qualified: true, rewarded: true }
  })
}

export interface ReferralSummary {
  code: string | null
  /** Friends who opened your link and created an account. */
  joined: number
  /** Friends who finished their profile and added their first 2027 goal. */
  qualified: number
  rewardsEnabled: boolean
  rewardsEarned: number
}

export async function getReferralSummary(userId: string, options: { createCode?: boolean } = {}): Promise<ReferralSummary> {
  const code = options.createCode === false ? null : await getOrCreateReferralCode(userId)
  const counts = await dbGet<{ joined: number; qualified: number }>(
    `SELECT COUNT(*) FILTER (WHERE status = 'joined')::int AS joined,
            COUNT(*) FILTER (WHERE status = 'qualified')::int AS qualified
       FROM referrals
      WHERE referrer_user_id = $1`,
    [userId],
  )
  const rewards = await dbGet<{ earned: number }>(
    'SELECT COUNT(*)::int AS earned FROM reward_ledger WHERE user_id = $1',
    [userId],
  )
  return {
    code,
    joined: Number(counts?.joined ?? 0),
    qualified: Number(counts?.qualified ?? 0),
    rewardsEnabled: rewardsEnabled(),
    rewardsEarned: Number(rewards?.earned ?? 0),
  }
}

/** Used when an account is removed from the referral graph (e.g. deleted referrer). */
export async function releaseReferralForUser(userId: string): Promise<void> {
  await dbRun("UPDATE referrals SET status = 'rejected' WHERE referred_user_id = $1 AND status = 'joined'", [userId])
}
