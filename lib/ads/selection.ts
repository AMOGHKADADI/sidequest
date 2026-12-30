import { campaignRejection } from './campaigns'
import { canServeAds, type EffectiveConsent } from './consent'
import {
  RENDER_PLACEMENTS,
  isPlacementAllowedOnSurface,
  type AdsPublicConfig,
  type AppSurface,
  type RenderPlacementId,
  type SponsoredCampaign,
} from './types'

/**
 * Pure, deterministic placement selection.
 *
 * All mutation-free decisions (caps, spacing, expiry, URL safety, surface
 * protection) live here so they can be unit tested and reused on the client
 * and the server. AdManager owns the mutable session/daily state objects.
 */

export interface AdSessionState {
  /** Slot key `${placement}:${slotIndex}` -> campaign chosen for this session. */
  assignments: Record<string, { campaignId: string; assignedAt: number }>
  /** Slots that errored; never retried automatically (no infinite retries). */
  failedSlots: string[]
  seenCampaignIds: string[]
  rendered: Record<RenderPlacementId, number>
}

export interface AdDailyState {
  dateKey: string
  rendered: Record<RenderPlacementId, number>
  seenCampaignIds: string[]
}

export function emptyRenderedCounts(): Record<RenderPlacementId, number> {
  return { quest_feed_card: 0, quest_feed_collection: 0 }
}

export function createSessionState(): AdSessionState {
  return {
    assignments: {},
    failedSlots: [],
    seenCampaignIds: [],
    rendered: emptyRenderedCounts(),
  }
}

export function utcDateKey(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export function createEmptyDailyState(now: Date): AdDailyState {
  return { dateKey: utcDateKey(now), rendered: emptyRenderedCounts(), seenCampaignIds: [] }
}

/** Drops yesterday's counters; called whenever ad state is read or persisted. */
export function rollDailyState(state: AdDailyState, now: Date): AdDailyState {
  return state.dateKey === utcDateKey(now) ? state : createEmptyDailyState(now)
}

export function slotKey(placement: RenderPlacementId, slotIndex: number): string {
  return `${placement}:${slotIndex}`
}

/** Enforces the spacing floor even if an operator lowers everyN carelessly. */
export function effectiveEveryN(config: AdsPublicConfig, placement: RenderPlacementId): number {
  const placementConfig = config.placements[placement]
  return Math.max(1, Math.floor(placementConfig.everyNOrganicCards), Math.floor(placementConfig.minSpacingOrganicCards))
}

export type SlotEmptyReason =
  | 'global_disabled'
  | 'placement_disabled'
  | 'consent'
  | 'surface_not_allowed'
  | 'slot_failed'
  | 'not_enough_organic'
  | 'session_cap'
  | 'daily_cap'
  | 'no_eligible_campaign'
  | 'campaign_unavailable'

export type SlotResolution =
  | { status: 'empty'; reason: SlotEmptyReason }
  | { status: 'ready'; campaign: SponsoredCampaign; insertAtIndex: number; alreadyAssigned: boolean }

export interface SlotResolutionInput {
  surface: AppSurface
  config: AdsPublicConfig
  consent: EffectiveConsent
  campaigns: readonly SponsoredCampaign[]
  placement: RenderPlacementId
  slotIndex: number
  organicCount: number
  now: Date
  session: AdSessionState
  daily: AdDailyState
}

export function resolveSlot(input: SlotResolutionInput): SlotResolution {
  const { config, consent, placement, slotIndex, session, now } = input
  const placementConfig = config.placements[placement]

  if (!config.enabled) return { status: 'empty', reason: 'global_disabled' }
  if (!placementConfig.enabled) return { status: 'empty', reason: 'placement_disabled' }
  if (!canServeAds(config, consent)) return { status: 'empty', reason: 'consent' }
  if (!isPlacementAllowedOnSurface(placement, input.surface)) {
    return { status: 'empty', reason: 'surface_not_allowed' }
  }
  if (!Number.isInteger(slotIndex) || slotIndex < 1) {
    return { status: 'empty', reason: 'not_enough_organic' }
  }

  const key = slotKey(placement, slotIndex)
  if (session.failedSlots.includes(key)) return { status: 'empty', reason: 'slot_failed' }

  const everyN = effectiveEveryN(config, placement)
  const insertAtIndex = placement === 'quest_feed_card' ? slotIndex * everyN : 0
  if (placement === 'quest_feed_card' && input.organicCount < insertAtIndex) {
    return { status: 'empty', reason: 'not_enough_organic' }
  }

  const context = { placement, now, allowedHosts: config.allowedHosts }

  // A slot that already rendered in this session keeps its campaign until the
  // campaign stops being deliverable (paused, expired, sponsor unverified).
  const existing = session.assignments[key]
  if (existing) {
    const campaign = input.campaigns.find((c) => c.id === existing.campaignId)
    if (!campaign || campaignRejection(campaign, context) !== null) {
      return { status: 'empty', reason: 'campaign_unavailable' }
    }
    return { status: 'ready', campaign, insertAtIndex, alreadyAssigned: true }
  }

  const assignedForPlacement = Object.entries(session.assignments)
    .filter(([assignedKey]) => assignedKey.startsWith(`${placement}:`))
    .map(([, value]) => value.campaignId)

  if (assignedForPlacement.length >= Math.max(0, placementConfig.maxPerSession)) {
    return { status: 'empty', reason: 'session_cap' }
  }

  const daily = rollDailyState(input.daily, now)
  if (daily.rendered[placement] >= Math.max(0, placementConfig.maxPerDay)) {
    return { status: 'empty', reason: 'daily_cap' }
  }

  const assignedIds = new Set(assignedForPlacement)
  const suppressedIds = new Set<string>(assignedIds)
  if (placementConfig.repeatSuppression) {
    for (const id of session.seenCampaignIds) suppressedIds.add(id)
    for (const id of daily.seenCampaignIds) suppressedIds.add(id)
  }

  const eligible = input.campaigns
    .filter((campaign) => campaign.placement === placement)
    .filter((campaign) => campaignRejection(campaign, context) === null)
    .filter((campaign) => !suppressedIds.has(campaign.id))
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))

  const campaign = eligible[0]
  if (!campaign) return { status: 'empty', reason: 'no_eligible_campaign' }

  return { status: 'ready', campaign, insertAtIndex, alreadyAssigned: false }
}

/** Remembers the campaign chosen for a slot so re-renders never swap or duplicate it. */
export function assignSlot(
  session: AdSessionState,
  placement: RenderPlacementId,
  slotIndex: number,
  campaignId: string,
  now: Date,
): void {
  session.assignments[slotKey(placement, slotIndex)] = { campaignId, assignedAt: now.getTime() }
}

/** Records a rendered ad. Returns the rolled daily state (storage is caller's choice). */
export function recordAdRendered(
  session: AdSessionState,
  daily: AdDailyState,
  placement: RenderPlacementId,
  campaignId: string,
  now: Date,
): AdDailyState {
  session.rendered[placement] += 1
  if (!session.seenCampaignIds.includes(campaignId)) session.seenCampaignIds.push(campaignId)
  const rolled = rollDailyState(daily, now)
  rolled.rendered[placement] += 1
  if (!rolled.seenCampaignIds.includes(campaignId)) rolled.seenCampaignIds.push(campaignId)
  return rolled
}

/** Removes a failed slot's assignment and blocks automatic retries for the session. */
export function recordSlotFailure(
  session: AdSessionState,
  placement: RenderPlacementId,
  slotIndex: number,
): void {
  const key = slotKey(placement, slotIndex)
  delete session.assignments[key]
  if (!session.failedSlots.includes(key)) session.failedSlots.push(key)
}

export function activePlacementCount(config: AdsPublicConfig): number {
  return RENDER_PLACEMENTS.filter((placement) => config.placements[placement].enabled).length
}
