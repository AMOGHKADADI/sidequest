'use client'

import { useState } from 'react'

import type { PublicUser } from '@/lib/auth/types'

import { DisplayNameScreen } from './display-name-screen'
import { EmailAuthScreen } from './email-auth-screen'
import { EmailPrefsScreen } from './email-prefs-screen'
import { WelcomeScreen } from './welcome-screen'

type GateStage = 'signin' | 'display_name' | 'email_prefs'

interface AccountGateProps {
  stage: GateStage
  user: PublicUser | null
  googleConfigured: boolean
  googleMissing: string[]
  emailDeliveryConfigured: boolean
  authError: string | null
  /** Opens the email form straight away (e.g. came from “use email instead”). */
  startWithEmail?: boolean
  /** A signed-in guest adding an email to keep their progress. */
  guestUpgrade?: boolean
}

/**
 * Renders exactly the step the server says this visitor is on. Screen choice is derived from the
 * stored profile, so refreshing, pressing back or switching devices can never skip a step.
 */
export function AccountGate({
  stage,
  user,
  googleConfigured,
  googleMissing,
  emailDeliveryConfigured,
  authError,
  startWithEmail = false,
  guestUpgrade = false,
}: AccountGateProps) {
  const [emailMode, setEmailMode] = useState<'signin' | 'signup' | null>(startWithEmail ? 'signin' : null)

  if (guestUpgrade) {
    return (
      <EmailAuthScreen
        initialMode="signup"
        onBack={() => {
          window.location.assign('/')
        }}
        googleConfigured={googleConfigured}
        googleMissing={googleMissing}
        emailDeliveryConfigured={emailDeliveryConfigured}
      />
    )
  }

  if (stage === 'signin' || !user) {
    if (emailMode) {
      return (
        <EmailAuthScreen
          initialMode={emailMode}
          onBack={() => setEmailMode(null)}
          googleConfigured={googleConfigured}
          googleMissing={googleMissing}
          emailDeliveryConfigured={emailDeliveryConfigured}
        />
      )
    }
    return (
      <WelcomeScreen
        googleConfigured={googleConfigured}
        googleMissing={googleMissing}
        authError={authError}
        onEmail={(mode) => setEmailMode(mode)}
      />
    )
  }

  if (stage === 'display_name') {
    return <DisplayNameScreen user={user} />
  }

  if (emailMode) {
    return (
      <EmailAuthScreen
        initialMode="signup"
        onBack={() => setEmailMode(null)}
        googleConfigured={googleConfigured}
        googleMissing={googleMissing}
        emailDeliveryConfigured={emailDeliveryConfigured}
      />
    )
  }

  return (
    <EmailPrefsScreen
      user={user}
      emailDeliveryConfigured={emailDeliveryConfigured}
      googleConfigured={googleConfigured}
      googleMissing={googleMissing}
      onEmail={() => setEmailMode('signup')}
    />
  )
}
