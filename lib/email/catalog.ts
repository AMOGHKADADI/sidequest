export interface EmailPreferences {
  weeklyRecap: boolean
  goalReminders: boolean
  monthlySummary: boolean
  productUpdates: boolean
}

export type EmailPreferenceKey = keyof EmailPreferences

/** Every optional email is off until the person explicitly turns it on. */
export const DEFAULT_EMAIL_PREFERENCES: Readonly<EmailPreferences> = Object.freeze({
  weeklyRecap: false,
  goalReminders: false,
  monthlySummary: false,
  productUpdates: false,
})

export type EmailCategory =
  | 'security'
  | 'recovery'
  | 'account'
  | 'weekly_recap'
  | 'goal_reminders'
  | 'monthly_summary'
  | 'product_updates'

export interface EmailCategoryDefinition {
  id: EmailCategory
  label: string
  description: string
  /** Transactional mail is part of holding an account; consent mail needs an explicit opt-in. */
  basis: 'transactional' | 'consent'
  /** Preference key that gates a consent-based category. */
  preference?: EmailPreferenceKey
  cadence?: string
  recurring?: boolean
}

export const EMAIL_CATEGORIES: readonly EmailCategoryDefinition[] = [
  {
    id: 'security',
    label: 'Account security alerts',
    description: 'New sign-ins and changes to how you get into your account.',
    basis: 'transactional',
  },
  {
    id: 'recovery',
    label: 'Account recovery',
    description: 'Password resets and help getting back into your account.',
    basis: 'transactional',
  },
  {
    id: 'account',
    label: 'Important account notices',
    description: 'Changes to your account, your data or these terms.',
    basis: 'transactional',
  },
  {
    id: 'weekly_recap',
    label: 'Weekly progress recap',
    description: 'Your streak, quests cleared and one gentle nudge for the week ahead.',
    basis: 'consent',
    preference: 'weeklyRecap',
    cadence: 'Mondays',
    recurring: true,
  },
  {
    id: 'goal_reminders',
    label: 'Goal reminders',
    description: 'A nudge for the goals you picked, when you asked for one.',
    basis: 'consent',
    preference: 'goalReminders',
    cadence: 'At your chosen nudge time',
    recurring: true,
  },
  {
    id: 'monthly_summary',
    label: 'Monthly bucket-list summary',
    description: 'How far your 2027 checklist came this month.',
    basis: 'consent',
    preference: 'monthlySummary',
    cadence: '1st of the month',
    recurring: true,
  },
  {
    id: 'product_updates',
    label: 'Product updates & new features',
    description: 'Occasional news when SideQuest ships something worth knowing about.',
    basis: 'consent',
    preference: 'productUpdates',
  },
]

export const TRANSACTIONAL_EMAIL_CATEGORIES = EMAIL_CATEGORIES.filter((category) => category.basis === 'transactional')
export const OPTIONAL_EMAIL_CATEGORIES = EMAIL_CATEGORIES.filter((category) => category.basis === 'consent')

export function categoryDefinition(id: EmailCategory): EmailCategoryDefinition {
  const found = EMAIL_CATEGORIES.find((category) => category.id === id)
  if (!found) throw new Error(`Unknown email category: ${id}`)
  return found
}

export function isEmailCategory(value: unknown): value is EmailCategory {
  return typeof value === 'string' && EMAIL_CATEGORIES.some((category) => category.id === value)
}

/** Consent check only — delivery additionally requires a configured provider and an address on file. */
export function canSendCategory(id: EmailCategory, prefs: EmailPreferences): boolean {
  const definition = categoryDefinition(id)
  if (definition.basis === 'transactional') return true
  if (!definition.preference) return false
  return prefs[definition.preference] === true
}

export function normalizePreferences(input: Partial<Record<EmailPreferenceKey, unknown>> | null | undefined): EmailPreferences {
  const pick = (key: EmailPreferenceKey) => input?.[key] === true
  return {
    weeklyRecap: pick('weeklyRecap'),
    goalReminders: pick('goalReminders'),
    monthlySummary: pick('monthlySummary'),
    productUpdates: pick('productUpdates'),
  }
}

export function preferenceChanges(previous: EmailPreferences, next: EmailPreferences): EmailPreferenceKey[] {
  return (Object.keys(DEFAULT_EMAIL_PREFERENCES) as EmailPreferenceKey[]).filter((key) => previous[key] !== next[key])
}
