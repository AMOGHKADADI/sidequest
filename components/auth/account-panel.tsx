'use client'

import { ArrowRight, Check, LogIn, Mail, ShieldCheck, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { deleteAccountAction, signOutAction, updateEmailPreferencesAction } from '@/lib/auth/actions'
import type { AccountSummary } from '@/lib/auth/types'
import { OPTIONAL_EMAIL_CATEGORIES } from '@/lib/email/catalog'
import { cn } from '@/lib/utils'

import { GoogleLogo } from './google-logo'
import { InvitePanel } from './invite-panel'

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
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deleting, startDeleting] = useTransition()

  const deleteAccount = () => {
    if (deleteConfirm.trim().toLowerCase() !== 'delete') {
      setDeleteError('type delete to confirm.')
      return
    }
    setDeleteError(null)
    startDeleting(async () => {
      const formData = new FormData()
      formData.set('confirm', 'delete')
      const result = await deleteAccountAction(formData)
      if (!result?.ok) {
        setDeleteError(result?.error ?? 'couldn’t delete that account. try again.')
        return
      }
      router.refresh()
    })
  }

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

      {!user.isGuest && account.referral ? (
        <div className="mt-3">
          <InvitePanel referral={account.referral} displayName={user.displayName ?? ''} notify={notify} />
        </div>
      ) : null}

      {!user.isGuest ? (
        <div className="mt-3 rounded-tile border-2 border-card-line bg-background px-3.5 py-3">
          {deleteOpen ? (
            <div className="flex flex-col gap-2">
              <p className="text-[12.5px] font-bold leading-snug text-foreground">
                Delete your account and everything saved with it: 2027 plan, goals, quests, notes, preferences, invite
                records and queued email. This can’t be undone.
              </p>
              <label htmlFor="delete-confirm" className="text-[11.5px] font-semibold text-muted-foreground">
                Type <span className="font-mono font-bold text-foreground">delete</span> to confirm
              </label>
              <input
                id="delete-confirm"
                value={deleteConfirm}
                onChange={(event) => setDeleteConfirm(event.target.value)}
                autoComplete="off"
                className="h-11 w-full rounded-tile border-2 border-card-line bg-card px-3 text-[13.5px] font-semibold text-foreground"
              />
              {deleteError ? (
                <p role="alert" className="text-[12px] font-bold text-coral">
                  {deleteError}
                </p>
              ) : null}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={deleteAccount}
                  disabled={deleting || deleteConfirm.trim().toLowerCase() !== 'delete'}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-coral px-3 text-[12.5px] font-bold text-coral-ink ring-2 ring-card-line transition active:translate-y-px disabled:opacity-50"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {deleting ? 'deleting…' : 'delete account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteOpen(false)
                    setDeleteConfirm('')
                    setDeleteError(null)
                  }}
                  className="min-h-11 rounded-full border-2 border-card-line px-4 text-[12.5px] font-bold uppercase tracking-wide text-foreground"
                >
                  cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              delete my account
            </button>
          )}
        </div>
      ) : null}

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
