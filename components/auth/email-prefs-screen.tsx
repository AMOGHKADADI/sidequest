'use client'

import { ArrowRight, Check, Mail } from 'lucide-react'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'

import {
  completeEmailPreferencesAction,
  skipEmailPreferencesAction,
  type AuthFormState,
} from '@/lib/auth/actions'
import type { PublicUser } from '@/lib/auth/types'
import { OPTIONAL_EMAIL_CATEGORIES } from '@/lib/email/catalog'
import { cn } from '@/lib/utils'

import { AuthFrame, AuthProgress, AuthWordmark } from './auth-frame'
import { GoogleSignIn } from './google-sign-in'

const initialState: AuthFormState = { error: null }

interface EmailPrefsScreenProps {
  user: PublicUser
  emailDeliveryConfigured: boolean
  googleConfigured: boolean
  googleMissing: string[]
  onEmail: () => void
}

function PreferenceOption({ id, label, description, cadence, disabled }: {
  id: string
  label: string
  description: string
  cadence?: string
  disabled?: boolean
}) {
  return (
    <label
      className={cn(
        'flex items-start gap-3 rounded-tile border-2 border-card-line bg-card px-3.5 py-3.5 transition hover:bg-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground',
        disabled ? 'cursor-not-allowed opacity-55 hover:bg-card' : 'cursor-pointer',
      )}
    >
      <input type="checkbox" name={id} defaultChecked={false} disabled={disabled} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border-2 border-card-line bg-background text-transparent transition peer-checked:bg-lime peer-checked:text-lime-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground"
      >
        <Check className="size-3.5" strokeWidth={3.6} />
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[14px] font-bold leading-snug">{label}</span>
          {cadence ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
              {cadence}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-muted-foreground">{description}</span>
      </span>
    </label>
  )
}

function GuestContinueButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-lime px-5 text-[15px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px disabled:opacity-60"
    >
      {pending ? 'one sec…' : 'continue as guest'}
      {pending ? null : <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />}
    </button>
  )
}

export function EmailPrefsScreen({
  user,
  emailDeliveryConfigured,
  googleConfigured,
  googleMissing,
  onEmail,
}: EmailPrefsScreenProps) {
  const [state, formAction, pending] = useActionState(completeEmailPreferencesAction, initialState)
  const isGuest = user.isGuest

  return (
    <AuthFrame>
      <main className="sq-no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="flex items-center justify-between gap-3 px-5 pt-5">
          <AuthWordmark />
          <span className="rounded-full border-2 border-card-line bg-card px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em]">
            2 / 2
          </span>
        </header>
        <AuthProgress current={2} />

        <div className="sq-rise flex flex-1 flex-col px-5 pb-6 pt-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            step 2 of 2 · inbox rules
          </p>
          <h1 className="sq-display mt-2 text-balance text-[32px] leading-[0.99] sm:text-[36px]">
            {isGuest ? (
              <>
                want to <span className="sq-highlight">keep this</span>?
              </>
            ) : (
              <>
                want the <span className="sq-highlight">good emails</span>?
              </>
            )}
          </h1>

          {isGuest ? (
            <>
              <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                you’re browsing as a guest, so your progress lives on this browser for 30 days. add an account and
                everything you build comes with you — or keep going, no strings.
              </p>

              <form action={skipEmailPreferencesAction} className="mt-5">
                <GuestContinueButton />
              </form>

              <section
                aria-labelledby="keep-progress-title"
                className="mt-5 rounded-card border-2 border-card-line bg-card p-4 text-card-foreground"
              >
                <h2 id="keep-progress-title" className="text-[15px] font-extrabold">
                  or keep your progress across devices
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                  your display name, bucket list and streak move over to the new account automatically.
                </p>
                <div className="mt-3 flex flex-col gap-3">
                  <GoogleSignIn configured={googleConfigured} missing={googleMissing} size="md" next="/" />
                  <button
                    type="button"
                    onClick={onEmail}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[14px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
                  >
                    <Mail className="size-4" aria-hidden="true" />
                    use email instead
                  </button>
                </div>
              </section>

              <fieldset disabled className="mt-5 flex flex-col gap-2.5">
                <legend className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  optional emails · unlock with an account
                </legend>
                {OPTIONAL_EMAIL_CATEGORIES.map((category) => (
                  <PreferenceOption
                    key={category.id}
                    id={`guest-${category.id}`}
                    label={category.label}
                    description={category.description}
                    cadence={category.cadence}
                    disabled
                  />
                ))}
              </fieldset>
            </>
          ) : (
            <>
              <p className="mt-3 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                pick what lands in your inbox. every optional email starts switched off — tick only what you’d actually
                open.
              </p>

              <div className="mt-5 flex items-center justify-between gap-3 rounded-tile border-2 border-card-line bg-card px-3.5 py-3">
                <span className="flex min-w-0 items-center gap-2">
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate text-[13.5px] font-bold">{user.email}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em]',
                    user.emailVerified ? 'bg-lime text-lime-ink' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {user.emailVerified ? 'verified' : 'unverified'}
                </span>
              </div>
              {!user.emailVerified ? (
                <p className="mt-1.5 text-[11.5px] font-medium leading-snug text-muted-foreground">
                  we’ll verify this address as soon as email delivery is switched on.
                </p>
              ) : null}

              <form action={formAction} className="mt-5 flex flex-col gap-3">
                <fieldset disabled={pending} className="flex flex-col gap-2.5">
                  <legend className="sr-only">Optional emails</legend>
                  {OPTIONAL_EMAIL_CATEGORIES.map((category) => (
                    <PreferenceOption
                      key={category.id}
                      id={category.preference ?? category.id}
                      label={category.label}
                      description={category.description}
                      cadence={category.cadence}
                    />
                  ))}
                </fieldset>

                <p className="text-[11.5px] font-medium leading-relaxed text-muted-foreground">
                  account and security emails (sign-in alerts, password resets) always send — they’re part of having an
                  account. everything above needs your tick, and you can change it in settings any time.
                </p>

                {!emailDeliveryConfigured ? (
                  <p className="rounded-tile bg-muted px-3.5 py-3 text-[12px] font-medium leading-relaxed text-muted-foreground">
                    email delivery isn’t switched on yet. your choices are saved now — nothing gets sent until the email
                    provider is configured.
                  </p>
                ) : null}

                {state.error ? (
                  <p
                    role="alert"
                    className="rounded-tile border-2 border-card-line bg-coral px-3.5 py-2.5 text-[12.5px] font-bold leading-snug text-coral-ink"
                  >
                    {state.error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-lime px-5 text-[15px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px disabled:opacity-60"
                >
                  {pending ? 'saving…' : 'save my picks'}
                  {pending ? null : <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />}
                </button>
                <button
                  type="submit"
                  formAction={skipEmailPreferencesAction}
                  disabled={pending}
                  className="mx-auto min-h-11 rounded-full px-4 text-[13px] font-semibold text-muted-foreground underline underline-offset-4 disabled:opacity-60"
                >
                  no emails, thanks — keep everything off
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </AuthFrame>
  )
}
