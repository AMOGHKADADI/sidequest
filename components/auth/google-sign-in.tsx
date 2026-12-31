'use client'

import { useState } from 'react'

import { GOOGLE_SETUP_STEPS } from '@/lib/auth/onboarding'
import { cn } from '@/lib/utils'

import { GoogleLogo } from './google-logo'

interface GoogleSignInProps {
  configured: boolean
  missing: string[]
  next?: string
  size?: 'lg' | 'md'
}

/**
 * When Google credentials are absent the button stays honest: it never navigates to a dead
 * redirect, and instead explains exactly which environment variables are needed to switch it on.
 */
export function GoogleSignIn({ configured, missing, next = '/', size = 'lg' }: GoogleSignInProps) {
  const [showSteps, setShowSteps] = useState(false)
  const base = cn(
    'inline-flex w-full items-center justify-center gap-3 rounded-full border-2 border-card-line bg-card px-5 font-bold text-card-foreground transition hover:bg-muted active:translate-y-px',
    size === 'lg' ? 'min-h-14 text-[15px]' : 'min-h-12 text-[14px]',
  )

  if (configured) {
    return (
      <a href={`/api/auth/google/start?next=${encodeURIComponent(next)}`} className={base}>
        <GoogleLogo />
        continue with Google
      </a>
    )
  }

  const needed = missing.length > 0 ? missing.join(' + ') : 'GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET'

  if (size === 'md') {
    return (
      <div>
        <button type="button" onClick={() => setShowSteps((value) => !value)} aria-expanded={showSteps} className={base}>
          <GoogleLogo />
          continue with Google
        </button>
        <p className="mt-1.5 text-center text-[11.5px] font-medium leading-snug text-muted-foreground">
          Google sign-in isn’t switched on yet — add {needed} to enable it.
        </p>
        {showSteps ? (
          <ol className="mt-2 list-decimal space-y-1 rounded-tile bg-muted px-3.5 py-2.5 pl-7 text-[12px] leading-relaxed text-muted-foreground">
            {GOOGLE_SETUP_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : null}
      </div>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setShowSteps((value) => !value)}
        aria-expanded={showSteps}
        aria-controls="google-setup-note"
        className={cn(base, showSteps && 'bg-muted')}
      >
        <GoogleLogo />
        continue with Google
      </button>
      <div id="google-setup-note" className="mt-2 rounded-tile bg-muted px-3.5 py-2.5 text-left">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11.5px] leading-snug text-muted-foreground">
            <span className="font-bold text-foreground">Google sign-in isn’t switched on yet.</span> Add {needed} to
            enable it — email works right now.
          </p>
          <button
            type="button"
            onClick={() => setShowSteps((value) => !value)}
            aria-expanded={showSteps}
            className="shrink-0 text-[11.5px] font-bold text-foreground underline underline-offset-2"
          >
            {showSteps ? 'hide setup' : 'setup steps'}
          </button>
        </div>
        {showSteps ? (
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-muted-foreground">
            {GOOGLE_SETUP_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : null}
      </div>
    </div>
  )
}
