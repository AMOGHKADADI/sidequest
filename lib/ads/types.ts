/**
 * SideQuest advertising architecture — shared types and policy constants.
 *
 * Everything in this file is provider-independent. Provider SDKs live behind
 * the adapter interface in `provider.server.ts`; nothing here loads scripts or
 * talks to a network.
 */

export type RenderPlacementId = 'quest_feed_card' | 'quest_feed_collection'
export type RewardedPlacementId = 'rewarded_cosmetic'
export type AdPlacementId = RenderPlacementId | RewardedPlacementId

export const RENDER_PLACEMENTS: readonly RenderPlacementId[] = [
  'quest_feed_card',
  'quest_feed_collection',
]

/**
 * Every screen/surface where an AdSlot may be mounted. Surfaces listed in
 * PROTECTED_SURFACES are hard-blocked in the selection layer even if a
 * component is accidentally mounted there.
 */
export const APP_SURFACES = [
  'home',
  'quests_feed',
  'quests_discovery',
  'create_sheet',
  'recap',
  'share_preview',
  'profile',
  'focus_timer',
  'note_editor',
  'money',
  'mood_checkin',
  'settings',
  'consent',
  'auth',
  'dialog',
  'admin',
] as const

export type AppSurface = (typeof APP_SURFACES)[number]

export const PROTECTED_SURFACES: readonly AppSurface[] = [
  'focus_timer',
  'note_editor',
  'money',
  'mood_checkin',
  'settings',
  'consent',
  'auth',
  'share_preview',
  'dialog',
  'admin',
]

/** Placements are only ever allowed on the surfaces listed here. */
export const PLACEMENT_SURFACES: Readonly<Record<RenderPlacementId, readonly AppSurface[]>> = {
  quest_feed_card: ['quests_feed'],
  quest_feed_collection: ['quests_discovery'],
}

export function isProtectedSurface(surface: AppSurface): boolean {
  return PROTECTED_SURFACES.includes(surface)
}

export function isPlacementAllowedOnSurface(
  placement: RenderPlacementId,
  surface: AppSurface,
): boolean {
  return !isProtectedSurface(surface) && PLACEMENT_SURFACES[placement].includes(surface)
}

export const CAMPAIGN_STATUSES = [
  'draft',
  'pending_review',
  'approved',
  'rejected',
  'paused',
  'expired',
] as const

export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number]

export interface SponsoredCollectionDetails {
  name: string
  summary: string
  items: string[]
}

/**
 * A directly sold, admin-verified sponsorship. Only fields listed here are
 * accepted from configuration; anything else is dropped during parsing.
 */
export interface SponsoredCampaign {
  id: string
  placement: RenderPlacementId
  status: CampaignStatus
  sponsor: {
    name: string
    /** Sponsors must be verified out-of-band before a campaign can ever serve. */
    verified: boolean
  }
  title: string
  premise: string
  ctaLabel: string
  destinationUrl: string
  startsAt: string
  endsAt: string
  priority: number
  collection?: SponsoredCollectionDetails
}

export interface PlacementConfig {
  enabled: boolean
  /** One sponsored slot after every N organic cards. */
  everyNOrganicCards: number
  /** Hard floor for spacing between two sponsored cards, in organic cards. */
  minSpacingOrganicCards: number
  maxPerSession: number
  /** Configurable per-user cap within a rolling local day. */
  maxPerDay: number
  repeatSuppression: boolean
}

export interface AdsPublicConfig {
  version: 1
  /** Effective switch: kill switch on AND a configured provider AND a placement on. */
  enabled: boolean
  provider: {
    id: string
    label: string
    contextual: boolean
    personalised: boolean
    rewarded: boolean
  }
  consentRequired: boolean
  placements: Record<RenderPlacementId, PlacementConfig>
  rewarded: { supported: boolean; enabled: boolean }
  allowedHosts: string[]
}

export const DEFAULT_PLACEMENTS: Record<RenderPlacementId, PlacementConfig> = {
  quest_feed_card: {
    enabled: false,
    everyNOrganicCards: 10,
    minSpacingOrganicCards: 10,
    maxPerSession: 2,
    maxPerDay: 3,
    repeatSuppression: true,
  },
  quest_feed_collection: {
    enabled: false,
    everyNOrganicCards: 1,
    minSpacingOrganicCards: 1,
    maxPerSession: 1,
    maxPerDay: 1,
    repeatSuppression: true,
  },
}

/** Cosmetic-only rewards. Never XP, streaks, features, or private data. */
export const COSMETIC_REWARD_IDS = [
  'profile_frame_lime',
  'profile_frame_lavender',
] as const

export type CosmeticRewardId = (typeof COSMETIC_REWARD_IDS)[number]

export type AdEventType =
  | 'ad_requested'
  | 'ad_rendered'
  | 'ad_viewed'
  | 'ad_clicked'
  | 'ad_failed'
  | 'ad_unavailable'
  | 'rewarded_completed'

/** The only fields an ad analytics event may carry. No user content, ever. */
export interface AdEventPayload {
  type: AdEventType
  placement: AdPlacementId
  campaignId?: string
  sponsor?: string
  provider?: string
  reason?: string
  /** Coarse bucket only, e.g. 'mobile' | 'tablet' | 'desktop'. */
  viewport?: 'mobile' | 'tablet' | 'desktop'
}

export const AD_EVENT_TYPES: readonly AdEventType[] = [
  'ad_requested',
  'ad_rendered',
  'ad_viewed',
  'ad_clicked',
  'ad_failed',
  'ad_unavailable',
  'rewarded_completed',
]
