'use client'

import { ArrowRight, Check, Mail } from 'lucide-react'
import { useFormStatus } from 'react-dom'

import { continueAsGuestAction } from '@/lib/auth/actions'

import { AuthFrame, AuthWordmark } from './auth-frame'
import { GoogleSignIn } from './google-sign-in'

interface WelcomeScreenProps {
  googleConfigured: boolean
  googleMissing: string[]
  authError: string | null
  onEmail: (mode: 'signin' | 'signup') => void
}

const PROMISES = [
  'your bucket list, quests + streaks saved to your account',
  'same progress when you open SideQuest on another device',
  'just a display name — no @handle, no photo, no bio',
]

function GuestSubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-12 rounded-full px-4 text-[13px] font-bold text-foreground underline decoration-2 underline-offset-4 transition hover:text-foreground/75 disabled:opacity-60"
    >
      {pending ? 'setting up your guest pass…' : 'skip for now — browse as a guest'}
    </button>
  )
}

export function WelcomeScreen({ googleConfigured, googleMissing, authError, onEmail }: WelcomeScreenProps) {
  return (
    <AuthFrame>
      <main className="sq-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="flex items-center justify-between gap-3 px-5 pt-5">
          <AuthWordmark />
          <span className="rotate-2 rounded-md bg-lime px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-lime-ink">
            2027
          </span>
        </header>

        <div className="flex flex-1 flex-col px-5 pb-6 pt-7">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">your 2027 era · saved</p>
          <h1 className="sq-display mt-2 text-balance text-[36px] leading-[0.98] sm:text-[40px]">
            plan it. do it. <span className="sq-highlight">keep it.</span>
          </h1>
          <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">
            one account holds your whole arc — the bucket list, the daily quests, the streak — and picks it back up on
            any device.
          </p>

          <ul className="mt-5 flex flex-col gap-2.5">
            {PROMISES.map((promise) => (
              <li key={promise} className="flex items-start gap-2.5 text-[13.5px] font-semibold leading-snug">
                <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-card-line bg-lime text-lime-ink">
                  <Check className="size-3" strokeWidth={3.6} aria-hidden="true" />
                </span>
                {promise}
              </li>
            ))}
          </ul>

          {authError ? (
            <p
              role="alert"
              className="mt-5 rounded-tile border-2 border-card-line bg-coral px-3.5 py-2.5 text-[12.5px] font-bold leading-snug text-coral-ink"
            >
              {authError}
            </p>
          ) : null}

          <div className="mt-6 flex flex-col gap-3">
            <GoogleSignIn configured={googleConfigured} missing={googleMissing} />

            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-0.5 flex-1 rounded-full bg-border" />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">or</span>
              <span className="h-0.5 flex-1 rounded-full bg-border" />
            </div>

            <button
              type="button"
              onClick={() => onEmail('signup')}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
            >
              <Mail className="size-4" aria-hidden="true" />
              continue with email
              <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onEmail('signin')}
              className="mx-auto text-[13px] font-semibold text-muted-foreground underline underline-offset-4"
            >
              already have an account? sign in
            </button>
          </div>

          <div className="mt-auto flex flex-col items-center gap-1.5 pt-8">
            <form action={continueAsGuestAction} className="contents">
              <GuestSubmitButton />
            </form>
            <p className="text-center text-[11.5px] font-medium leading-snug text-muted-foreground">
              look around first. you can add an account later and bring your progress with you.
            </p>
            <p className="mt-1 flex justify-center gap-4 text-[11.5px] font-semibold text-muted-foreground">
              <a href="/privacy" className="underline underline-offset-2 hover:text-foreground">
                privacy
              </a>
              <a href="/terms" className="underline underline-offset-2 hover:text-foreground">
                terms
              </a>
            </p>
          </div>
        </div>
      </main>
    </AuthFrame>
  )
}
