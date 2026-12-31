export interface OnboardingProfile {
  displayName: string | null
  emailPrefsCompletedAt: string | null
}

export type OnboardingStage = 'signin' | 'display_name' | 'email_prefs' | 'ready'

/**
 * The server's stored profile is the only source of truth for where a user is
 * in onboarding. Nothing here reads browser storage, so a refresh, a back
 * button or a new device always lands on the same step.
 */
export function resolveOnboardingStage(user: OnboardingProfile | null | undefined): OnboardingStage {
  if (!user) return 'signin'
  if (!user.displayName || user.displayName.trim().length === 0) return 'display_name'
  if (!user.emailPrefsCompletedAt) return 'email_prefs'
  return 'ready'
}

/** Human-readable copy for every auth outcome that can land back on the welcome screen. */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  session_expired: 'Your session timed out. Sign in again and we’ll pick up right where you left off.',
  rate_limited: 'Too many tries in a row. Take a breath and try again in a few minutes.',
  account_deleted: 'Your account and everything saved with it have been deleted.',
  save_failed: 'We couldn’t save that just now. Try again in a moment.',
}

export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null
  return AUTH_ERROR_MESSAGES[code] ?? null
}
