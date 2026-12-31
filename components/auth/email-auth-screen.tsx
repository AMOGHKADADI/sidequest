'use client'

import { ArrowLeft, ArrowRight, Lock } from 'lucide-react'
import { useActionState, useState } from 'react'

import { emailAuthAction, type AuthFormState } from '@/lib/auth/actions'
import { PASSWORD_MIN } from '@/lib/auth/validation'

import { AuthFrame, AuthWordmark } from './auth-frame'
import { GoogleSignIn } from './google-sign-in'

type Mode = 'signin' | 'signup'

interface EmailAuthScreenProps {
  initialMode?: Mode
  onBack?: () => void
  googleConfigured: boolean
  googleMissing: string[]
  emailDeliveryConfigured: boolean
}

const initialState: AuthFormState = { error: null }

export function EmailAuthScreen(props: EmailAuthScreenProps) {
  const [mode, setMode] = useState<Mode>(props.initialMode ?? 'signin')
  // Remount on toggle so an error from the other mode never lingers next to the new form.
  return <EmailAuthForm key={mode} mode={mode} setMode={setMode} {...props} />
}

function EmailAuthForm({
  mode,
  setMode,
  onBack,
  googleConfigured,
  googleMissing,
  emailDeliveryConfigured,
}: EmailAuthScreenProps & { mode: Mode; setMode: (mode: Mode) => void }) {
  const [state, formAction, pending] = useActionState(emailAuthAction, initialState)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const isSignup = mode === 'signup'
  const error = state.error

  return (
    <AuthFrame>
      <main className="sq-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="flex items-center justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="flex size-10 items-center justify-center rounded-full border-2 border-card-line bg-card text-foreground transition hover:bg-muted active:translate-y-px"
              >
                <ArrowLeft className="size-4" strokeWidth={2.6} aria-hidden="true" />
              </button>
            ) : null}
            <AuthWordmark />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-card-line bg-card px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em]">
            <Lock className="size-3" aria-hidden="true" />
            email
          </span>
        </header>

        <div key={mode} className="sq-rise flex flex-1 flex-col px-5 pb-6 pt-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            {isSignup ? 'email account' : 'welcome back'}
          </p>
          <h1 className="sq-display mt-2 text-balance text-[32px] leading-[0.99] sm:text-[36px]">
            {isSignup ? (
              <>
                make it <span className="sq-highlight">official</span>.
              </>
            ) : (
              <>
                pick your arc <span className="sq-highlight">back up</span>.
              </>
            )}
          </h1>
          <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">
            {isSignup
              ? 'email and a password. that’s the whole form — no username to invent.'
              : 'sign in with the email you used before and we’ll load your arc.'}
          </p>

          <form action={formAction} className="mt-6 flex flex-col gap-4" aria-describedby={error ? 'email-auth-error' : undefined}>
            <input type="hidden" name="mode" value={mode} />
            <div>
              <label
                htmlFor="auth-email"
                className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
              >
                email
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={254}
                autoFocus
                placeholder="you@example.com"
                className="mt-1.5 h-14 w-full rounded-tile border-2 border-card-line bg-card px-4 text-[16px] font-semibold text-foreground placeholder:font-medium placeholder:text-muted-foreground/70"
              />
            </div>
            <div>
              <label
                htmlFor="auth-password"
                className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
              >
                password
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                required
                minLength={PASSWORD_MIN}
                maxLength={200}
                placeholder={isSignup ? `at least ${PASSWORD_MIN} characters` : 'your password'}
                aria-describedby={isSignup ? 'auth-password-hint' : undefined}
                className="mt-1.5 h-14 w-full rounded-tile border-2 border-card-line bg-card px-4 text-[16px] font-semibold text-foreground placeholder:font-medium placeholder:text-muted-foreground/70"
              />
              {isSignup ? (
                <p id="auth-password-hint" className="mt-1.5 text-[12px] font-medium leading-snug text-muted-foreground">
                  at least {PASSWORD_MIN} characters. a phrase you’d actually remember beats a symbol soup.
                </p>
              ) : null}
            </div>

            {error ? (
              <p
                id="email-auth-error"
                role="alert"
                className="rounded-tile border-2 border-card-line bg-coral px-3.5 py-2.5 text-[12.5px] font-bold leading-snug text-coral-ink"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={pending}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px disabled:opacity-60"
            >
              {pending ? 'one sec…' : isSignup ? 'create my account' : 'sign in'}
              {pending ? null : <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />}
            </button>
          </form>

          <button
            type="button"
            onClick={() => setMode(isSignup ? 'signin' : 'signup')}
            className="mx-auto mt-3 text-[13px] font-semibold text-muted-foreground underline underline-offset-4"
          >
            {isSignup ? 'already have an account? sign in' : 'new here? create an account'}
          </button>

          {isSignup && !emailDeliveryConfigured ? (
            <p className="mt-4 rounded-tile bg-muted px-3.5 py-3 text-[12px] font-medium leading-relaxed text-muted-foreground">
              heads up: email delivery isn’t switched on yet, so verification and password-reset emails aren’t being
              sent. your password works right away — keep it somewhere safe.
            </p>
          ) : null}

          <div className="mt-auto pt-8">
            <div className="mb-3 flex items-center gap-3" aria-hidden="true">
              <span className="h-0.5 flex-1 rounded-full bg-border" />
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">or</span>
              <span className="h-0.5 flex-1 rounded-full bg-border" />
            </div>
            <GoogleSignIn configured={googleConfigured} missing={googleMissing} size="md" />
          </div>
        </div>
      </main>
    </AuthFrame>
  )
}
