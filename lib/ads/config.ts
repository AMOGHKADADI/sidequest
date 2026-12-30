import { parseAllowedHosts, parseCampaigns, deliverableCampaigns, campaignRejection } from './campaigns'
import {
  DEFAULT_PLACEMENTS,
  RENDER_PLACEMENTS,
  type AdsPublicConfig,
  type PlacementConfig,
  type RenderPlacementId,
  type SponsoredCampaign,
} from './types'

/**
 * Advertising configuration. Pure and provider-independent so it can be unit
 * tested; the app imports it through `config.server.ts`, which adds the
 * server-only guard.
 *
 * Ads are OFF unless every layer says yes:
 *   1. ADS_ENABLED=true                (global emergency switch)
 *   2. ADS_PROVIDER is a configured provider adapter
 *   3. The placement's own flag is on
 *   4. ADS_CAMPAIGNS_JSON contains verified, approved, active campaigns on
 *      allow-listed https hosts
 *   5. The user has given contextual-ad consent in the client
 *
 * No secret values are ever returned by getPublicAdsConfig().
 */

export const AD_ENV_KEYS = [
  'ADS_ENABLED',
  'ADS_PROVIDER',
  'ADS_QUEST_FEED_ENABLED',
  'ADS_COLLECTION_ENABLED',
  'ADS_REWARDED_ENABLED',
  'ADS_FEED_EVERY_N',
  'ADS_FEED_MAX_PER_SESSION',
  'ADS_FEED_MAX_PER_DAY',
  'ADS_COLLECTION_MAX_PER_SESSION',
  'ADS_COLLECTION_MAX_PER_DAY',
  'ADS_ALLOWED_HOSTS',
  'ADS_CAMPAIGNS_JSON',
  'ADS_CONSENT_REQUIRED',
  'ADS_ADMIN_TOKEN',
] as const

type Env = Record<string, string | undefined>

function readFlag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback
  return value === 'true' || value === '1'
}

function readInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value === '') return fallback
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

export type ProviderId = 'none' | 'house'

export interface ProviderAdapter {
  id: ProviderId
  label: string
  capabilities: { contextual: boolean; personalised: boolean; rewarded: boolean }
  /** True only when the provider's real prerequisites are satisfied. */
  isConfigured(env: Env): boolean
  /** Returns campaigns for this provider. The house adapter reads admin config. */
  getCampaigns(env: Env): { campaigns: SponsoredCampaign[]; issues: string[] }
  /** Non-secret list of what is still missing before this provider can serve. */
  missingSetup(env: Env): string[]
}

const HOUSE_PROVIDER: ProviderAdapter = {
  id: 'house',
  label: 'Direct sponsorships (first-party, contextual only)',
  capabilities: { contextual: true, personalised: false, rewarded: false },
  isConfigured(env) {
    return parseAllowedHosts(env.ADS_ALLOWED_HOSTS).length > 0
  },
  getCampaigns(env) {
    return parseCampaigns(env.ADS_CAMPAIGNS_JSON)
  },
  missingSetup(env) {
    const missing: string[] = []
    if (parseAllowedHosts(env.ADS_ALLOWED_HOSTS).length === 0) missing.push('ADS_ALLOWED_HOSTS')
    if (!env.ADS_CAMPAIGNS_JSON) missing.push('ADS_CAMPAIGNS_JSON')
    return missing
  },
}

const NO_PROVIDER: ProviderAdapter = {
  id: 'none',
  label: 'No ad provider configured',
  capabilities: { contextual: false, personalised: false, rewarded: false },
  isConfigured: () => false,
  getCampaigns: () => ({ campaigns: [], issues: [] }),
  missingSetup: () => ['ADS_PROVIDER'],
}

export function getProvider(env: Env = process.env): ProviderAdapter {
  const id = (env.ADS_PROVIDER ?? 'none').trim().toLowerCase()
  // Additional network adapters (AdSense, AdMob, etc.) register here. None are
  // bundled: each needs an approved account, SDK/script, and consent platform.
  if (id === 'house') return HOUSE_PROVIDER
  return NO_PROVIDER
}

function buildPlacements(env: Env): Record<RenderPlacementId, PlacementConfig> {
  return {
    quest_feed_card: {
      ...DEFAULT_PLACEMENTS.quest_feed_card,
      enabled: readFlag(env.ADS_QUEST_FEED_ENABLED, false),
      everyNOrganicCards: readInt(env.ADS_FEED_EVERY_N, 10, 3, 50),
      minSpacingOrganicCards: readInt(env.ADS_FEED_EVERY_N, 10, 3, 50),
      maxPerSession: readInt(env.ADS_FEED_MAX_PER_SESSION, 2, 0, 10),
      maxPerDay: readInt(env.ADS_FEED_MAX_PER_DAY, 3, 0, 20),
    },
    quest_feed_collection: {
      ...DEFAULT_PLACEMENTS.quest_feed_collection,
      enabled: readFlag(env.ADS_COLLECTION_ENABLED, false),
      maxPerSession: readInt(env.ADS_COLLECTION_MAX_PER_SESSION, 1, 0, 3),
      maxPerDay: readInt(env.ADS_COLLECTION_MAX_PER_DAY, 1, 0, 3),
    },
  }
}

export function getPublicAdsConfig(env: Env = process.env): AdsPublicConfig {
  const killSwitch = readFlag(env.ADS_ENABLED, false)
  const provider = getProvider(env)
  const providerConfigured = provider.isConfigured(env)
  const placements = buildPlacements(env)

  const anyPlacementEnabled = RENDER_PLACEMENTS.some((placement) => placements[placement].enabled)
  const enabled = killSwitch && providerConfigured && anyPlacementEnabled

  return {
    version: 1,
    enabled,
    provider: {
      id: provider.id,
      label: provider.label,
      contextual: provider.capabilities.contextual,
      personalised: provider.capabilities.personalised,
      rewarded: provider.capabilities.rewarded,
    },
    consentRequired: readFlag(env.ADS_CONSENT_REQUIRED, true),
    placements,
    rewarded: {
      supported: provider.capabilities.rewarded,
      enabled: provider.capabilities.rewarded && readFlag(env.ADS_REWARDED_ENABLED, false),
    },
    allowedHosts: parseAllowedHosts(env.ADS_ALLOWED_HOSTS),
  }
}

export interface AdsServerContext {
  config: AdsPublicConfig
  /** Only currently deliverable campaigns for enabled placements, or [] if ads are off. */
  campaigns: SponsoredCampaign[]
  diagnostics: AdsDiagnostics
}

export interface AdsDiagnostics {
  killSwitch: boolean
  providerId: string
  providerConfigured: boolean
  missingSetup: string[]
  placementFlags: Record<RenderPlacementId, boolean>
  campaignIssues: string[]
  parsedCampaigns: number
  deliverableByPlacement: Record<RenderPlacementId, number>
  rejectedByPlacement: Record<RenderPlacementId, Record<string, number>>
  adminConfigured: boolean
}

export function getAdsServerContext(now: Date = new Date(), env: Env = process.env): AdsServerContext {
  const config = getPublicAdsConfig(env)
  const provider = getProvider(env)
  const { campaigns: parsed, issues } = provider.getCampaigns(env)

  const deliverableByPlacement = { quest_feed_card: 0, quest_feed_collection: 0 } as Record<
    RenderPlacementId,
    number
  >
  const rejectedByPlacement = {
    quest_feed_card: {},
    quest_feed_collection: {},
  } as Record<RenderPlacementId, Record<string, number>>

  const deliverable: SponsoredCampaign[] = []
  for (const placement of RENDER_PLACEMENTS) {
    const context = { placement, now, allowedHosts: config.allowedHosts }
    for (const campaign of parsed) {
      if (campaign.placement !== placement) continue
      const rejection = campaignRejection(campaign, context)
      if (rejection) {
        rejectedByPlacement[placement][rejection] = (rejectedByPlacement[placement][rejection] ?? 0) + 1
      }
    }
    const ready = deliverableCampaigns(parsed, context)
    deliverableByPlacement[placement] = ready.length
    if (config.enabled && config.placements[placement].enabled) deliverable.push(...ready)
  }

  // While ads are globally off, no campaign data is sent to the browser.
  const campaigns = config.enabled ? deliverable : []

  return {
    config,
    campaigns,
    diagnostics: {
      killSwitch: readFlag(env.ADS_ENABLED, false),
      providerId: provider.id,
      providerConfigured: provider.isConfigured(env),
      missingSetup: provider.missingSetup(env),
      placementFlags: {
        quest_feed_card: config.placements.quest_feed_card.enabled,
        quest_feed_collection: config.placements.quest_feed_collection.enabled,
      },
      campaignIssues: issues,
      parsedCampaigns: parsed.length,
      deliverableByPlacement,
      rejectedByPlacement,
      adminConfigured: Boolean(env.ADS_ADMIN_TOKEN && env.ADS_ADMIN_TOKEN.length >= 16),
    },
  }
}
