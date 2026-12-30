import {
  CAMPAIGN_STATUSES,
  RENDER_PLACEMENTS,
  type CampaignStatus,
  type RenderPlacementId,
  type SponsoredCampaign,
  type SponsoredCollectionDetails,
} from './types'

const MAX_URL_LENGTH = 2048
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/

export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, '')
}

/**
 * Only https URLs on an allow-listed host are usable destinations. This blocks
 * javascript:/data: URLs, credential-smuggled URLs and arbitrary redirectors,
 * which is what prevents an ad config from becoming an open redirect.
 */
export function isSafeDestination(raw: string, allowedHosts: readonly string[]): boolean {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_URL_LENGTH) return false

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }

  if (url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  if (url.port && url.port !== '443') return false

  const host = normalizeHost(url.hostname)
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false
  }
  if (IPV4.test(host) || host.includes(':') || host.startsWith('[')) return false

  const hosts = new Set(allowedHosts.map(normalizeHost).filter(Boolean))
  if (hosts.has(host)) return true

  // Wildcard entries like `*.example.com` match exactly one extra label down.
  const labels = host.split('.')
  if (labels.length >= 3) {
    const candidate = `*.${labels.slice(1).join('.')}`
    if (hosts.has(candidate)) return true
  }
  return false
}

export function parseAllowedHosts(raw: string | undefined): string[] {
  if (!raw) return []
  const hosts = raw
    .split(',')
    .map(normalizeHost)
    .filter((host) => host.length > 0 && !/[\s/]/.test(host.replace(/^\*\./, '')))
    .filter((host) => host === host.replace(/^https?:\/\//, ''))
  return Array.from(new Set(hosts))
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > max) return null
  return trimmed
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return undefined
  return text(value, max)
}

function parseCollection(value: unknown): SponsoredCollectionDetails | null | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const name = text(raw.name, 60)
  const summary = text(raw.summary, 160)
  if (!name || !summary) return null
  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 4) return null
  const items: string[] = []
  for (const item of raw.items) {
    const parsed = text(item, 80)
    if (!parsed) return null
    items.push(parsed)
  }
  return { name, summary, items }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/**
 * Parses the admin-managed campaign list from configuration. Invalid entries
 * are rejected with a diagnostic message and never partially accepted.
 */
export function parseCampaigns(raw: string | undefined): {
  campaigns: SponsoredCampaign[]
  issues: string[]
} {
  const issues: string[] = []
  if (!raw || raw.trim() === '') return { campaigns: [], issues }

  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    issues.push('ADS_CAMPAIGNS_JSON is not valid JSON.')
    return { campaigns: [], issues }
  }
  if (!Array.isArray(data)) {
    issues.push('ADS_CAMPAIGNS_JSON must be a JSON array.')
    return { campaigns: [], issues }
  }

  const campaigns: SponsoredCampaign[] = []
  const seenIds = new Set<string>()

  data.forEach((entry, index) => {
    const label = `campaign[${index}]`
    const record = asRecord(entry)
    if (!record) {
      issues.push(`${label}: expected an object.`)
      return
    }

    const id = text(record.id, 64)
    if (!id || !/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
      issues.push(`${label}: id must be a short slug.`)
      return
    }
    if (seenIds.has(id)) {
      issues.push(`${label}: duplicate id "${id}".`)
      return
    }

    const placement = record.placement
    if (typeof placement !== 'string' || !RENDER_PLACEMENTS.includes(placement as RenderPlacementId)) {
      issues.push(`${label}: placement must be one of ${RENDER_PLACEMENTS.join(', ')}.`)
      return
    }

    const status = record.status
    if (typeof status !== 'string' || !CAMPAIGN_STATUSES.includes(status as CampaignStatus)) {
      issues.push(`${label}: unknown status.`)
      return
    }

    const sponsorRecord = asRecord(record.sponsor)
    const sponsorName = sponsorRecord ? text(sponsorRecord.name, 60) : null
    if (!sponsorRecord || !sponsorName) {
      issues.push(`${label}: sponsor.name is required.`)
      return
    }

    const title = text(record.title, 80)
    const premise = text(record.premise, 140)
    const destinationUrl = text(record.destinationUrl, MAX_URL_LENGTH)
    const ctaLabel = optionalText(record.ctaLabel, 24)
    if (!title || !premise || !destinationUrl) {
      issues.push(`${label}: title, premise and destinationUrl are required.`)
      return
    }
    if (ctaLabel === null) {
      issues.push(`${label}: ctaLabel is too long.`)
      return
    }

    if (!isDate(record.startsAt) || !isDate(record.endsAt)) {
      issues.push(`${label}: startsAt and endsAt must be ISO dates.`)
      return
    }
    if (Date.parse(record.endsAt) <= Date.parse(record.startsAt)) {
      issues.push(`${label}: endsAt must be after startsAt.`)
      return
    }

    const collection = parseCollection(record.collection)
    if (collection === null) {
      issues.push(`${label}: collection needs a name, summary and 1-4 items.`)
      return
    }
    if (placement === 'quest_feed_collection' && !collection) {
      issues.push(`${label}: collection placement requires collection details.`)
      return
    }

    seenIds.add(id)
    campaigns.push({
      id,
      placement: placement as RenderPlacementId,
      status: status as CampaignStatus,
      sponsor: { name: sponsorName, verified: sponsorRecord.verified === true },
      title,
      premise,
      ctaLabel: ctaLabel ?? 'Open',
      destinationUrl,
      startsAt: new Date(record.startsAt).toISOString(),
      endsAt: new Date(record.endsAt).toISOString(),
      priority: typeof record.priority === 'number' && Number.isFinite(record.priority) ? record.priority : 0,
      ...(collection ? { collection } : {}),
    })
  })

  return { campaigns, issues }
}

export type CampaignRejection =
  | 'placement_mismatch'
  | 'status_not_approved'
  | 'sponsor_unverified'
  | 'not_started'
  | 'expired'
  | 'unsafe_destination'
  | 'missing_collection'

/** Explains why a campaign cannot serve right now, or null when it can. */
export function campaignRejection(
  campaign: SponsoredCampaign,
  context: { placement: RenderPlacementId; now: Date; allowedHosts: readonly string[] },
): CampaignRejection | null {
  if (campaign.placement !== context.placement) return 'placement_mismatch'
  if (campaign.status !== 'approved') return 'status_not_approved'
  if (!campaign.sponsor.verified) return 'sponsor_unverified'
  const now = context.now.getTime()
  if (now < Date.parse(campaign.startsAt)) return 'not_started'
  if (now >= Date.parse(campaign.endsAt)) return 'expired'
  if (campaign.placement === 'quest_feed_collection' && !campaign.collection) return 'missing_collection'
  if (!isSafeDestination(campaign.destinationUrl, context.allowedHosts)) return 'unsafe_destination'
  return null
}

export function isCampaignDeliverable(
  campaign: SponsoredCampaign,
  context: { placement: RenderPlacementId; now: Date; allowedHosts: readonly string[] },
): boolean {
  return campaignRejection(campaign, context) === null
}

/** Deliverable campaigns for a placement, highest priority first, stable by id. */
export function deliverableCampaigns(
  campaigns: readonly SponsoredCampaign[],
  context: { placement: RenderPlacementId; now: Date; allowedHosts: readonly string[] },
): SponsoredCampaign[] {
  return campaigns
    .filter((campaign) => isCampaignDeliverable(campaign, context))
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
}
