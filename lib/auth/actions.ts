'use server'

import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { syncRecurringEmailSchedule } from '@/lib/email/outbox.server'
import { attachReferral, REFERRAL_COOKIE } from '@/lib/referral/referral.server'

import { hashPassword, verifyPassword } from './credentials.server'
import { clearRateLimit, clientKeyFromHeaders, hitRateLimit } from './rate-limit.server'
import { createSession, destroySession, getViewer, GUEST_SESSION_TTL_DAYS } from './session.server'
import {
  adoptGuestData,
  createUser,
  deleteAccount,
  findEmailUser,
  saveEmailPreferences,
  setDisplayName,
  touchLastSignIn,
} from './users.server'
import { validateDisplayName, validateEmail, validatePassword } from './validation'

export interface AuthFormState {
  error: string | null
}

async function requestContext() {
  const headerStore = await headers()
  return { ip: clientKeyFromHeaders(headerStore), userAgent: headerStore.get('user-agent') }
}

/** A guest who just created a real account keeps the name and progress they already built. */
async function carryGuestIntoAccount(accountId: string): Promise<void> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return
  if (viewer.user.provider !== 'guest' || viewer.user.id === accountId) return
  await adoptGuestData(viewer.user.id, accountId)
}

/**
 * If this browser arrived through an invite link, bind that invite to the brand-new account. The
 * cookie only carries the unguessable code; referrer, reward and qualification are decided server-side.
 */
async function attachReferralFromCookie(userId: string, email: string | null): Promise<void> {
  const jar = await cookies()
  const code = jar.get(REFERRAL_COOKIE)?.value
  if (!code) return
  try {
    await attachReferral({ code, referredUserId: userId, referredEmail: email })
  } catch (error) {
    // A referral hiccup must never block account creation; it is recorded for follow-up instead.
    console.log('[v0] referral attach failed:', error instanceof Error ? error.message : error)
  }
  jar.set(REFERRAL_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 })
}

export async function emailAuthAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const mode = formData.get('mode') === 'signup' ? 'signup' : 'signin'

  const emailResult = validateEmail(formData.get('email'))
  if (!emailResult.ok) return { error: emailResult.error }
  const passwordResult = validatePassword(formData.get('password'))
  if (!passwordResult.ok) return { error: passwordResult.error }

  const { ip, userAgent } = await requestContext()
  const limitKey = `email-auth:${ip}`
  const limit = await hitRateLimit(limitKey, mode === 'signup' ? 10 : 15, 10 * 60 * 1000)
  if (!limit.allowed) {
    return { error: `too many tries from here. give it about ${Math.max(1, Math.ceil(limit.retryAfterSeconds / 60))} minute(s).` }
  }

  const email = emailResult.value
  const password = passwordResult.value
  const existing = await findEmailUser(email)

  if (mode === 'signup') {
    if (existing) {
      return { error: 'an account with this email already exists — switch to “sign in” instead.' }
    }
    const { user } = await createUser({
      provider: 'email',
      providerSubject: email,
      email,
      emailVerified: false,
      passwordHash: hashPassword(password),
    })
    await carryGuestIntoAccount(user.id)
    await attachReferralFromCookie(user.id, email)
    await touchLastSignIn(user.id)
    await clearRateLimit(limitKey)
    await createSession(user.id, { userAgent })
    redirect('/')
  }

  if (!existing || !verifyPassword(password, existing.passwordHash)) {
    return { error: 'email or password doesn’t match. try again.' }
  }

  await carryGuestIntoAccount(existing.id)
  await touchLastSignIn(existing.id)
  await clearRateLimit(limitKey)
  await createSession(existing.id, { userAgent })
  redirect('/')
}

export async function continueAsGuestAction(_formData: FormData): Promise<void> {
  const { ip, userAgent } = await requestContext()
  const limit = await hitRateLimit(`guest:${ip}`, 20, 60 * 60 * 1000)
  if (!limit.allowed) redirect('/?auth=rate_limited')

  const viewer = await getViewer()
  if (viewer.status === 'active') redirect('/')

  const { user } = await createUser({ provider: 'guest' })
  await touchLastSignIn(user.id)
  await createSession(user.id, { ttlDays: GUEST_SESSION_TTL_DAYS, userAgent })
  redirect('/')
}

export async function completeDisplayNameAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { error: 'your session timed out. sign in again to keep going.' }

  const result = validateDisplayName(formData.get('displayName'))
  if (!result.ok) return { error: result.error }

  // The display name is set once during onboarding; later changes go through account settings.
  if (viewer.user.displayName) redirect('/')

  const limit = await hitRateLimit(`display-name:${viewer.user.id}`, 12, 10 * 60 * 1000)
  if (!limit.allowed) return { error: 'that’s a lot of name changes. give it a few minutes.' }

  await setDisplayName(viewer.user.id, result.value)
  revalidatePath('/')
  redirect('/')
}

function readPreferenceForm(formData: FormData) {
  return {
    weeklyRecap: formData.get('weeklyRecap') === 'on',
    goalReminders: formData.get('goalReminders') === 'on',
    monthlySummary: formData.get('monthlySummary') === 'on',
    productUpdates: formData.get('productUpdates') === 'on',
  }
}

export async function completeEmailPreferencesAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { error: 'your session timed out. sign in again to keep going.' }

  const source = viewer.user.emailPrefsCompletedAt ? 'settings' : 'onboarding_preferences'
  const saved = await saveEmailPreferences(viewer.user.id, readPreferenceForm(formData), source, true)
  if (!saved) return { error: 'couldn’t save that just now. try again in a moment.' }
  await syncRecurringEmailSchedule(viewer.user.id)
  revalidatePath('/')
  redirect('/')
}

export async function skipEmailPreferencesAction(_formData: FormData): Promise<void> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') redirect('/')
  // Explicit "not now": every optional category stays off, and the step is not shown again.
  const saved = await saveEmailPreferences(
    viewer.user.id,
    {},
    viewer.user.emailPrefsCompletedAt ? 'settings' : 'onboarding_skipped',
    true,
  )
  if (!saved) redirect('/?auth=save_failed')
  await syncRecurringEmailSchedule(viewer.user.id)
  revalidatePath('/')
  redirect('/')
}

export async function updateDisplayNameAction(formData: FormData): Promise<{ ok: boolean; value?: string; error?: string }> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { ok: false, error: 'your session timed out. sign in again.' }

  const result = validateDisplayName(formData.get('displayName'))
  if (!result.ok) return { ok: false, error: result.error }

  const limit = await hitRateLimit(`display-name:${viewer.user.id}`, 20, 10 * 60 * 1000)
  if (!limit.allowed) return { ok: false, error: 'slow down a little — try again in a few minutes.' }

  const updated = await setDisplayName(viewer.user.id, result.value)
  if (!updated) return { ok: false, error: 'couldn’t save that. try again.' }
  revalidatePath('/')
  return { ok: true, value: result.value }
}

export async function updateEmailPreferencesAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { ok: false, error: 'your session timed out. sign in again.' }

  const saved = await saveEmailPreferences(viewer.user.id, readPreferenceForm(formData), 'settings', true)
  if (!saved) return { ok: false, error: 'couldn’t save that. try again.' }
  await syncRecurringEmailSchedule(viewer.user.id)
  revalidatePath('/')
  return { ok: true }
}

export async function signOutAction(_formData: FormData): Promise<void> {
  await destroySession()
  revalidatePath('/', 'layout')
  redirect('/')
}

/**
 * Permanently removes the signed-in account: sessions, saved 2027 plan, goals, quests, notes,
 * consent log and queued email all cascade with the user row. Guests are not deleted here.
 */
export async function deleteAccountAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { ok: false, error: 'your session timed out. sign in again.' }
  if (viewer.user.provider === 'guest') {
    return { ok: false, error: 'guest passes don’t hold an account — sign in with email or Google to manage one.' }
  }
  if (formData.get('confirm') !== 'delete') {
    return { ok: false, error: 'type delete to confirm.' }
  }

  await deleteAccount(viewer.user.id)
  await destroySession()
  revalidatePath('/', 'layout')
  redirect('/?auth=account_deleted')
}
