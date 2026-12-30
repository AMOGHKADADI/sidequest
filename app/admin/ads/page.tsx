import type { Metadata } from 'next'
import { connection } from 'next/server'

import { getAdsServerContext } from '@/lib/ads/config.server'
import { isAdEventSinkConfigured } from '@/lib/ads/events.server'
import { RENDER_PLACEMENTS } from '@/lib/ads/types'

import { isAdsAdminAuthenticated, signInToAdsAdmin, signOutOfAdsAdmin } from './actions'

export const metadata: Metadata = {
  title: 'SideQuest ads diagnostics',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl bg-background px-5 py-10 font-sans text-foreground">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">SideQuest internal</p>
      <h1 className="sq-display mt-1 text-3xl">Ads diagnostics</h1>
      {children}
    </main>
  )
}

export default async function AdsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  await connection()
  const { diagnostics, config } = getAdsServerContext()
  const params = await searchParams
  const adminConfigured = diagnostics.adminConfigured

  if (!adminConfigured) {
    return (
      <Shell>
        <div className="mt-6 rounded-card border border-border bg-card p-5 text-[14px] leading-relaxed">
          <p className="font-bold">Admin access is not configured.</p>
          <p className="mt-2 text-muted-foreground">
            Set <code className="rounded bg-muted px-1.5 py-0.5 text-[12px]">ADS_ADMIN_TOKEN</code> (at least 16
            characters) in the project environment to enable this page. Without it, these diagnostics stay
            unavailable and advertising stays off.
          </p>
        </div>
      </Shell>
    )
  }

  if (!(await isAdsAdminAuthenticated())) {
    return (
      <Shell>
        <form
          action={signInToAdsAdmin}
          className="mt-6 flex max-w-sm flex-col gap-3 rounded-card border border-border bg-card p-5"
        >
          <label htmlFor="admin-token" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            admin token
          </label>
          <input
            id="admin-token"
            name="token"
            type="password"
            required
            autoComplete="current-password"
            className="h-12 rounded-tile border border-border bg-background px-3.5 text-sm"
          />
          {params.error === 'invalid' ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              That token was not accepted.
            </p>
          ) : null}
          <button
            type="submit"
            className="min-h-12 rounded-btn bg-primary px-4 text-sm font-bold text-primary-foreground"
          >
            unlock diagnostics
          </button>
        </form>
      </Shell>
    )
  }

  return (
    <Shell>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Read-only configuration diagnostics. Targeting is not available, and no performance figures are shown
          because no provider reporting source is connected.
        </p>
        <form action={signOutOfAdsAdmin}>
          <button
            type="submit"
            className="min-h-11 rounded-btn border border-border bg-background px-4 text-xs font-bold uppercase tracking-wide"
          >
            sign out
          </button>
        </form>
      </div>

      <section className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-card border border-border bg-card p-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Global switch</h2>
          <p className="mt-1 text-lg font-bold">{diagnostics.killSwitch ? 'ADS_ENABLED=true' : 'off (ADS_ENABLED unset/false)'}</p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Effective delivery: {config.enabled ? 'enabled' : 'disabled'}
          </p>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Provider</h2>
          <p className="mt-1 text-lg font-bold">{diagnostics.providerId}</p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {diagnostics.providerConfigured ? 'configured' : 'not configured'}
            {diagnostics.missingSetup.length > 0 ? ` · missing: ${diagnostics.missingSetup.join(', ')}` : ''}
          </p>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Capabilities: contextual {String(config.provider.contextual)}, personalised{' '}
            {String(config.provider.personalised)}, rewarded {String(config.provider.rewarded)}
          </p>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Consent</h2>
          <p className="mt-1 text-lg font-bold">{config.consentRequired ? 'required' : 'not required (config)'}</p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Ads only render after contextual consent, and never when GPC/DNT is present.
          </p>
        </div>
        <div className="rounded-card border border-border bg-card p-4">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Event sink</h2>
          <p className="mt-1 text-lg font-bold">{isAdEventSinkConfigured() ? 'console log' : 'no-op'}</p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {isAdEventSinkConfigured()
              ? 'ADS_EVENT_LOG=1 — accepted events print to server logs.'
              : 'Validated events are discarded until a store is wired in.'}
          </p>
        </div>
      </section>

      <section className="mt-5">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Placements</h2>
        <div className="mt-2 overflow-x-auto rounded-card border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">placement</th>
                <th className="px-3 py-2">flag</th>
                <th className="px-3 py-2">spacing</th>
                <th className="px-3 py-2">session cap</th>
                <th className="px-3 py-2">daily cap</th>
                <th className="px-3 py-2">deliverable</th>
              </tr>
            </thead>
            <tbody>
              {RENDER_PLACEMENTS.map((placement) => {
                const entry = config.placements[placement]
                return (
                  <tr key={placement} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 font-mono text-[12px]">{placement}</td>
                    <td className="px-3 py-2">{entry.enabled ? 'on' : 'off'}</td>
                    <td className="px-3 py-2">1 / {entry.everyNOrganicCards} organic</td>
                    <td className="px-3 py-2">{entry.maxPerSession}</td>
                    <td className="px-3 py-2">{entry.maxPerDay}</td>
                    <td className="px-3 py-2">{diagnostics.deliverableByPlacement[placement]}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-5">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Campaigns</h2>
        <div className="mt-2 rounded-card border border-border bg-card p-4 text-sm">
          <p>
            Parsed: <span className="font-bold">{diagnostics.parsedCampaigns}</span> · Allowed hosts:{' '}
            <span className="font-bold">{config.allowedHosts.length}</span> · Rewarded:{' '}
            <span className="font-bold">{config.rewarded.supported ? 'adapter present' : 'no adapter'}</span>
          </p>
          {RENDER_PLACEMENTS.map((placement) => {
            const rejected = diagnostics.rejectedByPlacement[placement]
            const entries = Object.entries(rejected)
            return (
              <div key={placement} className="mt-3">
                <p className="font-mono text-[12px] font-bold">{placement}</p>
                <p className="text-[12.5px] text-muted-foreground">
                  {entries.length === 0
                    ? 'No campaigns rejected for this placement.'
                    : `Rejected: ${entries.map(([reason, count]) => `${reason} ×${count}`).join(', ')}`}
                </p>
              </div>
            )
          })}
          {diagnostics.campaignIssues.length > 0 ? (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[12.5px] text-muted-foreground">
              {diagnostics.campaignIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <p className="mt-6 text-[12px] leading-relaxed text-muted-foreground">
        Emergency disable: set <code className="rounded bg-muted px-1.5 py-0.5">ADS_ENABLED=false</code> in the
        project environment. Placement caps, sponsor verification, active dates and allowed hosts are all changed
        through server environment variables in this build — this page never mutates configuration.
      </p>
    </Shell>
  )
}
