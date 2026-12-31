'use client'

import { ArrowRight, Check, LogIn, Mail, ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { signOutAction, updateEmailPreferencesAction } from '@/lib/auth/actions'
import type { AccountSummary } from '@/lib/auth/types'
import { OPTIONAL_EMAIL_CATEGORIES } from '@/lib/email/catalog'
import { cn } from '@/lib/utils'

import { GoogleLogo } from './google-logo'

interface AccountPanelProps {
  account: AccountSummary
  notify: (message: string) => void
}

/** Settings → Account: who you are, which optional emails you get, and how to leave. */
export function AccountPanel({ account, notify }: AccountPanelProps) {
  const { user, googleConfigured, googleMissing, emailDeliveryConfigured, emailMissing } = account
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [status, setStatus] = useState<string | null>(null)

  const savePreferences = (formData: FormData) => {
    startTransition(async () => {
      const result = await updateEmailPreferencesAction(formData)
      const message = result.ok ? 'email preferences saved.' : (result.error ?? 'could not save that.')
      setStatus(message)
      notify(message)
      if (result.ok) router.refresh()
    })
  }

  const signOut = () => {
    startTransition(async () => {
      await signOutAction(new FormData())
    })
  }

  return (
    <section aria-labelledby="account-settings-title" className="rounded-card bg-card p-4 text-card-foreground">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-4" aria-hidden="true" />
        <h2 id="account-settings-title" className="text-[15px] font-extrabold">
          Account
        </h2>
      </div>

      {user.isGuest ? (
        <>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
            You’re browsing as a guest. Your progress is saved for this browser for 30 days — add an account and we’ll
            carry your display name, bucket list and streak over with you.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            {googleConfigured ? (
              <a
                href="/api/auth/google/start"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border-2 border-card-line bg-background px-4 text-[13.5px] font-bold text-foreground transition hover:bg-muted active:translate-y-px"
              >
                <GoogleLogo className="size-4" />
                continue with Google
              </a>
            ) : (
              <p className="rounded-tile bg-muted px-3.5 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                Google sign-in isn’t switched on yet — add {googleMissing.join(' + ') || 'Google credentials'} to enable
                it, or use email below.
              </p>
            )}
            <a
              href="/?auth=email"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-4 text-[13.5px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
            >
              <Mail className="size-4" aria-hidden="true" />
              save my progress with email
              <ArrowRight className="size-4" strokeWidth={2.6} aria-hidden="true" />
            </a>
          </div>
        </>
      ) : (
        <>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-tile border-2 border-card-line bg-background px-3.5 py-3">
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
              {user.emailVerified ? 'verified' : 'not verified'}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">
            {user.provider === 'google' ? 'Signed in with Google.' : 'Signed in with email + password.'}{' '}
            {!user.emailVerified && !emailDeliveryConfigured
              ? 'Verification emails start once email delivery is switched on.'
              : null}
          </p>

          <form action={savePreferences} className="mt-3 flex flex-col gap-2.5">
            <fieldset disabled={pending} className="flex flex-col gap-2">
              <legend className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                optional emails
              </legend>
              {OPTIONAL_EMAIL_CATEGORIES.map((category) => (
                <label
                  key={category.id}
                  className="flex cursor-pointer items-start gap-3 rounded-tile border-2 border-card-line bg-background px-3 py-3 transition hover:bg-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground"
                >
                  <input
                    type="checkbox"
                    name={category.preference}
                    defaultChecked={user.preferences[category.preference!]}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-card-line bg-card text-transparent transition peer-checked:bg-lime peer-checked:text-lime-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground"
                  >
                    <Check className="size-3" strokeWidth={3.6} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold leading-snug">{category.label}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                      {category.description}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              Account and security emails always send. Everything above is opt-in and off until you tick it.
            </p>
            {!emailDeliveryConfigured ? (
              <p className="rounded-tile bg-muted px-3.5 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                Email delivery isn’t switched on yet. Preferences are saved now; nothing is sent until{' '}
                {emailMissing.join(' + ') || 'the email provider'} is configured.
              </p>
            ) : null}
            <button
              type="submit"
              disabled={pending}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-lime px-4 text-[13px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px disabled:opacity-55"
            >
              {pending ? 'saving…' : 'save email preferences'}
            </button>
            <p role="status" aria-live="polite" className="min-h-4 text-center text-[12px] font-semibold text-muted-foreground">
              {status}
            </p>
          </form>
        </>
      )}

      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-card-line bg-background px-4 text-[12.5px] font-bold uppercase tracking-wide text-foreground transition hover:bg-muted active:translate-y-px disabled:opacity-55"
      >
        <LogIn className="size-4 -scale-x-100" aria-hidden="true" />
        sign out
      </button>
    </section>
  )
}
