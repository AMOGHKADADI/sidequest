import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  campaignRejection,
  isSafeDestination,
  parseAllowedHosts,
  parseCampaigns,
} from '../lib/ads/campaigns'
import { getAdsServerContext, getPublicAdsConfig } from '../lib/ads/config'
import {
  canServeAds,
  effectiveConsent,
  normalizeConsent,
  type ConsentRecord,
} from '../lib/ads/consent'
import { normalizeAdEvent, normalizeAdEventBatch } from '../lib/ads/events'
import {
  assignSlot,
  createEmptyDailyState,
  createSessionState,
  effectiveEveryN,
  recordAdRendered,
  recordSlotFailure,
  resolveSlot,
  type AdDailyState,
  type AdSessionState,
} from '../lib/ads/selection'
import type { AdsPublicConfig, SponsoredCampaign } from '../lib/ads/types'

const NOW = new Date('2026-12-30T10:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

function makeCampaign(overrides: Partial<SponsoredCampaign> = {}): SponsoredCampaign {
  return {
    id: 'camp-a',
    placement: 'quest_feed_card',
    status: 'approved',
    sponsor: { name: 'Acme Test Sponsor', verified: true },
    title: 'Test sponsored card',
    premise: 'A fixture used only by the test suite.',
    ctaLabel: 'Open',
    destinationUrl: 'https://sponsor.example/quest',
    startsAt: new Date(NOW.getTime() - DAY).toISOString(),
    endsAt: new Date(NOW.getTime() + 10 * DAY).toISOString(),
    priority: 0,
    ...overrides,
  }
}

function makeCollection(overrides: Partial<SponsoredCampaign> = {}): SponsoredCampaign {
  return makeCampaign({
    id: 'camp-collection',
    placement: 'quest_feed_collection',
    title: 'Test collection',
    priority: 5,
    collection: {
      name: 'Test collection',
      summary: 'Fixture collection summary.',
      items: ['item one', 'item two'],
    },
    ...overrides,
  })
}

function makeConfig(overrides: Partial<AdsPublicConfig> = {}): AdsPublicConfig {
  const base = getPublicAdsConfig({})
  return {
    ...base,
    enabled: true,
    provider: { id: 'house', label: 'house', contextual: true, personalised: false, rewarded: false },
    allowedHosts: ['sponsor.example'],
    placements: {
      quest_feed_card: { ...base.placements.quest_feed_card, enabled: true },
      quest_feed_collection: { ...base.placements.quest_feed_collection, enabled: true },
    },
    ...overrides,
  }
}

interface ResolveOverrides {
  config?: Partial<AdsPublicConfig>
  consent?: Parameters<typeof resolveSlot>[0]['consent']
  campaigns?: SponsoredCampaign[]
  placement?: Parameters<typeof resolveSlot>[0]['placement']
  surface?: Parameters<typeof resolveSlot>[0]['surface']
  slotIndex?: number
  organicCount?: number
  now?: Date
  session?: AdSessionState
  daily?: AdDailyState
}

function resolve(overrides: ResolveOverrides = {}) {
  return resolveSlot({
    surface: overrides.surface ?? 'quests_feed',
    config: makeConfig(overrides.config),
    consent: overrides.consent ?? 'contextual_ok',
    campaigns: overrides.campaigns ?? [makeCampaign()],
    placement: overrides.placement ?? 'quest_feed_card',
    slotIndex: overrides.slotIndex ?? 1,
    organicCount: overrides.organicCount ?? 10,
    now: overrides.now ?? NOW,
    session: overrides.session ?? createSessionState(),
    daily: overrides.daily ?? createEmptyDailyState(overrides.now ?? NOW),
  })
}

describe('campaign URL safety', () => {
  const hosts = ['sponsor.example', '*.partner.example']

  it('accepts https URLs on allow-listed hosts and single-label wildcards', () => {
    assert.equal(isSafeDestination('https://sponsor.example/quest', hosts), true)
    assert.equal(isSafeDestination('https://go.partner.example/quest?a=1', hosts), true)
    assert.equal(isSafeDestination('https://SPONSOR.EXAMPLE./quest', hosts), true)
  })

  it('rejects unsafe protocols, credentials, ports and look-alike hosts', () => {
    assert.equal(isSafeDestination('http://sponsor.example/quest', hosts), false)
    assert.equal(isSafeDestination('javascript:alert(1)', hosts), false)
    assert.equal(isSafeDestination('data:text/html,hi', hosts), false)
    assert.equal(isSafeDestination('https://user:pass@sponsor.example/quest', hosts), false)
    assert.equal(isSafeDestination('https://sponsor.example:8443/quest', hosts), false)
    assert.equal(isSafeDestination('https://evil-sponsor.example/quest', hosts), false)
    assert.equal(isSafeDestination('https://sponsor.example.evil.test/quest', hosts), false)
    assert.equal(isSafeDestination('https://a.b.partner.example/quest', hosts), false)
    assert.equal(isSafeDestination('https://127.0.0.1/quest', hosts), false)
    assert.equal(isSafeDestination('https://localhost/quest', hosts), false)
    assert.equal(isSafeDestination('not a url', hosts), false)
    assert.equal(isSafeDestination('https://sponsor.example/quest', []), false)
  })

  it('parses allowed hosts defensively', () => {
    assert.deepEqual(parseAllowedHosts(' Sponsor.Example , *.partner.example , bad/host '), [
      'sponsor.example',
      '*.partner.example',
    ])
    assert.deepEqual(parseAllowedHosts(undefined), [])
  })
})

describe('campaign parsing', () => {
  it('returns no campaigns and no issues for missing configuration', () => {
    assert.deepEqual(parseCampaigns(undefined), { campaigns: [], issues: [] })
    assert.deepEqual(parseCampaigns('   '), { campaigns: [], issues: [] })
  })

  it('reports invalid JSON and non-array payloads', () => {
    assert.equal(parseCampaigns('{nope').issues.length, 1)
    assert.equal(parseCampaigns('{"id":"x"}').issues[0].includes('array'), true)
  })

  it('accepts a valid campaign and drops unknown fields', () => {
    const raw = JSON.stringify([
      {
        ...makeCampaign(),
        internalNotes: 'should be stripped',
        targeting: { mood: 'low' },
      },
    ])
    const { campaigns, issues } = parseCampaigns(raw)
    assert.deepEqual(issues, [])
    assert.equal(campaigns.length, 1)
    assert.equal(campaigns[0].ctaLabel, 'Open')
    assert.equal((campaigns[0] as unknown as Record<string, unknown>).internalNotes, undefined)
    assert.equal((campaigns[0] as unknown as Record<string, unknown>).targeting, undefined)
  })

  it('rejects malformed, duplicate, unverified-shape and date-invalid entries', () => {
    const valid = makeCampaign()
    const raw = JSON.stringify([
      { ...valid, id: 'ok', sponsor: { name: 'Verified Co', verified: false } },
      { ...valid, id: 'Bad Id!' },
      { ...valid, id: 'ok' },
      { ...valid, id: 'bad-placement', placement: 'notes_inline' },
      { ...valid, id: 'bad-status', status: 'live' },
      { ...valid, id: 'no-sponsor', sponsor: undefined },
      { ...valid, id: 'backwards-dates', startsAt: valid.endsAt, endsAt: valid.startsAt },
      { ...valid, id: 'too-long-title', title: 'x'.repeat(200) },
      { ...valid, id: 'collection-missing', placement: 'quest_feed_collection' },
      { ...valid, id: 'collection-bad-items', placement: 'quest_feed_collection', collection: { name: 'n', summary: 's', items: [] } },
      makeCollection({ id: 'ok-collection' }),
    ])
    const { campaigns, issues } = parseCampaigns(raw)
    assert.deepEqual(
      campaigns.map((campaign) => campaign.id),
      ['ok', 'ok-collection'],
    )
    assert.equal(campaigns[0].sponsor.verified, false)
    assert.equal(issues.length, 9)
  })
})

describe('campaign eligibility', () => {
  const context = { placement: 'quest_feed_card' as const, now: NOW, allowedHosts: ['sponsor.example'] }

  it('only serves approved, verified, active campaigns on safe destinations', () => {
    assert.equal(campaignRejection(makeCampaign(), context), null)
    for (const status of ['draft', 'pending_review', 'rejected', 'paused', 'expired'] as const) {
      assert.equal(campaignRejection(makeCampaign({ status }), context), 'status_not_approved')
    }
    assert.equal(
      campaignRejection(makeCampaign({ sponsor: { name: 'X', verified: false } }), context),
      'sponsor_unverified',
    )
    assert.equal(
      campaignRejection(makeCampaign({ startsAt: new Date(NOW.getTime() + DAY).toISOString() }), context),
      'not_started',
    )
    assert.equal(
      campaignRejection(makeCampaign({ endsAt: new Date(NOW.getTime()).toISOString() }), context),
      'expired',
    )
    assert.equal(
      campaignRejection(makeCampaign({ destinationUrl: 'https://evil.test/x' }), context),
      'unsafe_destination',
    )
    assert.equal(campaignRejection(makeCollection(), context), 'placement_mismatch')
  })
})

describe('consent', () => {
  const record: ConsentRecord = { version: 1, choice: 'contextual_ok', updatedAt: NOW.toISOString() }
  const noSignals = { globalPrivacyControl: false, doNotTrack: false }

  it('normalizes only valid persisted records', () => {
    assert.deepEqual(normalizeConsent(record), record)
    assert.equal(normalizeConsent({ ...record, version: 2 }), null)
    assert.equal(normalizeConsent({ ...record, choice: 'personalised' }), null)
    assert.equal(normalizeConsent({ ...record, updatedAt: 'yesterday' }), null)
    assert.equal(normalizeConsent(null), null)
  })

  it('never overrides GPC or DNT', () => {
    assert.equal(effectiveConsent(record, { globalPrivacyControl: true, doNotTrack: false }), 'privacy_signal')
    assert.equal(effectiveConsent(record, { globalPrivacyControl: false, doNotTrack: true }), 'privacy_signal')
    assert.equal(effectiveConsent(record, noSignals), 'contextual_ok')
    assert.equal(effectiveConsent(null, noSignals), 'undecided')
  })

  it('gates serving on consent and the global switch', () => {
    const enabled = { enabled: true, consentRequired: true }
    assert.equal(canServeAds(enabled, 'contextual_ok'), true)
    assert.equal(canServeAds(enabled, 'undecided'), false)
    assert.equal(canServeAds(enabled, 'essential_only'), false)
    assert.equal(canServeAds(enabled, 'privacy_signal'), false)
    assert.equal(canServeAds({ enabled: false, consentRequired: true }, 'contextual_ok'), false)
    assert.equal(canServeAds({ enabled: true, consentRequired: false }, 'undecided'), true)
    assert.equal(canServeAds({ enabled: true, consentRequired: false }, 'essential_only'), false)
  })
})

describe('slot selection', () => {
  it('fails closed unless switch, placement, consent and surface all allow it', () => {
    assert.deepEqual(resolve({ config: { enabled: false } }), { status: 'empty', reason: 'global_disabled' })
    assert.deepEqual(
      resolve({
        config: {
          placements: {
            ...makeConfig().placements,
            quest_feed_card: { ...makeConfig().placements.quest_feed_card, enabled: false },
          },
        },
      }),
      { status: 'empty', reason: 'placement_disabled' },
    )
    for (const consent of ['undecided', 'essential_only', 'privacy_signal'] as const) {
      assert.deepEqual(resolve({ consent }), { status: 'empty', reason: 'consent' })
    }
  })

  it('blocks every protected surface and every surface not explicitly allowed', () => {
    for (const surface of [
      'home',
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
      'quests_discovery',
    ] as const) {
      assert.deepEqual(resolve({ surface }), { status: 'empty', reason: 'surface_not_allowed' }, surface)
    }
    assert.equal(resolve({ surface: 'quests_feed' }).status, 'ready')
  })

  it('places the first card only after N organic quests and enforces the spacing floor', () => {
    assert.deepEqual(resolve({ organicCount: 9 }), { status: 'empty', reason: 'not_enough_organic' })

    const config = makeConfig()
    config.placements.quest_feed_card.everyNOrganicCards = 2
    config.placements.quest_feed_card.minSpacingOrganicCards = 10
    assert.equal(effectiveEveryN(config, 'quest_feed_card'), 10)
    assert.equal(resolve({ config, organicCount: 9 }).status, 'empty')
    assert.equal(resolve({ config, organicCount: 10 }).status, 'ready')

    const first = resolve({ organicCount: 10 })
    assert.equal(first.status, 'ready')
    if (first.status === 'ready') assert.equal(first.insertAtIndex, 10)

    assert.deepEqual(resolve({ slotIndex: 2, organicCount: 10 }), {
      status: 'empty',
      reason: 'not_enough_organic',
    })
    const second = resolve({ slotIndex: 2, organicCount: 20 })
    if (second.status === 'ready') assert.equal(second.insertAtIndex, 20)
  })

  it('keeps the assigned campaign stable and never duplicates it into another slot', () => {
    const session = createSessionState()
    const campaigns = [makeCampaign(), makeCampaign({ id: 'camp-b' })]
    const first = resolve({ slotIndex: 1, organicCount: 10, session, campaigns })
    assert.equal(first.status, 'ready')
    if (first.status !== 'ready') return
    assert.equal(first.alreadyAssigned, false)
    assignSlot(session, 'quest_feed_card', 1, first.campaign.id, NOW)

    const again = resolve({ slotIndex: 1, organicCount: 10, session, campaigns })
    assert.equal(again.status, 'ready')
    if (again.status === 'ready') {
      assert.equal(again.campaign.id, 'camp-a')
      assert.equal(again.alreadyAssigned, true)
    }

    const second = resolve({ slotIndex: 2, organicCount: 20, session, campaigns })
    assert.equal(second.status, 'ready')
    if (second.status === 'ready') assert.equal(second.campaign.id, 'camp-b')
  })

  it('enforces the per-session cap', () => {
    const session = createSessionState()
    const campaigns = [
      makeCampaign({ id: 'camp-a', priority: 3 }),
      makeCampaign({ id: 'camp-b', priority: 2 }),
      makeCampaign({ id: 'camp-c', priority: 1 }),
    ]
    assignSlot(session, 'quest_feed_card', 1, 'camp-a', NOW)
    assignSlot(session, 'quest_feed_card', 2, 'camp-b', NOW)
    assert.deepEqual(resolve({ slotIndex: 3, organicCount: 30, session, campaigns }), {
      status: 'empty',
      reason: 'session_cap',
    })
  })

  it('suppresses repeats within a session and on the same day', () => {
    const session = createSessionState()
    session.seenCampaignIds.push('camp-a')
    const campaigns = [makeCampaign({ id: 'camp-a', priority: 5 }), makeCampaign({ id: 'camp-b' })]
    const choice = resolve({ session, campaigns })
    assert.equal(choice.status, 'ready')
    if (choice.status === 'ready') assert.equal(choice.campaign.id, 'camp-b')

    const daily = createEmptyDailyState(NOW)
    daily.seenCampaignIds.push('camp-a')
    const dailyChoice = resolve({ daily, campaigns })
    if (dailyChoice.status === 'ready') assert.equal(dailyChoice.campaign.id, 'camp-b')
  })

  it('enforces the daily cap and rolls over stale daily state', () => {
    const daily = createEmptyDailyState(NOW)
    daily.rendered.quest_feed_card = 3
    assert.deepEqual(resolve({ daily }), { status: 'empty', reason: 'daily_cap' })

    const yesterday: AdDailyState = {
      dateKey: '2026-12-29',
      rendered: { quest_feed_card: 99, quest_feed_collection: 99 },
      seenCampaignIds: ['camp-a'],
    }
    const rolled = resolve({ daily: yesterday })
    assert.equal(rolled.status, 'ready')
  })

  it('records renders idempotently by caller and drops campaigns that stop being deliverable', () => {
    const session = createSessionState()
    const daily = createEmptyDailyState(NOW)
    const campaign = makeCampaign()
    assignSlot(session, 'quest_feed_card', 1, campaign.id, NOW)
    const nextDaily = recordAdRendered(session, daily, 'quest_feed_card', campaign.id, NOW)
    assert.equal(session.rendered.quest_feed_card, 1)
    assert.equal(nextDaily.rendered.quest_feed_card, 1)
    assert.deepEqual(nextDaily.seenCampaignIds, ['camp-a'])

    const expired = resolve({
      session,
      now: new Date(NOW.getTime() + 40 * DAY),
      daily: createEmptyDailyState(new Date(NOW.getTime() + 40 * DAY)),
    })
    assert.deepEqual(expired, { status: 'empty', reason: 'campaign_unavailable' })
  })

  it('never retries a failed slot automatically', () => {
    const session = createSessionState()
    assignSlot(session, 'quest_feed_card', 1, 'camp-a', NOW)
    recordSlotFailure(session, 'quest_feed_card', 1)
    assert.deepEqual(resolve({ session }), { status: 'empty', reason: 'slot_failed' })
  })

  it('returns no_eligible_campaign when only unverified or non-approved campaigns exist', () => {
    const campaigns = [
      makeCampaign({ id: 'unverified', sponsor: { name: 'No', verified: false } }),
      makeCampaign({ id: 'paused', status: 'paused' }),
    ]
    assert.deepEqual(resolve({ campaigns }), { status: 'empty', reason: 'no_eligible_campaign' })
  })

  it('serves the sponsored collection only on the discovery surface, once per session', () => {
    const campaigns = [makeCampaign(), makeCollection()]
    const session = createSessionState()
    const ready = resolve({
      placement: 'quest_feed_collection',
      surface: 'quests_discovery',
      organicCount: 0,
      campaigns,
      session,
    })
    assert.equal(ready.status, 'ready')
    if (ready.status === 'ready') assert.equal(ready.campaign.id, 'camp-collection')

    assignSlot(session, 'quest_feed_collection', 1, 'camp-collection', NOW)
    const stable = resolve({
      placement: 'quest_feed_collection',
      surface: 'quests_discovery',
      organicCount: 0,
      campaigns,
      session,
    })
    assert.equal(stable.status, 'ready')
    if (stable.status === 'ready') {
      assert.equal(stable.alreadyAssigned, true)
      assert.equal(stable.campaign.id, 'camp-collection')
    }
    assert.deepEqual(
      resolve({
        placement: 'quest_feed_collection',
        surface: 'quests_discovery',
        organicCount: 0,
        campaigns,
        session,
        slotIndex: 2,
      }),
      { status: 'empty', reason: 'session_cap' },
    )
    assert.deepEqual(
      resolve({ placement: 'quest_feed_collection', surface: 'quests_feed', organicCount: 0, campaigns: [makeCollection()] }),
      { status: 'empty', reason: 'surface_not_allowed' },
    )
  })
})

describe('ad analytics events', () => {
  it('keeps only whitelisted fields and drops anything that looks like user content', () => {
    const event = normalizeAdEvent({
      type: 'ad_viewed',
      placement: 'quest_feed_card',
      campaignId: 'camp-a',
      sponsor: 'Acme Test Sponsor',
      provider: 'house',
      viewport: 'mobile',
      note: 'private journal text',
      mood: 'low',
      userId: 'user-123',
      amountMinor: 5000,
    })
    assert.deepEqual(event, {
      type: 'ad_viewed',
      placement: 'quest_feed_card',
      campaignId: 'camp-a',
      sponsor: 'Acme Test Sponsor',
      provider: 'house',
      viewport: 'mobile',
    })
  })

  it('rejects unknown event types, placements and malformed values', () => {
    assert.equal(normalizeAdEvent({ type: 'page_view', placement: 'quest_feed_card' }), null)
    assert.equal(normalizeAdEvent({ type: 'ad_clicked', placement: 'note_inline' }), null)
    assert.equal(normalizeAdEvent({ type: 'ad_clicked', placement: 'quest_feed_card', campaignId: 'bad id!' }), null)
    assert.equal(normalizeAdEvent(null), null)
    assert.equal(normalizeAdEvent({ type: 'ad_failed', placement: 'quest_feed_card', reason: 'has spaces' }), null)
    assert.equal(normalizeAdEvent({ type: 'ad_failed', placement: 'quest_feed_card', viewport: 'watch' }), null)
    assert.equal(normalizeAdEvent({ type: 'ad_failed', placement: 'quest_feed_card', reason: 'render_error' })?.reason, 'render_error')
  })

  it('validates batches and caps their size', () => {
    const events = Array.from({ length: 40 }, () => ({ type: 'ad_rendered', placement: 'quest_feed_card' }))
    assert.equal(normalizeAdEventBatch({ events }).length, 20)
    assert.equal(normalizeAdEventBatch({ events: 'nope' }).length, 0)
    assert.equal(normalizeAdEventBatch(null).length, 0)
  })
})

describe('server configuration', () => {
  const activeCampaign = {
    ...makeCampaign(),
    startsAt: new Date(NOW.getTime() - DAY).toISOString(),
    endsAt: new Date(NOW.getTime() + 10 * DAY).toISOString(),
  }

  const env = {
    ADS_ENABLED: 'true',
    ADS_PROVIDER: 'house',
    ADS_QUEST_FEED_ENABLED: 'true',
    ADS_COLLECTION_ENABLED: 'true',
    ADS_ALLOWED_HOSTS: 'sponsor.example',
    ADS_CAMPAIGNS_JSON: JSON.stringify([
      activeCampaign,
      makeCampaign({ id: 'unverified', sponsor: { name: 'Unverified', verified: false } }),
      makeCampaign({ id: 'paused', status: 'paused' }),
      makeCampaign({ id: 'future', startsAt: new Date(NOW.getTime() + 5 * DAY).toISOString(), endsAt: new Date(NOW.getTime() + 9 * DAY).toISOString() }),
    ]),
    ADS_ADMIN_TOKEN: 'a-very-long-admin-token',
  }

  it('defaults to completely disabled with no provider', () => {
    const config = getPublicAdsConfig({})
    assert.equal(config.enabled, false)
    assert.equal(config.provider.id, 'none')
    assert.equal(config.placements.quest_feed_card.enabled, false)
    assert.equal(config.placements.quest_feed_collection.enabled, false)
    assert.equal(config.rewarded.enabled, false)
    assert.equal(config.rewarded.supported, false)
  })

  it('enables only when switch, provider, hosts and a placement flag all agree', () => {
    assert.equal(getPublicAdsConfig(env).enabled, true)
    assert.equal(getPublicAdsConfig({ ...env, ADS_ENABLED: 'false' }).enabled, false)
    assert.equal(getPublicAdsConfig({ ...env, ADS_PROVIDER: 'none' }).enabled, false)
    assert.equal(getPublicAdsConfig({ ...env, ADS_ALLOWED_HOSTS: '' }).enabled, false)
    assert.equal(
      getPublicAdsConfig({ ...env, ADS_QUEST_FEED_ENABLED: 'false', ADS_COLLECTION_ENABLED: 'false' }).enabled,
      false,
    )
    assert.equal(getPublicAdsConfig({ ...env, ADS_QUEST_FEED_ENABLED: 'false' }).enabled, true)
  })

  it('delivers only approved, verified, active, safe campaigns while enabled', () => {
    const context = getAdsServerContext(NOW, env)
    assert.equal(context.config.enabled, true)
    assert.deepEqual(
      context.campaigns.map((campaign) => campaign.id),
      ['camp-a'],
    )
    assert.equal(context.diagnostics.deliverableByPlacement.quest_feed_card, 1)
    assert.deepEqual(context.diagnostics.rejectedByPlacement.quest_feed_card, {
      sponsor_unverified: 1,
      status_not_approved: 1,
      not_started: 1,
    })
    assert.equal(context.diagnostics.adminConfigured, true)
  })

  it('sends zero campaign data to the browser while ads are off', () => {
    const context = getAdsServerContext(NOW, { ...env, ADS_ENABLED: 'false' })
    assert.equal(context.config.enabled, false)
    assert.deepEqual(context.campaigns, [])
    assert.equal(context.diagnostics.deliverableByPlacement.quest_feed_card, 1)
  })

  it('requires an admin token of meaningful length', () => {
    assert.equal(getAdsServerContext(NOW, { ...env, ADS_ADMIN_TOKEN: 'short' }).diagnostics.adminConfigured, false)
    assert.equal(getAdsServerContext(NOW, { ...env, ADS_ADMIN_TOKEN: undefined }).diagnostics.adminConfigured, false)
  })

  it('never advertises rewarded ads for a non-rewarded provider', () => {
    const config = getPublicAdsConfig({ ...env, ADS_REWARDED_ENABLED: 'true' })
    assert.equal(config.rewarded.supported, false)
    assert.equal(config.rewarded.enabled, false)
  })
})

describe('Google AdSense ownership loader', () => {
  const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8')

  it('mounts exactly one AdSense loader for the confirmed publisher ID', () => {
    const loaders = layout.match(/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-\d+/g) ?? []
    assert.deepEqual(loaders, [
      'googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5099095840765882',
    ])
  })

  it('keeps async loading and anonymous CORS on the loader', () => {
    assert.match(
      layout,
      /<script\s+async\s+src="https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-5099095840765882"\s+crossOrigin="anonymous"\s*\/>/,
    )
  })
})
