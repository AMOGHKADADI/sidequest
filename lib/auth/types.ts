import type { EmailPreferences } from '@/lib/email/catalog'
import type { ReferralSummary } from '@/lib/referral/referral.server'

export type AuthProvider = 'google' | 'email' | 'guest'

/** Shape that is safe to hand to client components. Never includes hashes or provider subjects. */
export interface PublicUser {
  id: string
  provider: AuthProvider
  isGuest: boolean
  email: string | null
  emailVerified: boolean
  displayName: string | null
  preferences: EmailPreferences
  emailPrefsCompletedAt: string | null
  createdAt: string
}

/** What the in-app settings sheet needs to render the account section. */
export interface AccountSummary {
  user: PublicUser
  googleConfigured: boolean
  googleMissing: string[]
  emailDeliveryConfigured: boolean
  emailMissing: string[]
  /** Real invite code + referral counts for signed-in accounts; null for guests. */
  referral: ReferralSummary | null
}
