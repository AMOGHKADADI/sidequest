'use client'

import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useActionState, useState } from 'react'

import { completeDisplayNameAction, signOutAction, type AuthFormState } from '@/lib/auth/actions'
import type { PublicUser } from '@/lib/auth/types'
import {
  DISPLAY_NAME_MAX,
  displayNameLength,
  maskEmail,
  validateDisplayName,
} from '@/lib/auth/validation'
import { cn } from '@/lib/utils'

import { AuthFrame, AuthProgress, AuthWordmark } from './auth-frame'

const initialState: AuthFormState = { error: null }

function identityLine(user: PublicUser): string {
  if (user.provider === 'google') return `signed in with Google · ${maskEmail(user.email)}`
  if (user.provider === 'email') return `signed in as ${user.email ?? ''}`
  return 'browsing as a guest'
}

export function DisplayNameScreen({ user }: { user: PublicUser }) {
  const [value, setValue] = useState('')
  const [touched, setTouched] = useState(false)
  const [state, formAction, pending] = useActionState(completeDisplayNameAction, initialState)

  const liveCheck = validateDisplayName(value)
  const clientError = touched && !liveCheck.ok ? liveCheck.error : null
  const error = state.error ?? clientError
  const length = displayNameLength(value)
  const overLimit = length > DISPLAY_NAME_MAX
  const empty = value.trim().length === 0

  return (
    <AuthFrame>
      <main className="sq-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="flex items-center justify-between gap-3 px-5 pt-5">
          <AuthWordmark />
          <span className="rounded-full border-2 border-card-line bg-card px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]">
            1 / 2
          </span>
        </header>
        <AuthProgress current={1} />

        <form action={formAction} className="sq-rise flex flex-1 flex-col px-5 pb-6 pt-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            step 1 of 2 · your name
          </p>
          <h1 className="sq-display mt-2 text-balance text-[32px] leading-[0.99] sm:text-[36px]">
            what should we <span className="sq-highlight">call you</span>?
          </h1>
          <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">
            this is the name on your SideQuest — on quests, recaps and the little hype moments. Google confirms
            you’re you, not what to call you. Only you can pick that.
          </p>

          <p className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-lavender px-3 py-1 text-[11.5px] font-bold text-lavender-ink">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {identityLine(user)}
          </p>

          <div className="mt-5">
            <label
              htmlFor="display-name"
              className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
            >
              display name
            </label>
            <input
              id="display-name"
              name="displayName"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onBlur={() => setTouched(true)}
              autoFocus
              autoComplete="off"
              autoCapitalize="words"
              spellCheck={false}
              maxLength={60}
              enterKeyHint="done"
              placeholder="e.g. arjun, mav, captain chaos"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'display-name-error' : 'display-name-hint'}
              className={cn(
                'mt-1.5 h-14 w-full rounded-tile border-2 bg-card px-4 text-[17px] font-bold text-foreground placeholder:font-medium placeholder:text-muted-foreground/70',
                error ? 'border-coral' : 'border-card-line',
              )}
            />
            <div className="mt-1.5 flex items-start justify-between gap-3">
              <p id="display-name-hint" className="text-[12px] font-medium leading-snug text-muted-foreground">
                up to {DISPLAY_NAME_MAX} characters. letters, numbers, spaces and simple punctuation — no @handle.
              </p>
              <span
                aria-hidden="true"
                className={cn(
                  'shrink-0 text-[12px] font-bold tabular-nums',
                  overLimit ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                {length}/{DISPLAY_NAME_MAX}
              </span>
            </div>
            {error ? (
              <p id="display-name-error" role="alert" className="mt-2 text-[12.5px] font-bold leading-snug text-coral">
                {error}
              </p>
            ) : null}
          </div>

          <div className="mt-auto pt-8">
            <button
              type="submit"
              disabled={pending || empty}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-lime px-5 text-[15px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px disabled:opacity-50"
            >
              {pending ? 'locking it in…' : 'that’s my name'}
              {pending ? null : <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />}
            </button>
            <p className="mt-2 text-center text-[11.5px] font-medium leading-snug text-muted-foreground">
              you can change it later in settings.
            </p>
          </div>
        </form>
      </main>

      <footer className="relative z-10 flex shrink-0 justify-center border-t-2 border-transparent bg-background px-5 pb-4">
        <form action={signOutAction}>
          <button
            type="submit"
            className="min-h-10 rounded-full px-4 text-[12.5px] font-semibold text-muted-foreground underline underline-offset-4"
          >
            not you? use a different account
          </button>
        </form>
      </footer>
    </AuthFrame>
  )
}
