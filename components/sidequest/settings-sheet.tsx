'use client'

import { Check, Download, Monitor, Moon, Sun, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { AdSettings } from '@/components/ads/ad-settings'
import { STATE_STORAGE_KEY, useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Sheet } from './sheet'

const THEMES = [
  { id: 'system', label: 'System', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
] as const

interface SettingsSheetProps {
  open: boolean
  onClose: () => void
  notify: (message: string) => void
}

/** Settings is a protected surface: it hosts AdSettings, never an ad slot. */
export function SettingsSheet({ open, onClose, notify }: SettingsSheetProps) {
  const { state, actions, theme, setTheme } = useSideQuest()
  const [name, setName] = useState(state.profile.name)
  const [statusLabel, setStatusLabel] = useState(state.profile.statusLabel)
  const [confirmReset, setConfirmReset] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(state.profile.name)
    setStatusLabel(state.profile.statusLabel)
    setConfirmReset(false)
  }, [open, state.profile.name, state.profile.statusLabel])

  const saveProfile = () => {
    actions.setProfile({ name, statusLabel })
    notify('saved. future-you says thanks.')
  }

  const exportData = () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), app: 'SideQuest 2027', data: state }, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'sidequest-data-export.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    notify('export downloaded. it never leaves your device.')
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

  return (
    <Sheet open={open} onClose={onClose} title="settings" eyebrow="the boring-but-important stuff" surface="settings">
      <div className="flex flex-col gap-4">
        <section aria-labelledby="profile-settings-title" className="rounded-tile border border-card-line bg-card p-4 text-card-foreground">
          <h3 id="profile-settings-title" className="text-sm font-bold">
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
                maxLength={30}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm text-foreground"
              />
            </div>
            <div>
              <label htmlFor="profile-status" className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                currently
              </label>
              <input
                id="profile-status"
                value={statusLabel}
                maxLength={40}
                placeholder="trying"
                onChange={(event) => setStatusLabel(event.target.value)}
                className="mt-1 h-11 w-full rounded-tile border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground"
              />
            </div>
            <button
              type="button"
              onClick={saveProfile}
              disabled={name === state.profile.name && statusLabel === state.profile.statusLabel}
              className="min-h-11 rounded-btn bg-primary px-4 text-xs font-bold uppercase tracking-wide text-primary-foreground transition hover:brightness-95 disabled:opacity-45"
            >
              save profile
            </button>
          </div>
        </section>

        <section aria-labelledby="appearance-title" className="rounded-tile border border-card-line bg-card p-4 text-card-foreground">
          <h3 id="appearance-title" className="text-sm font-bold">
            Appearance
          </h3>
          <div role="radiogroup" aria-labelledby="appearance-title" className="mt-3 grid grid-cols-3 gap-2">
            {THEMES.map((item) => {
              const Icon = item.icon
              const active = theme === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(item.id)}
                  className={cn(
                    'flex min-h-12 items-center justify-center gap-1.5 rounded-tile border px-2 text-xs font-bold transition active:translate-y-px',
                    active
                      ? 'border-card-line bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-muted',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {item.label}
                </button>
              )
            })}
          </div>
        </section>

        <AdSettings />

        <section aria-labelledby="data-title" className="rounded-tile border border-card-line bg-card p-4 text-card-foreground">
          <h3 id="data-title" className="text-sm font-bold">
            Your data
          </h3>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
            This prototype keeps your quests, notes and money entries on this device only. There is no account
            or cloud sync yet, so export before switching devices.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={exportData}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-btn border border-card-line bg-background px-4 text-xs font-bold uppercase tracking-wide text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <Download className="size-4" aria-hidden="true" />
              export my data (json)
            </button>
            <button
              type="button"
              onClick={resetAll}
              className={cn(
                'inline-flex min-h-11 items-center justify-center gap-2 rounded-btn border px-4 text-xs font-bold uppercase tracking-wide transition active:translate-y-px',
                confirmReset
                  ? 'border-card-line bg-destructive text-destructive-foreground'
                  : 'border-border bg-background text-foreground hover:bg-muted',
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
                className="min-h-11 rounded-btn px-4 text-xs font-bold uppercase tracking-wide text-muted-foreground"
              >
                cancel
              </button>
            ) : null}
          </div>
        </section>

        <p className="pb-2 text-center text-[11px] leading-snug text-muted-foreground">
          SideQuest 2027 prototype · plan · do · crash · recover · repeat
        </p>
      </div>
    </Sheet>
  )
}
