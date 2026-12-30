import type { AdsPublicConfig } from './types'

/**
 * Consent model for SideQuest ads.
 *
 * - `undecided`      no choice recorded yet. Ads do not render.
 * - `contextual_ok`  the user explicitly allowed contextual (non-personalised)
 *                    ads. Session frequency capping stays in memory; a coarse
 *                    per-day cap may be stored locally.
 * - `essential_only` ads are off. No ad storage of any kind.
 * - `privacy_signal` a browser/platform opt-out signal (GPC / DNT) is present.
 *                    Treated as a hard refusal; it cannot be overridden in UI.
 *
 * SideQuest never offers personalised advertising: there is no targeting
 * input, no data sale, and no private app content is ever shared with an ad
 * provider.
 */

export const CONSENT_STORAGE_KEY = 'sidequest.ad.consent.v1'
export const CONSENT_VERSION = 1 as const
export const AD_DAILY_STORAGE_KEY = 'sidequest.ad.daily.v1'

export type ConsentChoice = 'contextual_ok' | 'essential_only'

export interface ConsentRecord {
  version: typeof CONSENT_VERSION
  choice: ConsentChoice
  updatedAt: string
}

export interface PrivacySignals {
  globalPrivacyControl: boolean
  doNotTrack: boolean
}

export type EffectiveConsent =
  | 'undecided'
  | 'contextual_ok'
  | 'essential_only'
  | 'privacy_signal'

export function hasPrivacyOptOut(signals: PrivacySignals): boolean {
  return signals.globalPrivacyControl || signals.doNotTrack
}

/** Validates persisted consent. Anything malformed or stale is ignored. */
export function normalizeConsent(raw: unknown): ConsentRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (value.version !== CONSENT_VERSION) return null
  if (value.choice !== 'contextual_ok' && value.choice !== 'essential_only') return null
  if (typeof value.updatedAt !== 'string' || Number.isNaN(Date.parse(value.updatedAt))) return null
  return {
    version: CONSENT_VERSION,
    choice: value.choice,
    updatedAt: value.updatedAt,
  }
}

export function effectiveConsent(
  record: ConsentRecord | null,
  signals: PrivacySignals,
): EffectiveConsent {
  if (hasPrivacyOptOut(signals)) return 'privacy_signal'
  if (!record) return 'undecided'
  return record.choice
}

export function canServeAds(
  config: Pick<AdsPublicConfig, 'enabled' | 'consentRequired'>,
  consent: EffectiveConsent,
): boolean {
  if (!config.enabled) return false
  if (consent === 'privacy_signal' || consent === 'essential_only') return false
  if (consent === 'contextual_ok') return true
  return !config.consentRequired
}

/** True when non-essential local ad storage (coarse daily cap) may be used. */
export function canStoreAdPreferences(consent: EffectiveConsent): boolean {
  return consent === 'contextual_ok'
}

export function createConsentRecord(choice: ConsentChoice, now: Date): ConsentRecord {
  return { version: CONSENT_VERSION, choice, updatedAt: now.toISOString() }
}
