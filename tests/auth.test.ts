import assert from 'node:assert/strict'
import { createHash, createSign, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'

const dataDir = mkdtempSync(path.join(tmpdir(), 'sidequest-auth-test-'))
process.env.SIDEQUEST_DATA_DIR = dataDir

import { hashPassword, verifyPassword } from '../lib/auth/credentials.server'
import { closeDb, getDb } from '../lib/auth/db.server'
import { verifyJwtWithJwks } from '../lib/auth/google.server'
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

after(() => {
  closeDb()
  rmSync(dataDir, { recursive: true, force: true })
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
  it('creates Google accounts once per provider subject', () => {
    const first = createUser({ provider: 'google', providerSubject: 'google-sub-1', email: 'kid@example.com', emailVerified: true })
    const second = createUser({ provider: 'google', providerSubject: 'google-sub-1', email: 'kid@example.com', emailVerified: true })
    assert.equal(first.created, true)
    assert.equal(second.created, false)
    assert.equal(second.user.id, first.user.id)
  })

  it('never merges a Google account into an email account that shares an address', () => {
    const emailUser = createUser({ provider: 'email', providerSubject: 'shared@example.com', email: 'shared@example.com', passwordHash: hashPassword('longenough1') })
    const googleUser = createUser({ provider: 'google', providerSubject: 'google-sub-2', email: 'shared@example.com', emailVerified: true })
    assert.equal(googleUser.created, true)
    assert.notEqual(googleUser.user.id, emailUser.user.id)
    assert.equal(findUserByIdentity('email', 'shared@example.com')?.id, emailUser.user.id)
  })

  it('enforces database constraints for identity and display name', () => {
    const db = getDb()
    assert.throws(() =>
      db.prepare("INSERT INTO users (id, provider, email, created_at) VALUES ('bad-guest', 'guest', 'x@y.com', '2026-01-01')").run(),
    )
    assert.throws(() =>
      db
        .prepare("INSERT INTO users (id, provider, display_name, created_at) VALUES ('long-name', 'guest', ?, '2026-01-01')")
        .run('x'.repeat(DISPLAY_NAME_MAX + 1)),
    )
    assert.throws(() =>
      db
        .prepare("INSERT INTO users (id, provider, provider_subject, email, password_hash, created_at) VALUES ('dup-email', 'email', 'shared@example.com', 'shared@example.com', 'h', '2026-01-01')")
        .run(),
    )
  })

  it('saves email preferences with an append-only consent log', () => {
    const { user } = createUser({ provider: 'google', providerSubject: 'google-sub-3', email: 'log@example.com', emailVerified: true })
    assert.equal(user.emailPrefsCompletedAt, null)

    const saved = saveEmailPreferences(user.id, { weeklyRecap: true, monthlySummary: true }, 'onboarding_preferences')
    assert.ok(saved?.emailPrefsCompletedAt)
    assert.equal(saved?.preferences.weeklyRecap, true)
    assert.equal(saved?.preferences.productUpdates, false)

    const events = listConsentEvents(user.id)
    assert.equal(events.length, 2)
    assert.deepEqual(new Set(events.map((event) => event.category)), new Set(['weekly_recap', 'monthly_summary']))
    assert.ok(events.every((event) => event.granted && event.source === 'onboarding_preferences'))

    // Same choices again: no new consent events are written.
    saveEmailPreferences(user.id, { weeklyRecap: true, monthlySummary: true }, 'settings')
    assert.equal(listConsentEvents(user.id).length, 2)

    saveEmailPreferences(user.id, { weeklyRecap: false, monthlySummary: true }, 'settings')
    const latest = listConsentEvents(user.id)[0]
    assert.equal(latest.category, 'weekly_recap')
    assert.equal(latest.granted, false)
  })

  it('keeps preferences and app state separate per account', () => {
    const a = createUser({ provider: 'google', providerSubject: 'google-sub-4', email: 'a@example.com', emailVerified: true }).user
    const b = createUser({ provider: 'google', providerSubject: 'google-sub-5', email: 'b@example.com', emailVerified: true }).user
    saveEmailPreferences(a.id, { productUpdates: true }, 'settings')
    saveAppState(a.id, { version: 3, notes: ['a'] })
    assert.equal(getAppState(a.id)?.data.includes('a'), true)
    assert.equal(getAppState(b.id), null)
    const freshB = findUserByIdentity('google', 'google-sub-5')
    assert.equal(freshB?.preferences.productUpdates, false)
  })

  it('cascades session rows when an account is deleted', () => {
    const db = getDb()
    const { user } = createUser({ provider: 'guest' })
    const token = 'session-token'
    db.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)').run(
      createHash('sha256').update(token).digest('hex'),
      user.id,
      '2026-01-01',
      '2026-02-01',
      '2026-01-01',
    )
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id)
    const row = db.prepare('SELECT id FROM sessions WHERE user_id = ?').get(user.id)
    assert.equal(row, undefined)
  })

  it('carries guest name and progress into a new account without touching other guests', () => {
    const guest = createUser({ provider: 'guest' }).user
    const otherGuest = createUser({ provider: 'guest' }).user
    saveEmailPreferences(guest.id, {}, 'onboarding_skipped')
    const db = getDb()
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run('guest mav', guest.id)
    saveAppState(guest.id, { version: 3, onboarded: true })
    saveAppState(otherGuest.id, { version: 3, onboarded: false })

    const account = createUser({ provider: 'google', providerSubject: 'google-sub-6', email: 'carry@example.com', emailVerified: true }).user
    adoptGuestData(guest.id, account.id)

    assert.equal(findUserByIdentity('google', 'google-sub-6')?.displayName, 'guest mav')
    assert.equal(getAppState(account.id)?.data.includes('true'), true)
    // Guest row is gone; the other guest's data is untouched.
    assert.equal(db.prepare('SELECT id FROM users WHERE id = ?').get(guest.id), undefined)
    assert.equal(getAppState(otherGuest.id)?.data.includes('false'), true)
  })
})

describe('rate limiting', () => {
  it('allows up to the limit, then blocks until the window resets', () => {
    const start = 1_000_000
    assert.equal(hitRateLimit('test-key', 3, 1000, start).allowed, true)
    assert.equal(hitRateLimit('test-key', 3, 1000, start + 100).allowed, true)
    assert.equal(hitRateLimit('test-key', 3, 1000, start + 200).allowed, true)
    const blocked = hitRateLimit('test-key', 3, 1000, start + 300)
    assert.equal(blocked.allowed, false)
    assert.ok(blocked.retryAfterSeconds > 0)
    assert.equal(hitRateLimit('test-key', 3, 1000, start + 1200).allowed, true)
  })
})

describe('email outbox respects consent and configuration', () => {
  it('reports email delivery as unconfigured without provider credentials', () => {
    const status = getEmailProviderStatus()
    assert.equal(status.configured, false)
    assert.deepEqual(status.missing.sort(), ['EMAIL_FROM', 'RESEND_API_KEY'])
  })

  it('refuses to queue optional mail without consent, and queues it once opted in', () => {
    const { user } = createUser({ provider: 'google', providerSubject: 'google-sub-7', email: 'outbox@example.com', emailVerified: true })
    assert.deepEqual(enqueueEmail({ userId: user.id, category: 'weekly_recap', template: 'weekly_recap' }), {
      queued: false,
      reason: 'no_consent',
    })
    saveEmailPreferences(user.id, { weeklyRecap: true }, 'settings')
    const queued = enqueueEmail({ userId: user.id, category: 'weekly_recap', template: 'weekly_recap' })
    assert.equal(queued.queued, true)
  })

  it('never queues mail for guests without an email address', () => {
    const { user } = createUser({ provider: 'guest' })
    assert.deepEqual(enqueueEmail({ userId: user.id, category: 'security', template: 'security' }), {
      queued: false,
      reason: 'no_email',
    })
  })

  it('schedules recurring jobs on opt-in and cancels them on opt-out', () => {
    const { user } = createUser({ provider: 'google', providerSubject: 'google-sub-8', email: 'schedule@example.com', emailVerified: true })
    saveEmailPreferences(user.id, { weeklyRecap: true, monthlySummary: true }, 'settings')
    syncRecurringEmailSchedule(user.id)
    const pending = listEmailJobs(user.id).filter((job) => job.status === 'pending')
    assert.deepEqual(new Set(pending.map((job) => job.category)), new Set(['weekly_recap', 'monthly_summary']))

    // A second sync does not duplicate pending jobs.
    syncRecurringEmailSchedule(user.id)
    assert.equal(listEmailJobs(user.id).filter((job) => job.status === 'pending').length, 2)

    saveEmailPreferences(user.id, { weeklyRecap: false, monthlySummary: true }, 'settings')
    syncRecurringEmailSchedule(user.id)
    const afterOptOut = listEmailJobs(user.id)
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
