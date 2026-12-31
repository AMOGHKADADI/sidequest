import type { EmailPreferences } from '@/lib/email/catalog'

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
}
