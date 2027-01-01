# SideQuest 2027 — Advertising integration

SideQuest ships with a complete advertising **architecture** that is **off by default**.
No ad network, sponsor, campaign or tracking technology is configured or bundled,
apart from the Google AdSense site-verification loader described below.
With the default environment the app renders zero sponsored placements, shows no
consent prompt and sends no ad analytics.

This document covers what exists, how to turn it on safely, and what still has to be
configured before real advertising can run.

## 1. What is implemented

| Layer | File | Responsibility |
| --- | --- | --- |
| Types & policy constants | `lib/ads/types.ts` | Placements, surfaces, protected surfaces, campaign shape, event names, cosmetic reward IDs |
| Campaign validation | `lib/ads/campaigns.ts` | Strict schema parsing, sponsor verification, date windows, https + host allow-list (open-redirect protection) |
| Configuration & provider adapter | `lib/ads/config.ts` (pure) + `lib/ads/config.server.ts` | Env-driven flags, caps, provider registry, server diagnostics, "all gates must agree" switch |
| Consent | `lib/ads/consent.ts` | Consent record validation, GPC/DNT handling, storage rules |
| Selection engine | `lib/ads/selection.ts` | Pure slot resolution: surface protection, spacing, session/day caps, repeat suppression, stable per-session assignment, failure latch |
| Ad runtime | `components/ads/ad-manager.tsx` | Client context, session/day state, consent hydration, event dispatch, fail-closed default |
| Slot API | `components/ads/ad-slot.tsx` | The only supported way to mount a placement; returns `null` unless every gate passes |
| Error containment | `components/ads/ad-error-boundary.tsx`, `ad-fallback.tsx` | Isolate render failures; collapse gracefully with no blank box |
| Creatives | `components/ads/sponsored-quest-card.tsx`, `sponsored-collection.tsx` | Clearly labelled sponsored units with sponsor name and external-link affordance |
| Consent UI | `components/ads/ad-consent-manager.tsx` | Shown only when advertising is enabled and the user has not decided |
| Ad preferences | `components/ads/ad-settings.tsx` | Lives inside Settings; opt in/out, withdraw, clear local ad data |
| Analytics | `lib/ads/analytics.client.ts`, `lib/ads/events.ts`, `lib/ads/events.server.ts`, `app/api/ads/events/route.ts` | Whitelisted, first-party event endpoint; no-op sink by default |
| Rewarded contract | `lib/ads/rewarded.ts`, `app/api/ads/rewarded/verify/route.ts` | Adapter interface + dormant verification endpoint that fails closed (503) |
| Internal diagnostics | `app/admin/ads/page.tsx`, `actions.ts`, `admin-auth.ts` | Token-gated, read-only configuration diagnostics; no fabricated metrics |
| Tests | `tests/ads.test.ts`, `tests/plan.test.ts` | 31 ad tests covering URL safety, parsing, eligibility, consent, caps, spacing, suppression, events, config + 12 plan tests covering onboarding, daily quest generation and progress metrics |

### Placements

| Placement | Surface | Default | Rules |
| --- | --- | --- | --- |
| `quest_feed_card` | `quests_feed` | off | One card after every N organic quests (default 10), default max 2 per session, 3 per day, repeat suppressed, never the same campaign twice |
| `quest_feed_collection` | `quests_discovery` | off | Separate labelled module at the end of the feed, default max 1 per session, 1 per day |
| `rewarded_cosmetic` | — | unavailable | Adapter interface only. No provider supports it, so no UI is rendered and `/api/ads/rewarded/verify` returns 503 |

### Protected surfaces (hard-blocked in the selection layer)

`home`, `create_sheet`, `recap`, `share_preview`, `profile`, `focus_timer`,
`note_editor`, `money`, `mood_checkin`, `settings`, `consent`, `auth`, `dialog`,
`admin`. Even if a component mistakenly mounts an `AdSlot` on one of these,
`resolveSlot` returns `surface_not_allowed`. The Home task list, focus mode,
notes, money, mood, recap/share export, dialogs and settings never receive ads.

### Privacy rules enforced in code

- No targeting inputs exist. The house provider is contextual-only; personalised
  advertising is not implemented and is reported as an unsupported capability.
- Notes, money entries, mood, goals and quest content are never passed to any ad
  component, analytics payload, or endpoint.
- Ad event payloads are rebuilt from a whitelist (`type`, `placement`,
  `campaignId`, `sponsor`, `provider`, `reason`, `viewport`). Extra keys are
  dropped; malformed optional fields reject the whole event.
- Ads do not render before explicit contextual consent (while
  `ADS_CONSENT_REQUIRED=true`, the default) and never when Global Privacy Control
  or Do Not Track is present.
- "Essential only" clears the coarse daily cap key and keeps all ad counters in
  memory for the session only.
- Clicking an ad never changes frequency or caps.

## 2. Turning advertising on (all gates must agree)

Ads render only when **all** of the following are true:

1. `ADS_ENABLED=true` — global emergency/kill switch.
2. `ADS_PROVIDER=house` (or another registered adapter) **and** the provider is
   configured (for `house`: `ADS_ALLOWED_HOSTS` is non-empty).
3. At least one placement flag is `true`: `ADS_QUEST_FEED_ENABLED` and/or
   `ADS_COLLECTION_ENABLED`.
4. `ADS_CAMPAIGNS_JSON` contains at least one campaign that is `approved`, has a
   `verified` sponsor, is inside its `startsAt`/`endsAt` window, and points at an
   allow-listed https host.
5. The user taps **allow contextual ads** in the consent prompt (or in
   Settings → Ad preferences).

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADS_ENABLED` | `false` | Global kill switch. `false` also makes `/api/ads/events` a no-op and sends no campaign data to the browser |
| `ADS_PROVIDER` | `none` | `none` or `house`. Additional adapters register in `lib/ads/config.ts` |
| `ADS_QUEST_FEED_ENABLED` | `false` | Enable the in-feed sponsored card placement |
| `ADS_COLLECTION_ENABLED` | `false` | Enable the sponsored collection module |
| `ADS_REWARDED_ENABLED` | `false` | Only has effect if a provider adapter declares rewarded support (none does) |
| `ADS_FEED_EVERY_N` | `10` | Organic cards between sponsored cards (clamped 3–50); also the spacing floor |
| `ADS_FEED_MAX_PER_SESSION` | `2` | Sponsored feed cards per visit |
| `ADS_FEED_MAX_PER_DAY` | `3` | Coarse per-day cap (stored only with consent) |
| `ADS_COLLECTION_MAX_PER_SESSION` | `1` | Collections per visit |
| `ADS_COLLECTION_MAX_PER_DAY` | `1` | Collections per day |
| `ADS_ALLOWED_HOSTS` | empty | Comma-separated https hosts for campaign destinations, e.g. `sponsor.example,*.partner.example` (`*` matches exactly one extra label) |
| `ADS_CAMPAIGNS_JSON` | empty | JSON array of directly sold campaigns (see below) |
| `ADS_CONSENT_REQUIRED` | `true` | Keep `true` for production. Only set `false` with legal sign-off for a jurisdiction where contextual ads need no consent |
| `ADS_EVENT_LOG` | unset | `1` prints accepted ad events to the server log for integration checks |
| `ADS_ADMIN_TOKEN` | unset | ≥16 characters. Enables the read-only `/admin/ads` diagnostics page; unset keeps it unavailable |

### Campaign configuration (`ADS_CAMPAIGNS_JSON`)

Only these fields are accepted. Unknown keys (targeting, notes, etc.) are
dropped during parsing. All sponsors must be verified out of band before you set
`"verified": true`.

The example below is a **template with a placeholder sponsor and `.example` host** —
it is not a real sponsor. Replace every field with a verified sponsor's details.

```json
[
  {
    "id": "sponsor-slug-2027-q1",
    "placement": "quest_feed_card",
    "status": "approved",
    "sponsor": { "name": "Sponsor display name", "verified": true },
    "title": "Short offer title (max 80 chars)",
    "premise": "One honest sentence about the offer (max 140 chars)",
    "ctaLabel": "Open",
    "destinationUrl": "https://sponsor.example/offer",
    "startsAt": "2027-01-01T00:00:00.000Z",
    "endsAt": "2027-03-31T23:59:59.000Z",
    "priority": 10
  },
  {
    "id": "sponsor-slug-collection",
    "placement": "quest_feed_collection",
    "status": "approved",
    "sponsor": { "name": "Sponsor display name", "verified": true },
    "title": "Collection title",
    "premise": "One honest sentence",
    "ctaLabel": "View collection",
    "destinationUrl": "https://sponsor.example/collection",
    "startsAt": "2027-01-01T00:00:00.000Z",
    "endsAt": "2027-03-31T23:59:59.000Z",
    "priority": 10,
    "collection": {
      "name": "Collection name (max 60)",
      "summary": "What the collection is (max 160)",
      "items": ["First item", "Second item", "Up to four items"]
    }
  }
]
```

Validation rejects: unknown placements or statuses, duplicate/invalid ids, missing
sponsor, unapproved/unverified campaigns, inverted dates, non-https or credential
-in-URL destinations, non-allow-listed hosts, IP literal hosts, over-long text, and
collections without a valid `items` list.

## 3. Adding a real ad network adapter

No network SDK is bundled — AdSense, AdMob, Unity, etc. each require an approved
account, provider-approved placement rules, platform-specific SDK/script and a
certified consent platform (TCF/GDPR/age controls). To add one:

1. Add an adapter to `getProvider()` in `lib/ads/config.ts` implementing
   `ProviderAdapter` (`id`, `capabilities`, `isConfigured`, `getCampaigns`,
   `missingSetup`). Report `personalised: false` unless you have implemented
   consent-gated personalisation.
2. Add a rendering component and pass it through `AdSlot`'s render prop — never
   render provider markup directly in a screen.
3. Keep secrets server-side. Provider callbacks/SSV must be verified server-side
   before granting anything. Only `COSMETIC_REWARD_IDS` may ever be granted.
4. Keep the `AD_*` event whitelist and consent gating. Do not send app content.
5. If the provider needs scripts, load them only after consent and only on
   surfaces returned by `placementSurfaces`; never on protected surfaces.
6. Extend `tests/ads.test.ts` for the new adapter's config and failure modes.

## 4. Rewarded ads (currently dormant)

`lib/ads/rewarded.ts` defines the contract. `getRewardedAdapter()` always returns
`null`, so `/api/ads/rewarded/verify` returns `503 rewarded_unavailable` and no
rewarded UI is mounted. A future adapter must:

- require explicit user opt-in and disclose the cosmetic reward first;
- grant only `profile_frame_lime` / `profile_frame_lavender` (never XP, streaks,
  features or data access);
- verify completion **server-side** with the provider before returning a reward;
- keep the core app fully usable without watching any ad.

## 5. Internal diagnostics

Set `ADS_ADMIN_TOKEN` (≥16 chars) and open `/admin/ads`. The page:

- is unavailable (no form, no data) when the token is unset;
- checks the token with a constant-time comparison and stores an HMAC-derived,
  HTTP-only, `SameSite=Strict` session cookie scoped to `/admin/ads` (8h);
- shows read-only diagnostics: kill switch, provider readiness, missing setup,
  placement flags/caps, deliverable/rejected campaign counts and parse issues;
- shows **no** performance numbers, revenue, CPM, fill rate, clicks or users —
  none exist without a verified reporting source;
- cannot mutate configuration. Emergency disable is `ADS_ENABLED=false` in the
  project environment.

## 6. Verification

```bash
pnpm test        # 43 tests: ads (URL safety, parsing, eligibility, consent, caps, spacing, suppression, events, config) + plan (quest generation, 2027 checklist, metrics)
pnpm typecheck   # tsc --noEmit
```

Manual verification performed during development (local temporary copy on port
3100 with a clearly labelled QA fixture campaign and `.example` host, never
committed):

- ads enabled + undecided: consent banner shows, 0 sponsored cards, 0 ad events;
- "essential only": banner hides, no consent-stored ad cap key, 0 ads, 0 events;
- "contextual ads on": sponsored card renders **after exactly 10 organic cards**;
  collection renders as a separate labelled module; no consent banner;
- `rel="sponsored nofollow noopener noreferrer"`, `target="_blank"`, descriptive
  `aria-label`s, visible `SPONSORED` chip and sponsor name;
- events logged: `ad_requested`, `ad_rendered`, `ad_viewed` (50% visible for 1s),
  `ad_clicked`; no events on Home/dialog/protected surfaces;
- switching tabs and returning keeps the same campaign and emits no duplicate
  render events; dialogs contain 0 sponsored elements; Home has 0;
- daily state persisted only with consent (`sidequest.ad.daily.v1`); a reload
  the same day suppresses the already-seen campaign (repeat suppression);
- admin: unset token → "not configured"; wrong token → rejected; correct token →
  diagnostics; sign out clears the cookie;
- primary project with default env: `/` 200 with 0 sponsored elements and no
  consent banner; `/api/ads/events` → 204; `/api/ads/rewarded/verify` → 503;
  `/admin/ads` → "Admin access is not configured".

## 7. Known limitations and configuration blockers

These are real gaps, not hidden assumptions:

- **No ad network is connected.** Only the first-party (house) direct-sold
  adapter exists and no real sponsor campaigns are configured.
- **Google AdSense site-verification loader is installed.** `app/layout.tsx`
  loads `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5099095840765882`
  (async, `crossorigin="anonymous"`) in the document `<head>` on every page so
  Google can verify site ownership. No ad units or placements are configured, so
  no ads are requested or rendered until AdSense approves the site and an
  AdSense adapter is added.
- **No database or auth exists in this workspace.** SideQuest currently stores
  its state in the browser (`localStorage`), so there is no sign-up, multi-device
  sync or server-side per-user cap enforcement. The cap is per browser.
- **Ad events are discarded by default.** `recordAdEvents` is a no-op unless
  `ADS_EVENT_LOG=1`; there is no analytics store and no verified reporting.
- **Admin is read-only.** Campaign editing requires a real backend that does not
  exist yet; configuration is environment-variable based.
- **Rewarded advertising is unavailable** (no provider, verification endpoint
  fails closed).
- **Production ad compliance is not complete.** Before enabling real ads you
  still need: privacy policy & terms referencing advertising, a certified consent
  mechanism for the launch regions (including any required CMP/TCF strings),
  age-appropriate controls and teen-ad policy review, provider-approved
  placements for web vs. native, and ad preference persistence where required.
- **Image export for recap sharing is not implemented** (text copy / Web Share
  only). There is no ad before or during sharing.

## 8. Emergency rollback

Set `ADS_ENABLED=false` (or remove the env vars). Because ads only render when the
server-side config is `enabled`, the next request renders SideQuest exactly as a
no-ads build: no consent prompt, no campaign data sent to the browser, no
placements, and `/api/ads/events` becomes a no-op.
