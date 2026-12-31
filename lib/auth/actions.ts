'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { syncRecurringEmailSchedule } from '@/lib/email/outbox.server'

import { hashPassword, verifyPassword } from './credentials.server'
import { clearRateLimit, clientKeyFromHeaders, hitRateLimit } from './rate-limit.server'
import { createSession, destroySession, getViewer, GUEST_SESSION_TTL_DAYS } from './session.server'
import {
  adoptGuestData,
  createUser,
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
  adoptGuestData(viewer.user.id, accountId)
}

export async function emailAuthAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const mode = formData.get('mode') === 'signup' ? 'signup' : 'signin'

  const emailResult = validateEmail(formData.get('email'))
  if (!emailResult.ok) return { error: emailResult.error }
  const passwordResult = validatePassword(formData.get('password'))
  if (!passwordResult.ok) return { error: passwordResult.error }

  const { ip, userAgent } = await requestContext()
  const limitKey = `email-auth:${ip}`
  const limit = hitRateLimit(limitKey, mode === 'signup' ? 10 : 15, 10 * 60 * 1000)
  if (!limit.allowed) {
    return { error: `too many tries from here. give it about ${Math.max(1, Math.ceil(limit.retryAfterSeconds / 60))} minute(s).` }
  }

  const email = emailResult.value
  const password = passwordResult.value
  const existing = findEmailUser(email)

  if (mode === 'signup') {
    if (existing) {
      return { error: 'an account with this email already exists — switch to “sign in” instead.' }
    }
    const { user } = createUser({
      provider: 'email',
      providerSubject: email,
      email,
      emailVerified: false,
      passwordHash: hashPassword(password),
    })
    await carryGuestIntoAccount(user.id)
    touchLastSignIn(user.id)
    clearRateLimit(limitKey)
    await createSession(user.id, { userAgent })
    redirect('/')
  }

  if (!existing || !verifyPassword(password, existing.passwordHash)) {
    return { error: 'email or password doesn’t match. try again.' }
  }

  await carryGuestIntoAccount(existing.id)
  touchLastSignIn(existing.id)
  clearRateLimit(limitKey)
  await createSession(existing.id, { userAgent })
  redirect('/')
}

export async function continueAsGuestAction(_formData: FormData): Promise<void> {
  const { ip, userAgent } = await requestContext()
  const limit = hitRateLimit(`guest:${ip}`, 20, 60 * 60 * 1000)
  if (!limit.allowed) redirect('/?auth=rate_limited')

  const viewer = await getViewer()
  if (viewer.status === 'active') redirect('/')

  const { user } = createUser({ provider: 'guest' })
  touchLastSignIn(user.id)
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

  const limit = hitRateLimit(`display-name:${viewer.user.id}`, 12, 10 * 60 * 1000)
  if (!limit.allowed) return { error: 'that’s a lot of name changes. give it a few minutes.' }

  setDisplayName(viewer.user.id, result.value)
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
  saveEmailPreferences(viewer.user.id, readPreferenceForm(formData), source, true)
  syncRecurringEmailSchedule(viewer.user.id)
  revalidatePath('/')
  redirect('/')
}

export async function skipEmailPreferencesAction(_formData: FormData): Promise<void> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') redirect('/')
  // Explicit "not now": every optional category stays off, and the step is not shown again.
  saveEmailPreferences(viewer.user.id, {}, viewer.user.emailPrefsCompletedAt ? 'settings' : 'onboarding_skipped', true)
  syncRecurringEmailSchedule(viewer.user.id)
  revalidatePath('/')
  redirect('/')
}

export async function updateDisplayNameAction(formData: FormData): Promise<{ ok: boolean; value?: string; error?: string }> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { ok: false, error: 'your session timed out. sign in again.' }

  const result = validateDisplayName(formData.get('displayName'))
  if (!result.ok) return { ok: false, error: result.error }

  const limit = hitRateLimit(`display-name:${viewer.user.id}`, 20, 10 * 60 * 1000)
  if (!limit.allowed) return { ok: false, error: 'slow down a little — try again in a few minutes.' }

  const updated = setDisplayName(viewer.user.id, result.value)
  if (!updated) return { ok: false, error: 'couldn’t save that. try again.' }
  revalidatePath('/')
  return { ok: true, value: result.value }
}

export async function updateEmailPreferencesAction(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const viewer = await getViewer()
  if (viewer.status !== 'active') return { ok: false, error: 'your session timed out. sign in again.' }

  const saved = saveEmailPreferences(viewer.user.id, readPreferenceForm(formData), 'settings', true)
  if (!saved) return { ok: false, error: 'couldn’t save that. try again.' }
  syncRecurringEmailSchedule(viewer.user.id)
  revalidatePath('/')
  return { ok: true }
}

export async function signOutAction(_formData: FormData): Promise<void> {
  await destroySession()
  revalidatePath('/', 'layout')
  redirect('/')
}
