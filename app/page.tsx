import { connection } from 'next/server'

import { AdManager } from '@/components/ads/ad-manager'
import { AccountGate } from '@/components/auth/account-gate'
import { SideQuestApp } from '@/components/sidequest/sidequest-app'
import { getAdsServerContext } from '@/lib/ads/config.server'
import { getGoogleConfig } from '@/lib/auth/google.server'
import { authErrorMessage, resolveOnboardingStage } from '@/lib/auth/onboarding'
import { getViewer } from '@/lib/auth/session.server'
import type { AccountSummary } from '@/lib/auth/types'
import { toPublicUser } from '@/lib/auth/users.server'
import { getEmailProviderStatus } from '@/lib/email/outbox.server'
import { getAppState } from '@/lib/auth/users.server'
import { getReferralSummary } from '@/lib/referral/referral.server'
import { SideQuestProvider } from '@/lib/sidequest/store'

type SearchParams = Record<string, string | string[] | undefined>

function firstParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value
  return Array.isArray(value) ? (value[0] ?? null) : null
}

export default async function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Session + ads are resolved per request so sign-in state and env config apply immediately.
  await connection()
  const { config, campaigns } = getAdsServerContext()
  const params = await searchParams

  const viewer = await getViewer()
  const google = getGoogleConfig()
  const email = getEmailProviderStatus()
  const authCode = firstParam(params.auth)
  const wantsEmail = firstParam(params.email) === '1' || authCode === 'email'

  const googleMissing = google.missing
  const emailMissing = email.missing

  if (viewer.status !== 'active') {
    const expiredNotice = viewer.status === 'expired' ? authErrorMessage('session_expired') : null
    return (
      <AdManager config={config} campaigns={campaigns}>
        <AccountGate
          key={`signin:${viewer.status}`}
          stage="signin"
          user={null}
          googleConfigured={google.configured}
          googleMissing={googleMissing}
          emailDeliveryConfigured={email.configured}
          authError={authErrorMessage(authCode) ?? expiredNotice}
          startWithEmail={wantsEmail}
        />
      </AdManager>
    )
  }

  const user = viewer.user
  const publicUser = toPublicUser(user)
  const stage = resolveOnboardingStage(user)

  // A guest who asked to add an email from settings gets the sign-up form, with their guest
  // session still active so their progress follows them into the new account.
  if (wantsEmail && user.provider === 'guest') {
    return (
      <AdManager config={config} campaigns={campaigns}>
        <AccountGate
          key={`upgrade:${user.id}`}
          stage="signin"
          user={publicUser}
          googleConfigured={google.configured}
          googleMissing={googleMissing}
          emailDeliveryConfigured={email.configured}
          authError={null}
          guestUpgrade
        />
      </AdManager>
    )
  }

  if (stage !== 'ready') {
    return (
      <AdManager config={config} campaigns={campaigns}>
        <AccountGate
          key={`${stage}:${user.id}`}
          stage={stage}
          user={publicUser}
          googleConfigured={google.configured}
          googleMissing={googleMissing}
          emailDeliveryConfigured={email.configured}
          authError={authErrorMessage(authCode)}
        />
      </AdManager>
    )
  }

  const account: AccountSummary = {
    user: publicUser,
    googleConfigured: google.configured,
    googleMissing,
    emailDeliveryConfigured: email.configured,
    emailMissing,
    referral: user.provider === 'guest' ? null : await getReferralSummary(user.id),
  }
  const stored = await getAppState(user.id)

  return (
    <AdManager config={config} campaigns={campaigns}>
      <SideQuestProvider
        userId={user.id}
        initialStateJson={stored?.data ?? null}
        displayName={user.displayName ?? 'legend'}
      >
        <SideQuestApp account={account} />
      </SideQuestProvider>
    </AdManager>
  )
}
