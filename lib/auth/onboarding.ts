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
  google_unconfigured: 'Google sign-in isn’t switched on yet. Add your Google credentials to enable it, or continue with email below.',
  google_cancelled: 'Google sign-in was cancelled. No problem — try again whenever you’re ready.',
  google_denied: 'Google sign-in was cancelled before sharing your basic profile. Try again or use email instead.',
  google_state: 'That sign-in link expired before it came back. Let’s try that again.',
  google_unverified: 'Google didn’t confirm that email address, so we didn’t sign you in. Try again or use email instead.',
  google_failed: 'Google sign-in didn’t go through. That one’s on us — give it another try.',
  session_expired: 'Your session timed out. Sign in again and we’ll pick up right where you left off.',
  rate_limited: 'Too many tries in a row. Take a breath and try again in a few minutes.',
}

export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null
  return AUTH_ERROR_MESSAGES[code] ?? AUTH_ERROR_MESSAGES.google_failed
}

export const GOOGLE_SETUP_STEPS = [
  'Create an OAuth client ID (Web application) in Google Cloud Console → APIs & Services → Credentials.',
  'Add your app origin to “Authorized JavaScript origins” (e.g. https://your-app.vercel.app).',
  'Add <origin>/api/auth/google/callback to “Authorized redirect URIs” — one entry per origin you use, including your production domain and any preview URL.',
  'On the OAuth consent screen, add your own Google account under “Test users”, or publish the app when you are ready for everyone.',
  'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as project environment variables, then redeploy.',
] as const
