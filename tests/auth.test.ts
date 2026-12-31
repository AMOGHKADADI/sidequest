import assert from 'node:assert/strict'
import { createHash, createSign, generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'

import { Client } from 'pg'

// Match Next.js local behaviour: load project env vars when they are not already exported.
if (!process.env.DATABASE_URL) {
  for (const file of ['.env.local', '.env.development.local']) {
    if (existsSync(file)) {
      process.loadEnvFile(file)
      if (process.env.DATABASE_URL) break
    }
  }
}

import { hashPassword, verifyPassword } from '../lib/auth/credentials.server'
import { closeDb, dbQuery, dbRun } from '../lib/auth/db.server'
import { verifyJwtWithJwks } from '../lib/auth/google.server'
import { runMigrations } from '../lib/auth/migrate.server'
import { resolveOnboardingStage, authErrorMessage } from '../lib/auth/onboarding'
import { hitRateLimit } from '../lib/auth/rate-limit.server'
import {
  adoptGuestData,
  createUser,
  findUserByIdentity,
  getAppState,
  listConsentEvents,
  saveAppState,
  saveEmailPreferences,
} from '../lib/auth/users.server'
import {
  DISPLAY_NAME_MAX,
  maskEmail,
  safeNextPath,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '../lib/auth/validation'
import {
  DEFAULT_EMAIL_PREFERENCES,
  canSendCategory,
  normalizePreferences,
  preferenceChanges,
} from '../lib/email/catalog'
import { deliverDueEmailJobs, enqueueEmail, getEmailProviderStatus, listEmailJobs, syncRecurringEmailSchedule } from '../lib/email/outbox.server'
import { validateSideQuestState } from '../lib/sidequest/state-validation.server'
import { ARCHETYPES, ARCHETYPE_TAXONOMY_VERSION, computeArchetype } from '../lib/sidequest/archetype'
import { EMPTY_ANSWERS } from '../lib/sidequest/plan'
import {
  attachReferral,
  getOrCreateReferralCode,
  getReferralSummary,
  isValidReferralCode,
  qualifyReferralForUser,
} from '../lib/referral/referral.server'

// Every DB test runs inside a throwaway schema on the real Neon database and is dropped afterwards,
// so the suite exercises real Postgres constraints without touching application data.
const testSchema = `sidequest_test_${randomBytes(4).toString('hex')}`
let admin: Client | null = null

before(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for the database tests')
  const raw = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  const url = new URL(raw)
  const sslMode = url.searchParams.get('sslmode')
  url.searchParams.delete('sslmode')
  admin = new Client({
    connectionString: url.toString(),
    ssl: sslMode === 'disable' ? undefined : { rejectUnauthorized: true },
  })
  await admin.connect()
  await admin.query(`CREATE SCHEMA ${testSchema}`)
  process.env.SIDEQUEST_DATABASE_SCHEMA = testSchema
  await runMigrations()
})

after(async () => {
  await closeDb()
  if (admin) {
    await admin.query(`DROP SCHEMA IF EXISTS ${testSchema} CASCADE`)
    await admin.end()
  }
})

describe('display name validation', () => {
  it('trims and collapses whitespace', () => {
    assert.deepEqual(validateDisplayName('  captain   chaos '), { ok: true, value: 'captain chaos' })
  })

  it('rejects empty and punctuation-only names', () => {
    assert.equal(validateDisplayName('   ').ok, false)
    assert.equal(validateDisplayName('').ok, false)
    assert.equal(validateDisplayName('---').ok, false)
  })

  it('enforces the 40 character limit by code point', () => {
    const max = 'a'.repeat(DISPLAY_NAME_MAX)
    assert.equal(validateDisplayName(max).ok, true)
    assert.equal(validateDisplayName('a'.repeat(DISPLAY_NAME_MAX + 1)).ok, false)
  })

  it('blocks markup, handles and control characters', () => {
    assert.equal(validateDisplayName('<script>alert(1)</script>').ok, false)
    assert.equal(validateDisplayName('@arjun').ok, false)
    assert.equal(validateDisplayName('arjun@example.com').ok, false)
    const withControl = validateDisplayName('ar\u0000jun')
    assert.equal(withControl.ok, true)
    assert.equal(withControl.ok && withControl.value, 'ar jun')
  })

  it('accepts non-Latin scripts and everyday punctuation', () => {
    assert.equal(validateDisplayName('आरव').ok, true)
    assert.equal(validateDisplayName("O'Brien").ok, true)
    assert.equal(validateDisplayName('mav_99!').ok, true)
  })
})

describe('email and password validation', () => {
  it('normalizes email casing and whitespace', () => {
    assert.deepEqual(validateEmail('  Arjun@Example.COM '), { ok: true, value: 'arjun@example.com' })
  })

  it('rejects malformed emails', () => {
    assert.equal(validateEmail('not-an-email').ok, false)
    assert.equal(validateEmail('a@b').ok, false)
    assert.equal(validateEmail('a b@c.com').ok, false)
  })

  it('requires at least 8 characters for passwords', () => {
    assert.equal(validatePassword('short').ok, false)
    assert.equal(validatePassword('longenough').ok, true)
  })

  it('blocks external redirect targets', () => {
    assert.equal(safeNextPath('//evil.example'), '/')
    assert.equal(safeNextPath('https://evil.example'), '/')
    assert.equal(safeNextPath('/\\evil'), '/')
    assert.equal(safeNextPath('/quests?tab=2'), '/quests?tab=2')
    assert.equal(safeNextPath(null), '/')
  })

  it('masks emails for display', () => {
    assert.equal(maskEmail('arjun@example.com'), 'a•••@example.com')
    assert.equal(maskEmail(null), '')
  })
})

describe('password hashing', () => {
  it('round-trips and uses a unique salt per hash', () => {
    const a = hashPassword('correct horse battery staple')
    const b = hashPassword('correct horse battery staple')
    assert.notEqual(a, b)
    assert.equal(verifyPassword('correct horse battery staple', a), true)
    assert.equal(verifyPassword('wrong password', a), false)
    assert.equal(verifyPassword('whatever', null), false)
    assert.match(a, /^scrypt\$/)
  })
})

describe('server onboarding state machine', () => {
  it('derives the stage from stored profile fields only', () => {
    assert.equal(resolveOnboardingStage(null), 'signin')
    assert.equal(resolveOnboardingStage({ displayName: null, emailPrefsCompletedAt: null }), 'display_name')
    assert.equal(resolveOnboardingStage({ displayName: '   ', emailPrefsCompletedAt: null }), 'display_name')
    assert.equal(resolveOnboardingStage({ displayName: 'Arjun', emailPrefsCompletedAt: null }), 'email_prefs')
    assert.equal(resolveOnboardingStage({ displayName: 'Arjun', emailPrefsCompletedAt: '2026-01-01T00:00:00.000Z' }), 'ready')
  })

  it('maps auth outcomes to friendly messages', () => {
    assert.match(authErrorMessage('google_cancelled') ?? '', /cancelled/i)
    assert.match(authErrorMessage('session_expired') ?? '', /timed out/i)
    assert.equal(authErrorMessage(null), null)
  })
})

describe('email consent catalog', () => {
  it('defaults every optional category to off', () => {
    assert.deepEqual(DEFAULT_EMAIL_PREFERENCES, {
      weeklyRecap: false,
      goalReminders: false,
      monthlySummary: false,
      productUpdates: false,
    })
  })

  it('never blocks transactional mail and always gates optional mail on consent', () => {
    assert.equal(canSendCategory('security', DEFAULT_EMAIL_PREFERENCES), true)
    assert.equal(canSendCategory('recovery', DEFAULT_EMAIL_PREFERENCES), true)
    assert.equal(canSendCategory('weekly_recap', DEFAULT_EMAIL_PREFERENCES), false)
    assert.equal(canSendCategory('product_updates', DEFAULT_EMAIL_PREFERENCES), false)
    const prefs = { ...DEFAULT_EMAIL_PREFERENCES, weeklyRecap: true }
    assert.equal(canSendCategory('weekly_recap', prefs), true)
    assert.equal(canSendCategory('monthly_summary', prefs), false)
  })

  it('only treats literal true as consent', () => {
    assert.deepEqual(normalizePreferences({ weeklyRecap: 'yes', productUpdates: 1 }), DEFAULT_EMAIL_PREFERENCES)
    assert.deepEqual(preferenceChanges(DEFAULT_EMAIL_PREFERENCES, { ...DEFAULT_EMAIL_PREFERENCES, monthlySummary: true }), [
      'monthlySummary',
    ])
  })
})

describe('account persistence and isolation', () => {
  it('creates Google accounts once per provider subject', async () => {
    const first = await createUser({ provider: 'google', providerSubject: 'google-sub-1', email: 'kid@example.com', emailVerified: true })
    const second = await createUser({ provider: 'google', providerSubject: 'google-sub-1', email: 'kid@example.com', emailVerified: true })
    assert.equal(first.created, true)
    assert.equal(second.created, false)
    assert.equal(second.user.id, first.user.id)
  })

  it('never merges a Google account into an email account that shares an address', async () => {
    const emailUser = await createUser({ provider: 'email', providerSubject: 'shared@example.com', email: 'shared@example.com', passwordHash: hashPassword('longenough1') })
    const googleUser = await createUser({ provider: 'google', providerSubject: 'google-sub-2', email: 'shared@example.com', emailVerified: true })
    assert.equal(googleUser.created, true)
    assert.notEqual(googleUser.user.id, emailUser.user.id)
    assert.equal((await findUserByIdentity('email', 'shared@example.com'))?.id, emailUser.user.id)
  })

  it('enforces database constraints for identity and display name', async () => {
    await assert.rejects(() =>
      dbQuery("INSERT INTO users (id, provider, email, created_at) VALUES ($1, 'guest', 'x@y.com', now())", [randomUUID()]),
    )
    await assert.rejects(() =>
      dbQuery("INSERT INTO users (id, provider, display_name, created_at) VALUES ($1, 'guest', $2, now())", [
        randomUUID(),
        'x'.repeat(DISPLAY_NAME_MAX + 1),
      ]),
    )
    await assert.rejects(() =>
      dbQuery(
        "INSERT INTO users (id, provider, provider_subject, email, password_hash, created_at) VALUES ($1, 'email', 'shared@example.com', 'shared@example.com', 'h', now())",
        [randomUUID()],
      ),
    )
  })

  it('saves email preferences with an append-only consent log', async () => {
    const { user } = await createUser({ provider: 'google', providerSubject: 'google-sub-3', email: 'log@example.com', emailVerified: true })
    assert.equal(user.emailPrefsCompletedAt, null)

    const saved = await saveEmailPreferences(user.id, { weeklyRecap: true, monthlySummary: true }, 'onboarding_preferences')
    assert.ok(saved?.emailPrefsCompletedAt)
    assert.equal(saved?.preferences.weeklyRecap, true)
    assert.equal(saved?.preferences.productUpdates, false)

    const events = await listConsentEvents(user.id)
    assert.equal(events.length, 2)
    assert.deepEqual(new Set(events.map((event) => event.category)), new Set(['weekly_recap', 'monthly_summary']))
    assert.ok(events.every((event) => event.granted && event.source === 'onboarding_preferences'))

    // Same choices again: no new consent events are written.
    await saveEmailPreferences(user.id, { weeklyRecap: true, monthlySummary: true }, 'settings')
    assert.equal((await listConsentEvents(user.id)).length, 2)

    await saveEmailPreferences(user.id, { weeklyRecap: false, monthlySummary: true }, 'settings')
    const latest = (await listConsentEvents(user.id))[0]
    assert.equal(latest.category, 'weekly_recap')
    assert.equal(latest.granted, false)
  })

  it('keeps preferences and app state separate per account', async () => {
    const a = (await createUser({ provider: 'google', providerSubject: 'google-sub-4', email: 'a@example.com', emailVerified: true })).user
    const b = (await createUser({ provider: 'google', providerSubject: 'google-sub-5', email: 'b@example.com', emailVerified: true })).user
    await saveEmailPreferences(a.id, { productUpdates: true }, 'settings')
    await saveAppState(a.id, { version: 3, notes: ['a'] })
    assert.equal((await getAppState(a.id))?.data.includes('a'), true)
    assert.equal(await getAppState(b.id), null)
    const freshB = await findUserByIdentity('google', 'google-sub-5')
    assert.equal(freshB?.preferences.productUpdates, false)
  })

  it('cascades session rows when an account is deleted', async () => {
    const { user } = await createUser({ provider: 'guest' })
    const token = 'session-token'
    await dbRun('INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at) VALUES ($1, $2, now(), now(), now())', [
      createHash('sha256').update(token).digest('hex'),
      user.id,
    ])
    await dbRun('DELETE FROM users WHERE id = $1', [user.id])
    const rows = await dbQuery('SELECT id FROM sessions WHERE user_id = $1', [user.id])
    assert.equal(rows.length, 0)
  })

  it('carries guest name and progress into a new account without touching other guests', async () => {
    const guest = (await createUser({ provider: 'guest' })).user
    const otherGuest = (await createUser({ provider: 'guest' })).user
    await saveEmailPreferences(guest.id, {}, 'onboarding_skipped')
    await dbRun('UPDATE users SET display_name = $1 WHERE id = $2', ['guest mav', guest.id])
    await saveAppState(guest.id, { version: 3, onboarded: true })
    await saveAppState(otherGuest.id, { version: 3, onboarded: false })

    const account = (await createUser({ provider: 'google', providerSubject: 'google-sub-6', email: 'carry@example.com', emailVerified: true })).user
    await adoptGuestData(guest.id, account.id)

    assert.equal((await findUserByIdentity('google', 'google-sub-6'))?.displayName, 'guest mav')
    assert.equal((await getAppState(account.id))?.data.includes('true'), true)
    // Guest row is gone; the other guest's data is untouched.
    assert.equal((await dbQuery('SELECT id FROM users WHERE id = $1', [guest.id])).length, 0)
    assert.equal((await getAppState(otherGuest.id))?.data.includes('false'), true)
  })
})

describe('rate limiting', () => {
  it('allows up to the limit, then blocks until the window resets', async () => {
    const start = 1_000_000
    assert.equal((await hitRateLimit('test-key', 3, 1000, start)).allowed, true)
    assert.equal((await hitRateLimit('test-key', 3, 1000, start + 100)).allowed, true)
    assert.equal((await hitRateLimit('test-key', 3, 1000, start + 200)).allowed, true)
    const blocked = await hitRateLimit('test-key', 3, 1000, start + 300)
    assert.equal(blocked.allowed, false)
    assert.ok(blocked.retryAfterSeconds > 0)
    assert.equal((await hitRateLimit('test-key', 3, 1000, start + 1200)).allowed, true)
  })
})

describe('email outbox respects consent and configuration', () => {
  it('reports email delivery as unconfigured without provider credentials', () => {
    const status = getEmailProviderStatus()
    assert.equal(status.configured, false)
    assert.deepEqual(status.missing.sort(), ['EMAIL_FROM', 'RESEND_API_KEY'])
  })

  it('refuses to queue optional mail without consent, and queues it once opted in', async () => {
    const { user } = await createUser({ provider: 'google', providerSubject: 'google-sub-7', email: 'outbox@example.com', emailVerified: true })
    assert.deepEqual(await enqueueEmail({ userId: user.id, category: 'weekly_recap', template: 'weekly_recap' }), {
      queued: false,
      reason: 'no_consent',
    })
    await saveEmailPreferences(user.id, { weeklyRecap: true }, 'settings')
    const queued = await enqueueEmail({ userId: user.id, category: 'weekly_recap', template: 'weekly_recap' })
    assert.equal(queued.queued, true)
  })

  it('never queues mail for guests without an email address', async () => {
    const { user } = await createUser({ provider: 'guest' })
    assert.deepEqual(await enqueueEmail({ userId: user.id, category: 'security', template: 'security' }), {
      queued: false,
      reason: 'no_email',
    })
  })

  it('schedules recurring jobs on opt-in and cancels them on opt-out', async () => {
    const { user } = await createUser({ provider: 'google', providerSubject: 'google-sub-8', email: 'schedule@example.com', emailVerified: true })
    await saveEmailPreferences(user.id, { weeklyRecap: true, monthlySummary: true }, 'settings')
    await syncRecurringEmailSchedule(user.id)
    const pending = (await listEmailJobs(user.id)).filter((job) => job.status === 'pending')
    assert.deepEqual(new Set(pending.map((job) => job.category)), new Set(['weekly_recap', 'monthly_summary']))

    // A second sync does not duplicate pending jobs.
    await syncRecurringEmailSchedule(user.id)
    assert.equal((await listEmailJobs(user.id)).filter((job) => job.status === 'pending').length, 2)

    await saveEmailPreferences(user.id, { weeklyRecap: false, monthlySummary: true }, 'settings')
    await syncRecurringEmailSchedule(user.id)
    const afterOptOut = await listEmailJobs(user.id)
    assert.equal(afterOptOut.some((job) => job.category === 'weekly_recap' && job.status === 'pending'), false)
    assert.equal(afterOptOut.some((job) => job.category === 'monthly_summary' && job.status === 'pending'), true)
  })

  it('delivers nothing while no provider is configured', async () => {
    const summary = await deliverDueEmailJobs()
    assert.equal(summary.configured, false)
    assert.equal(summary.delivered, 0)
    assert.ok(summary.pending > 0)
  })
})

describe('referral attribution and reward integrity', () => {
  it('attaches an invite to a brand-new account once and blocks self or duplicate attribution', async () => {
    const referrer = (await createUser({ provider: 'email', providerSubject: 'ref-owner@example.com', email: 'ref-owner@example.com', passwordHash: hashPassword('longenough1') })).user
    const code = await getOrCreateReferralCode(referrer.id)
    assert.ok(isValidReferralCode(code))
    assert.equal(await getOrCreateReferralCode(referrer.id), code)

    // Self-referral via the same account id is refused.
    assert.deepEqual(await attachReferral({ code, referredUserId: referrer.id, referredEmail: referrer.email }), {
      attached: false,
      reason: 'self',
    })

    // Same verified email opening a second provider account is not a new person.
    const sameEmail = (await createUser({ provider: 'google', providerSubject: 'google-ref-dup', email: 'ref-owner@example.com', emailVerified: true })).user
    assert.deepEqual(await attachReferral({ code, referredUserId: sameEmail.id, referredEmail: 'ref-owner@example.com' }), {
      attached: false,
      reason: 'same_identity',
    })

    const friend = (await createUser({ provider: 'google', providerSubject: 'google-ref-friend', email: 'friend@example.com', emailVerified: true })).user
    const attached = await attachReferral({ code, referredUserId: friend.id, referredEmail: 'friend@example.com' })
    assert.equal(attached.attached, true)
    // A second invite link clicked by the same account never re-attributes.
    const again = await attachReferral({ code, referredUserId: friend.id, referredEmail: 'friend@example.com' })
    assert.equal(again.attached, false)

    // Existing accounts are not re-attributed through another invite link either.
    const otherReferrer = (await createUser({ provider: 'email', providerSubject: 'other@example.com', email: 'other@example.com', passwordHash: hashPassword('longenough1') })).user
    const otherCode = await getOrCreateReferralCode(otherReferrer.id)
    const existing = (await createUser({ provider: 'email', providerSubject: 'existing@example.com', email: 'existing@example.com', passwordHash: hashPassword('longenough1') })).user
    // An account that already existed (older than the attribution window) is never attached.
    await dbRun("UPDATE users SET created_at = now() - interval '2 days' WHERE id = $1", [existing.id])
    assert.deepEqual(await attachReferral({ code: otherCode, referredUserId: existing.id, referredEmail: existing.email }), {
      attached: false,
      reason: 'existing_account',
    })

    // Unknown codes are ignored.
    assert.deepEqual(await attachReferral({ code: 'definitely-not-a-code', referredUserId: existing.id, referredEmail: existing.email }), {
      attached: false,
      reason: 'invalid_code',
    })
  })

  it('qualifies once, grants each reward once, and reports real counts', async () => {
    const previous = process.env.REFERRAL_REWARDS_ENABLED
    process.env.REFERRAL_REWARDS_ENABLED = 'true'
    try {
      const referrer = (await createUser({ provider: 'email', providerSubject: 'qual-owner@example.com', email: 'qual-owner@example.com', passwordHash: hashPassword('longenough1') })).user
      const code = await getOrCreateReferralCode(referrer.id)
      const friend = (await createUser({ provider: 'google', providerSubject: 'google-qual-friend', email: 'qual-friend@example.com', emailVerified: true })).user
      const attached = await attachReferral({ code, referredUserId: friend.id, referredEmail: 'qual-friend@example.com' })
      assert.equal(attached.attached, true)

      const before = await getReferralSummary(referrer.id)
      assert.equal(before.joined, 1)
      assert.equal(before.qualified, 0)

      const first = await qualifyReferralForUser(friend.id)
      assert.deepEqual(first, { qualified: true, rewarded: true })
      // Rapid retries and concurrent-style repeats cannot qualify or reward twice.
      const results = await Promise.all([qualifyReferralForUser(friend.id), qualifyReferralForUser(friend.id)])
      assert.ok(results.every((result) => result.qualified === false))
      await qualifyReferralForUser(friend.id)

      const ledger = await dbQuery<{ user_id: string; reward_type: string }>(
        'SELECT user_id, reward_type FROM reward_ledger WHERE referral_id = $1',
        [attached.attached ? attached.referralId : ''],
      )
      assert.equal(ledger.length, 2)
      assert.deepEqual(new Set(ledger.map((row) => row.user_id)), new Set([referrer.id, friend.id]))

      const after = await getReferralSummary(referrer.id)
      assert.equal(after.joined, 0)
      assert.equal(after.qualified, 1)
      assert.equal(after.rewardsEarned, 1)
    } finally {
      if (previous === undefined) delete process.env.REFERRAL_REWARDS_ENABLED
      else process.env.REFERRAL_REWARDS_ENABLED = previous
    }
  })

  it('records qualification without minting rewards while the reward flag is off', async () => {
    const previous = process.env.REFERRAL_REWARDS_ENABLED
    delete process.env.REFERRAL_REWARDS_ENABLED
    try {
      const referrer = (await createUser({ provider: 'email', providerSubject: 'noflag-owner@example.com', email: 'noflag-owner@example.com', passwordHash: hashPassword('longenough1') })).user
      const code = await getOrCreateReferralCode(referrer.id)
      const friend = (await createUser({ provider: 'google', providerSubject: 'google-noflag-friend', email: 'noflag-friend@example.com', emailVerified: true })).user
      await attachReferral({ code, referredUserId: friend.id, referredEmail: 'noflag-friend@example.com' })
      const result = await qualifyReferralForUser(friend.id)
      assert.deepEqual(result, { qualified: true, rewarded: false })
      const ledger = await dbQuery('SELECT 1 FROM reward_ledger WHERE user_id = $1 OR user_id = $2', [referrer.id, friend.id])
      assert.equal(ledger.length, 0)
      const summary = await getReferralSummary(referrer.id)
      assert.equal(summary.rewardsEnabled, false)
      assert.equal(summary.qualified, 1)
    } finally {
      if (previous !== undefined) process.env.REFERRAL_REWARDS_ENABLED = previous
    }
  })
})

describe('explainable 2027 archetypes', () => {
  it('derives a deterministic archetype from explicit onboarding answers only', () => {
    const answers = {
      ...EMPTY_ANSWERS,
      domains: ['study', 'creative'] as ('study' | 'creative')[],
      win: 'finish my portfolio and learn to draw again',
      timeBudget: '30' as const,
      status: 'trying',
    }
    const first = computeArchetype(answers)
    const second = computeArchetype(answers)
    assert.deepEqual(first, second)
    assert.equal(first.key, 'skill_collector')
    assert.equal(first.taxonomyVersion, ARCHETYPE_TAXONOMY_VERSION)
    assert.match(first.explanation, /study and creative/i)
    assert.ok(ARCHETYPES.some((item) => item.key === first.key))
  })

  it('always returns a defined archetype for an empty answer set', () => {
    const result = computeArchetype({ ...EMPTY_ANSWERS, domains: [] })
    assert.ok(ARCHETYPES.some((item) => item.key === result.key))
    assert.equal(result.taxonomyVersion, ARCHETYPE_TAXONOMY_VERSION)
    assert.ok(result.explanation.length > 0)
    assert.deepEqual(result, computeArchetype({ ...EMPTY_ANSWERS, domains: [] }))
  })
})

describe('2027 state validation', () => {
  const emptyState = {
    version: 3,
    onboarded: true,
    answers: { name: 'mav' },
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

  it('accepts a well-formed v3 state', () => {
    const result = validateSideQuestState(emptyState)
    assert.equal(result.ok, true)
  })

  it('rejects wrong versions, wrong types and oversized collections', () => {
    assert.equal(validateSideQuestState({ version: 2 }).ok, false)
    assert.equal(validateSideQuestState(null).ok, false)
    assert.equal(validateSideQuestState({ version: 3, goals: 'nope', answers: {} }).ok, false)
    assert.equal(validateSideQuestState({ version: 3, goals: [], answers: {}, completions: { a: 123 } }).ok, false)
    assert.equal(
      validateSideQuestState({ version: 3, goals: Array.from({ length: 151 }, () => ({})), answers: {} }).ok,
      false,
    )
  })
})

describe('Google ID token verification', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const exported = publicKey.export({ format: 'jwk' }) as Record<string, unknown>
  const keys = [{ ...exported, kid: 'test-key-1', alg: 'RS256', use: 'sig' }]

  function signJwt(claims: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', kid: 'test-key-1', typ: 'JWT' }): string {
    const headerSegment = Buffer.from(JSON.stringify(header)).toString('base64url')
    const payloadSegment = Buffer.from(JSON.stringify(claims)).toString('base64url')
    const signer = createSign('RSA-SHA256')
    signer.update(`${headerSegment}.${payloadSegment}`)
    const signature = signer.sign(privateKey).toString('base64url')
    return `${headerSegment}.${payloadSegment}.${signature}`
  }

  const nowSeconds = Math.floor(Date.now() / 1000)
  const baseClaims = {
    iss: 'https://accounts.google.com',
    aud: 'client-id-123',
    sub: 'google-subject-xyz',
    email: 'Kid@Example.com',
    email_verified: true,
    nonce: 'nonce-abc',
    iat: nowSeconds - 10,
    exp: nowSeconds + 3600,
  }

  it('accepts a correctly signed token and returns the identity', async () => {
    const identity = await verifyJwtWithJwks({
      idToken: signJwt(baseClaims),
      keys,
      clientId: 'client-id-123',
      nonce: 'nonce-abc',
    })
    assert.equal(identity.subject, 'google-subject-xyz')
    assert.equal(identity.email, 'kid@example.com')
    assert.equal(identity.emailVerified, true)
  })

  it('rejects a token with the wrong nonce, audience, issuer, or expiry', async () => {
    for (const claims of [
      { ...baseClaims, nonce: 'other-nonce' },
      { ...baseClaims, aud: 'someone-elses-client' },
      { ...baseClaims, iss: 'https://evil.example' },
      { ...baseClaims, exp: nowSeconds - 3600 },
    ]) {
      await assert.rejects(
        verifyJwtWithJwks({ idToken: signJwt(claims), keys, clientId: 'client-id-123', nonce: 'nonce-abc' }),
      )
    }
  })

  it('rejects a tampered payload and an unsigned token', async () => {
    const [header, , signature] = signJwt(baseClaims).split('.')
    const forgedPayload = Buffer.from(JSON.stringify({ ...baseClaims, sub: 'attacker' })).toString('base64url')
    await assert.rejects(
      verifyJwtWithJwks({ idToken: `${header}.${forgedPayload}.${signature}`, keys, clientId: 'client-id-123', nonce: 'nonce-abc' }),
    )

    const unsignedHeader = Buffer.from(JSON.stringify({ alg: 'none', kid: 'test-key-1' })).toString('base64url')
    const unsignedPayload = Buffer.from(JSON.stringify(baseClaims)).toString('base64url')
    await assert.rejects(
      verifyJwtWithJwks({ idToken: `${unsignedHeader}.${unsignedPayload}.`, keys, clientId: 'client-id-123', nonce: 'nonce-abc' }),
    )
  })

  it('refuses an unverified Google email address', async () => {
    const token = signJwt({ ...baseClaims, email_verified: false })
    await assert.rejects(
      verifyJwtWithJwks({ idToken: token, keys, clientId: 'client-id-123', nonce: 'nonce-abc' }),
      /not verified|verified/i,
    )
  })

  it('rejects a token signed by a different key', async () => {
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const headerSegment = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key-1' })).toString('base64url')
    const payloadSegment = Buffer.from(JSON.stringify(baseClaims)).toString('base64url')
    const signer = createSign('RSA-SHA256')
    signer.update(`${headerSegment}.${payloadSegment}`)
    const forged = `${headerSegment}.${payloadSegment}.${signer.sign(other.privateKey).toString('base64url')}`
    await assert.rejects(verifyJwtWithJwks({ idToken: forged, keys, clientId: 'client-id-123', nonce: 'nonce-abc' }))
  })
})
