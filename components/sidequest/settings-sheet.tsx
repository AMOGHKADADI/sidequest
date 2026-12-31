'use client'

import { Bell, Check, Download, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useState, useTransition } from 'react'

import { AdSettings } from '@/components/ads/ad-settings'
import { AccountPanel } from '@/components/auth/account-panel'
import { updateDisplayNameAction } from '@/lib/auth/actions'
import type { AccountSummary } from '@/lib/auth/types'
import { DISPLAY_NAME_MAX } from '@/lib/auth/validation'
import { STATUS_OPTIONS } from '@/lib/sidequest/library'
import { STATE_STORAGE_KEY, useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from './sheet'

type PermissionState = NotificationPermission | 'unsupported'

function currentPermission(): PermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

interface SettingsSheetProps {
  open: boolean
  onClose: () => void
  notify: (message: string) => void
  account: AccountSummary
}

/** Settings is a protected surface: it hosts AdSettings, never an ad slot. */
export function SettingsSheet({ open, onClose, notify, account }: SettingsSheetProps) {
  const { state, actions, saveStatus, retrySave } = useSideQuest()
  const [name, setName] = useState(state.answers.name)
  const [status, setStatus] = useState(state.answers.status)
  const [confirmReset, setConfirmReset] = useState(false)
  const [permission, setPermission] = useState<PermissionState>('unsupported')
  const [savingName, startSavingName] = useTransition()

  useEffect(() => {
    if (!open) return
    setName(state.answers.name)
    setStatus(state.answers.status)
    setConfirmReset(false)
    setPermission(currentPermission())
  }, [open, state.answers.name, state.answers.status])

  const saveProfile = () => {
    // The display name is part of the account profile, so the server validates and stores it.
    startSavingName(async () => {
      const formData = new FormData()
      formData.set('displayName', name)
      const result = await updateDisplayNameAction(formData)
      if (!result.ok) {
        notify(result.error ?? 'couldn’t save that. try again.')
        return
      }
      actions.setProfile({ name: result.value ?? name, statusLabel: status })
      notify('saved. future-you says thanks.')
    })
  }

  const exportData = () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), app: 'SideQuest', data: state }, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'sidequest-data-export.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    notify('export downloaded.')
  }

  const resetAll = () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    actions.resetAll()
    try {
      window.localStorage.removeItem(STATE_STORAGE_KEY)
    } catch {
      // ignore
    }
    setConfirmReset(false)
    notify('wiped. clean slate. no hard feelings.')
    onClose()
  }

  const enableNotifications = async () => {
    if (typeof Notification === 'undefined') return
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      notify(result === 'granted' ? 'browser nudges on.' : 'no worries — in-app nudges still work.')
    } catch {
      notify('this browser would not ask for notifications.')
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="settings" eyebrow="the boring-but-important stuff" surface="settings">
      <div className="flex flex-col gap-4">
        <section aria-labelledby="profile-settings-title" className="rounded-card bg-card p-4 text-card-foreground">
          <h3 id="profile-settings-title" className="text-[15px] font-extrabold">
            Profile
          </h3>
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <label htmlFor="profile-name" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                name
              </label>
              <input
                id="profile-name"
                value={name}
                maxLength={DISPLAY_NAME_MAX}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 h-12 w-full rounded-tile border-2 border-card-line bg-background px-3.5 text-[14px] font-semibold text-foreground"
              />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">currently</span>
              <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Current arc">
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={status === option}
                    onClick={() => setStatus(option)}
                    className={cn(
                      'min-h-10 rounded-full border-2 border-card-line px-3 text-[13px] font-bold transition',
                      status === option ? 'bg-lavender text-lavender-ink' : 'bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={saveProfile}
              disabled={savingName || (name === state.answers.name && status === state.answers.status)}
              className="min-h-12 rounded-full bg-lime px-4 text-[13px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px disabled:opacity-45"
            >
              {savingName ? 'saving…' : 'save profile'}
            </button>
          </div>
        </section>

        <AccountPanel key={JSON.stringify(account.user.preferences)} account={account} notify={notify} />

        <section aria-labelledby="nudge-settings-title" className="rounded-card bg-card p-4 text-card-foreground">
          <div className="flex items-center gap-2">
            <Bell className="size-4" aria-hidden="true" />
            <h3 id="nudge-settings-title" className="text-[15px] font-extrabold">
              Daily nudge
            </h3>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
            One gentle reminder a day about your own arc. In-app nudges always work; browser notifications fire only while
            SideQuest is open in a tab.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="nudge-time" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              nudge time
            </label>
            <input
              id="nudge-time"
              type="time"
              value={state.answers.nudgeTime}
              onChange={(event) => {
                actions.setNudgeTime(event.target.value)
                notify(event.target.value ? `we'll nudge you at ${event.target.value}.` : 'nudges off. no spam, promise.')
              }}
              className="ml-auto h-11 rounded-full border-2 border-card-line bg-background px-3 text-[14px] font-bold tabular-nums"
            />
          </div>
          {permission === 'unsupported' ? (
            <p className="mt-2 text-[12px] text-muted-foreground">This browser does not support system notifications — in-app nudges still show up behind the bell.</p>
          ) : permission === 'granted' ? (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-lime px-3 py-1 text-[11.5px] font-bold text-lime-ink">
              <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> browser nudges allowed
            </p>
          ) : (
            <button
              type="button"
              onClick={enableNotifications}
              className="mt-3 min-h-11 w-full rounded-full border-2 border-card-line bg-background px-4 text-[12.5px] font-bold uppercase tracking-wide transition hover:bg-muted active:translate-y-px"
            >
              {permission === 'denied' ? 'blocked in browser settings — in-app nudges still work' : 'allow browser notifications'}
            </button>
          )}
        </section>

        <section aria-labelledby="plan-settings-title" className="rounded-card bg-card p-4 text-card-foreground">
          <h3 id="plan-settings-title" className="text-[15px] font-extrabold">
            Your 2027 arc
          </h3>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
            Re-run the 5 questions to change your domains, time budget, or goal. Completed checkmarks and your streak stay.
          </p>
          <button
            type="button"
            onClick={() => {
              actions.restartOnboarding()
              onClose()
            }}
            className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-card-line bg-background px-4 text-[12.5px] font-bold uppercase tracking-wide transition hover:bg-muted active:translate-y-px"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            redo the 5 questions
          </button>
        </section>

        <AdSettings />

        <section aria-labelledby="data-title" className="rounded-card bg-card p-4 text-card-foreground">
          <h3 id="data-title" className="text-[15px] font-extrabold">
            Your data
          </h3>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
            Your bucket list, quests, notes and money entries are saved to this account and synced across your devices.
            Export a copy any time — resetting wipes the data but keeps your account and display name.
          </p>
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'mt-3 flex items-center justify-between gap-2 rounded-tile px-3 py-2 text-[12px] font-semibold',
              saveStatus.status === 'error' ? 'bg-coral text-coral-ink' : 'bg-muted text-muted-foreground',
            )}
          >
            {saveStatus.status === 'saved' ? (
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                {saveStatus.at
                  ? `saved to your account · ${new Date(saveStatus.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'saved to your account'}
              </span>
            ) : saveStatus.status === 'saving' ? (
              <span>saving to your account…</span>
            ) : (
              <>
                <span>couldn’t reach your account — changes are kept on this device.</span>
                <button
                  type="button"
                  onClick={retrySave}
                  className="shrink-0 rounded-full border-2 border-current px-3 py-1 text-[11.5px] font-bold uppercase tracking-wide"
                >
                  retry
                </button>
              </>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={exportData}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-card-line bg-background px-4 text-[12.5px] font-bold uppercase tracking-wide text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <Download className="size-4" aria-hidden="true" />
              export my data (json)
            </button>
            <button
              type="button"
              onClick={resetAll}
              className={cn(
                'inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 px-4 text-[12.5px] font-bold uppercase tracking-wide transition active:translate-y-px',
                confirmReset ? 'border-card-line bg-coral text-coral-ink' : 'border-card-line bg-background text-foreground hover:bg-muted',
              )}
            >
              {confirmReset ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  tap again to wipe everything
                </>
              ) : (
                <>
                  <Trash2 className="size-4" aria-hidden="true" />
                  reset all data
                </>
              )}
            </button>
            {confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-11 rounded-full px-4 text-[12.5px] font-bold uppercase tracking-wide text-muted-foreground"
              >
                cancel
              </button>
            ) : null}
          </div>
        </section>

        <p className="pb-2 text-center text-[11px] font-semibold leading-snug text-muted-foreground">
          SideQuest · plan · do · crash · recover · repeat
        </p>
        <p className="flex justify-center gap-4 pb-2 text-[11.5px] font-semibold text-muted-foreground">
          <a href="/privacy" className="underline underline-offset-2 hover:text-foreground">
            privacy
          </a>
          <a href="/terms" className="underline underline-offset-2 hover:text-foreground">
            terms
          </a>
        </p>
      </div>
    </Sheet>
  )
}
