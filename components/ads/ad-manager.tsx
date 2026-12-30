'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { getViewportBucket, trackAdEvent } from '@/lib/ads/analytics.client'
import {
  AD_DAILY_STORAGE_KEY,
  CONSENT_STORAGE_KEY,
  canServeAds,
  canStoreAdPreferences,
  createConsentRecord,
  effectiveConsent,
  normalizeConsent,
  type ConsentChoice,
  type ConsentRecord,
  type EffectiveConsent,
  type PrivacySignals,
} from '@/lib/ads/consent'
import {
  assignSlot,
  createEmptyDailyState,
  createSessionState,
  emptyRenderedCounts,
  recordAdRendered,
  recordSlotFailure,
  resolveSlot,
  rollDailyState,
  type AdDailyState,
  type AdSessionState,
} from '@/lib/ads/selection'
import type {
  AdEventPayload,
  AdsPublicConfig,
  AppSurface,
  RenderPlacementId,
  SponsoredCampaign,
} from '@/lib/ads/types'

export interface AdManagerApi {
  config: AdsPublicConfig
  /** Ready only after client hydration; SSR always renders zero ads. */
  hydrated: boolean
  consent: EffectiveConsent
  consentRecord: ConsentRecord | null
  privacySignal: boolean
  /** True when every gate (switch, provider, placement, consent) allows ads. */
  adsAllowed: boolean
  setConsent: (choice: ConsentChoice) => void
  clearAdData: () => void
  resolveSlot: (
    placement: RenderPlacementId,
    surface: AppSurface,
    slotIndex: number,
    organicCount?: number,
  ) => SponsoredCampaign | null
  markRendered: (placement: RenderPlacementId, slotIndex: number, campaign: SponsoredCampaign) => void
  markViewed: (placement: RenderPlacementId, slotIndex: number, campaign: SponsoredCampaign) => void
  markFailed: (
    placement: RenderPlacementId,
    slotIndex: number,
    campaign: SponsoredCampaign | null,
    reason: string,
  ) => void
  trackClick: (placement: RenderPlacementId, campaign: SponsoredCampaign) => void
}

const DISABLED_CONFIG: AdsPublicConfig = {
  version: 1,
  enabled: false,
  provider: { id: 'none', label: 'No ad provider configured', contextual: false, personalised: false, rewarded: false },
  consentRequired: true,
  placements: {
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
  },
  rewarded: { supported: false, enabled: false },
  allowedHosts: [],
}

/** Fail-closed manager used if a component renders outside <AdManager>. */
const DISABLED_MANAGER: AdManagerApi = {
  config: DISABLED_CONFIG,
  hydrated: false,
  consent: 'undecided',
  consentRecord: null,
  privacySignal: false,
  adsAllowed: false,
  setConsent: () => {},
  clearAdData: () => {},
  resolveSlot: () => null,
  markRendered: () => {},
  markViewed: () => {},
  markFailed: () => {},
  trackClick: () => {},
}

const AdManagerContext = createContext<AdManagerApi>(DISABLED_MANAGER)

export function useAdManager(): AdManagerApi {
  return useContext(AdManagerContext)
}

function readPrivacySignals(): PrivacySignals {
  if (typeof navigator === 'undefined') return { globalPrivacyControl: false, doNotTrack: false }
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  const dnt = nav.doNotTrack === '1' || (window as Window & { doNotTrack?: string }).doNotTrack === '1'
  return { globalPrivacyControl: nav.globalPrivacyControl === true, doNotTrack: dnt }
}

function readStoredConsent(): ConsentRecord | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY)
    if (!raw) return null
    return normalizeConsent(JSON.parse(raw))
  } catch {
    return null
  }
}

function readStoredDaily(now: Date): AdDailyState {
  const empty = createEmptyDailyState(now)
  try {
    const raw = window.localStorage.getItem(AD_DAILY_STORAGE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<AdDailyState>
    if (typeof parsed.dateKey !== 'string') return empty
    const rendered = { ...emptyRenderedCounts() }
    for (const placement of Object.keys(rendered) as RenderPlacementId[]) {
      const value = parsed.rendered?.[placement]
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        rendered[placement] = Math.floor(value)
      }
    }
    const seen = Array.isArray(parsed.seenCampaignIds)
      ? parsed.seenCampaignIds.filter((id): id is string => typeof id === 'string' && id.length <= 64).slice(0, 50)
      : []
    return rollDailyState({ dateKey: parsed.dateKey, rendered, seenCampaignIds: seen }, now)
  } catch {
    return empty
  }
}

interface AdManagerProps {
  config: AdsPublicConfig
  campaigns: SponsoredCampaign[]
  children: ReactNode
}

/**
 * Central configuration and placement runtime for SideQuest ads.
 *
 * State is intentionally held in refs for session/daily counters so that
 * recording an impression never re-renders the feed or swaps a rendered ad.
 */
export function AdManager({ config, campaigns, children }: AdManagerProps) {
  const [hydrated, setHydrated] = useState(false)
  const [consentRecord, setConsentRecord] = useState<ConsentRecord | null>(null)
  const [privacySignals, setPrivacySignals] = useState<PrivacySignals>({
    globalPrivacyControl: false,
    doNotTrack: false,
  })

  const sessionRef = useRef<AdSessionState | null>(null)
  const dailyRef = useRef<AdDailyState | null>(null)
  const renderedKeysRef = useRef<Set<string>>(new Set())
  const viewedKeysRef = useRef<Set<string>>(new Set())
  const failedKeysRef = useRef<Set<string>>(new Set())

  if (sessionRef.current === null) sessionRef.current = createSessionState()
  if (dailyRef.current === null) dailyRef.current = createEmptyDailyState(new Date())

  useEffect(() => {
    const now = new Date()
    setPrivacySignals(readPrivacySignals())
    setConsentRecord(readStoredConsent())
    dailyRef.current = readStoredDaily(now)
    setHydrated(true)
  }, [])

  const consent: EffectiveConsent = useMemo(
    () => (hydrated ? effectiveConsent(consentRecord, privacySignals) : 'undecided'),
    [hydrated, consentRecord, privacySignals],
  )

  const adsAllowed = hydrated && config.enabled && canServeAds(config, consent)

  const persistDaily = useCallback(
    (next: AdDailyState, currentConsent: EffectiveConsent) => {
      if (!canStoreAdPreferences(currentConsent)) return
      try {
        window.localStorage.setItem(AD_DAILY_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Storage can be blocked (private mode, quota); ads still work in memory.
      }
    },
    [],
  )

  const track = useCallback(
    (event: Omit<AdEventPayload, 'viewport'>) => {
      if (!adsAllowed) return
      trackAdEvent({ ...event, viewport: getViewportBucket() })
    },
    [adsAllowed],
  )

  const setConsent = useCallback(
    (choice: ConsentChoice) => {
      const now = new Date()
      const record = createConsentRecord(choice, now)
      setConsentRecord(record)
      try {
        window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record))
        if (choice !== 'contextual_ok') {
          window.localStorage.removeItem(AD_DAILY_STORAGE_KEY)
        }
      } catch {
        // If storage is unavailable the choice still applies for this session.
      }
      if (choice !== 'contextual_ok') {
        dailyRef.current = createEmptyDailyState(now)
        sessionRef.current = createSessionState()
        renderedKeysRef.current = new Set()
        viewedKeysRef.current = new Set()
      }
    },
    [],
  )

  const clearAdData = useCallback(() => {
    try {
      window.localStorage.removeItem(AD_DAILY_STORAGE_KEY)
      window.localStorage.removeItem(CONSENT_STORAGE_KEY)
    } catch {
      // ignore
    }
    setConsentRecord(null)
    dailyRef.current = createEmptyDailyState(new Date())
    sessionRef.current = createSessionState()
    renderedKeysRef.current = new Set()
    viewedKeysRef.current = new Set()
    failedKeysRef.current = new Set()
  }, [])

  const resolveSlotFor = useCallback(
    (
      placement: RenderPlacementId,
      surface: AppSurface,
      slotIndex: number,
      organicCount = 0,
    ): SponsoredCampaign | null => {
      if (!hydrated || !adsAllowed) return null
      const session = sessionRef.current
      const daily = dailyRef.current
      if (!session || !daily) return null

      const now = new Date()
      const resolution = resolveSlot({
        surface,
        config,
        consent,
        campaigns,
        placement,
        slotIndex,
        organicCount,
        now,
        session,
        daily,
      })
      if (resolution.status !== 'ready') return null

      if (!resolution.alreadyAssigned) {
        assignSlot(session, placement, slotIndex, resolution.campaign.id, now)
        track({
          type: 'ad_requested',
          placement,
          campaignId: resolution.campaign.id,
          sponsor: resolution.campaign.sponsor.name,
          provider: config.provider.id,
        })
      }
      return resolution.campaign
    },
    [adsAllowed, campaigns, config, consent, hydrated, track],
  )

  const markRendered = useCallback(
    (placement: RenderPlacementId, slotIndex: number, campaign: SponsoredCampaign) => {
      const key = `${placement}:${slotIndex}`
      if (renderedKeysRef.current.has(key)) return
      renderedKeysRef.current.add(key)
      const session = sessionRef.current
      const daily = dailyRef.current
      if (!session || !daily) return
      const nextDaily = recordAdRendered(session, daily, placement, campaign.id, new Date())
      dailyRef.current = nextDaily
      persistDaily(nextDaily, consent)
      track({
        type: 'ad_rendered',
        placement,
        campaignId: campaign.id,
        sponsor: campaign.sponsor.name,
        provider: config.provider.id,
      })
    },
    [config.provider.id, consent, persistDaily, track],
  )

  const markViewed = useCallback(
    (placement: RenderPlacementId, slotIndex: number, campaign: SponsoredCampaign) => {
      const key = `${placement}:${slotIndex}`
      if (viewedKeysRef.current.has(key)) return
      viewedKeysRef.current.add(key)
      track({
        type: 'ad_viewed',
        placement,
        campaignId: campaign.id,
        sponsor: campaign.sponsor.name,
        provider: config.provider.id,
      })
    },
    [config.provider.id, track],
  )

  const markFailed = useCallback(
    (
      placement: RenderPlacementId,
      slotIndex: number,
      campaign: SponsoredCampaign | null,
      reason: string,
    ) => {
      const key = `${placement}:${slotIndex}`
      if (failedKeysRef.current.has(key)) return
      failedKeysRef.current.add(key)
      if (sessionRef.current) recordSlotFailure(sessionRef.current, placement, slotIndex)
      renderedKeysRef.current.delete(key)
      track({
        type: campaign ? 'ad_failed' : 'ad_unavailable',
        placement,
        campaignId: campaign?.id,
        sponsor: campaign?.sponsor.name,
        provider: config.provider.id,
        reason: reason.slice(0, 40),
      })
    },
    [config.provider.id, track],
  )

  const trackClick = useCallback(
    (placement: RenderPlacementId, campaign: SponsoredCampaign) => {
      // Clicking never changes frequency or caps.
      track({
        type: 'ad_clicked',
        placement,
        campaignId: campaign.id,
        sponsor: campaign.sponsor.name,
        provider: config.provider.id,
      })
    },
    [config.provider.id, track],
  )

  const value = useMemo<AdManagerApi>(
    () => ({
      config,
      hydrated,
      consent,
      consentRecord,
      privacySignal: consent === 'privacy_signal',
      adsAllowed,
      setConsent,
      clearAdData,
      resolveSlot: resolveSlotFor,
      markRendered,
      markViewed,
      markFailed,
      trackClick,
    }),
    [
      adsAllowed,
      clearAdData,
      config,
      consent,
      consentRecord,
      hydrated,
      markFailed,
      markRendered,
      markViewed,
      resolveSlotFor,
      setConsent,
      trackClick,
    ],
  )

  return <AdManagerContext.Provider value={value}>{children}</AdManagerContext.Provider>
}
