'use client'

import { Check, Flag, House, ListTodo, Plus, User } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { AdConsentManager } from '@/components/ads/ad-consent-manager'
import type { AccountSummary } from '@/lib/auth/types'
import { localDateKey } from '@/lib/sidequest/plan'
import { collectPlannerReminders } from '@/lib/sidequest/planner'
import { buildNudges, useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { CreateScreen, type CreateKind } from './create-screen'
import { CrownDoodle, ScribbleDoodle } from './doodles'
import { FocusTimer } from './focus-timer'
import { HomeScreen } from './home-screen'
import { EventsSheet, MoneySheet, NotesSheet } from './library-panels'
import { Mascot } from './mascot'
import { MeScreen } from './me-screen'
import { Onboarding } from './onboarding'
import { PlanScreen } from './planner/plan-screen'
import { QuestsScreen } from './quests-screen'
import { RecapScreen } from './recap-screen'
import { SettingsSheet } from './settings-sheet'

type Tab = 'home' | 'quests' | 'plan' | 'recap' | 'me'

const NAV_ITEMS: { tab: Tab; label: string; icon: typeof House }[] = [
  { tab: 'home', label: 'Home', icon: House },
  { tab: 'quests', label: 'Quests', icon: Flag },
  { tab: 'plan', label: 'Plan', icon: ListTodo },
  { tab: 'me', label: 'Me', icon: User },
]

const STICKERS = ['plan', 'do', 'crash', 'recover', 'repeat']

export function SideQuestApp({ account }: { account: AccountSummary }) {
  const { state, hydrated, actions } = useSideQuest()
  const [tab, setTab] = useState<Tab>('home')
  const [createOpen, setCreateOpen] = useState(false)
  const [createKind, setCreateKind] = useState<CreateKind | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [moneyOpen, setMoneyOpen] = useState(false)
  const [eventsOpen, setEventsOpen] = useState(false)
  const [focus, setFocus] = useState<{ key: number; label?: string } | null>(null)
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const scrollRef = useRef<HTMLDivElement>(null)

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now(), message })
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current)
    }
  }, [])

  // Daily browser nudge: fires once at the chosen local time while the tab is open.
  useEffect(() => {
    if (!hydrated || !state.onboarded || !state.answers.nudgeTime) return
    const time = state.answers.nudgeTime
    const tick = () => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
      const now = new Date()
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      if (hhmm !== time) return
      const today = localDateKey(now)
      try {
        if (window.localStorage.getItem('sidequest.nudge.sent') === today) return
        window.localStorage.setItem('sidequest.nudge.sent', today)
      } catch {
        // Storage blocked — the notification still fires once per mount.
      }
      const nudges = buildNudges(state, now)
      const body = nudges[0]?.text ?? 'your daily quests are live. pick one tiny thing.'
      try {
        new Notification('SideQuest — your arc is waiting', { body })
      } catch {
        // Some browsers require a service worker for notifications.
      }
    }
    tick()
    const interval = window.setInterval(tick, 30_000)
    return () => window.clearInterval(interval)
  }, [hydrated, state])

  // Task + timetable reminders: fire once per reminder while the app is open,
  // as a browser notification when allowed and as an in-app toast otherwise.
  useEffect(() => {
    if (!hydrated || !state.onboarded) return
    const tick = () => {
      const now = new Date()
      const due = collectPlannerReminders(state.planner, now)
      if (due.length === 0) return
      const today = localDateKey(now)
      const fired: { day: string; keys: string[] } = { day: today, keys: [] }
      try {
        const raw = window.localStorage.getItem('sidequest.planner.reminders')
        const parsed = raw ? (JSON.parse(raw) as { day?: unknown; keys?: unknown }) : null
        if (parsed && parsed.day === today && Array.isArray(parsed.keys)) {
          fired.keys = parsed.keys.filter((key): key is string => typeof key === 'string')
        }
      } catch {
        // Storage unavailable — dedupe falls back to this mount only.
      }
      let changed = false
      for (const reminder of due) {
        if (fired.keys.includes(reminder.key)) continue
        fired.keys.push(reminder.key)
        changed = true
        const body = `${reminder.title} — ${reminder.detail}`
        let shown = false
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('SideQuest reminder', { body })
            shown = true
          } catch {
            // Some browsers require a service worker; fall through to the toast.
          }
        }
        if (!shown) notify(`reminder: ${body}`)
      }
      if (changed) {
        try {
          window.localStorage.setItem('sidequest.planner.reminders', JSON.stringify(fired))
        } catch {
          // ignore
        }
      }
    }
    tick()
    const interval = window.setInterval(tick, 20_000)
    return () => window.clearInterval(interval)
  }, [hydrated, state.onboarded, state.planner, notify])

  const changeTab = (next: Tab) => {
    setTab(next)
    setCreateOpen(false)
    setCreateKind(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const openCreate = (kind: CreateKind | null = null) => {
    setCreateKind(kind)
    setCreateOpen(true)
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const openFocus = (label?: string) => {
    setFocus({ key: Date.now(), label })
  }

  return (
    <div className="flex min-h-dvh flex-col items-center bg-backdrop font-sans text-foreground lg:justify-center lg:py-6">
      {/* Poster header — only where there is room for it. */}
      <header className="hidden w-full max-w-[900px] shrink-0 flex-col items-center px-6 pb-5 lg:flex">
        <div className="flex items-end gap-2">
          <span className="sq-display relative text-[64px] leading-none tracking-[-0.04em]">
            <span className="sq-highlight">SIDE</span>QUEST
          </span>
          <CrownDoodle className="mb-1 h-12 w-16 -rotate-6 sq-wiggle" />
        </div>
        <p className="mt-1 text-[12px] font-bold uppercase tracking-[0.34em] text-foreground">the gen z planner for real life</p>
        <ul className="mt-4 flex items-center gap-2" aria-label="SideQuest mantra">
          {STICKERS.map((word, index) => (
            <li
              key={word}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.1em] text-lime-ink',
                index % 2 === 0 ? 'bg-lime -rotate-3' : 'bg-card rotate-2',
              )}
            >
              {word}
              <Check className="size-3" strokeWidth={3.4} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <ScribbleDoodle className="mt-3 text-lime" />
      </header>

      <div className="relative flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-background sm:h-[min(900px,calc(100dvh-2rem))] sm:rounded-[44px] sm:border-[3px] sm:border-card-line sm:shadow-[0_34px_90px_-34px_rgba(24,12,64,0.55)] lg:h-[min(900px,calc(100dvh-232px))]">
        {!hydrated ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-background" aria-label="Loading SideQuest">
            <Mascot variant="crown" className="w-24" />
            <p className="sq-display text-[22px]">sidequest</p>
          </div>
        ) : !state.onboarded ? (
          <Onboarding
            displayName={state.answers.name || 'legend'}
            onComplete={(answers) => {
              actions.completeOnboarding(answers)
              setTab('home')
            }}
          />
        ) : (
          <>
            <a
              href="#sidequest-main"
              className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[80] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-foreground"
            >
              Skip to content
            </a>

            <main
              id="sidequest-main"
              ref={scrollRef}
              className={cn(
                'sq-no-scrollbar min-h-0 flex-1 overflow-y-auto',
                createOpen ? 'bg-foreground text-background' : 'bg-background',
              )}
            >
              {createOpen ? (
                <CreateScreen
                  initialKind={createKind}
                  onClose={() => {
                    setCreateOpen(false)
                    setCreateKind(null)
                  }}
                  notify={notify}
                />
              ) : tab === 'home' ? (
                <HomeScreen
                  onStartFocus={() => openFocus()}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onGoQuests={() => changeTab('quests')}
                  onOpenPlan={() => changeTab('plan')}
                  notify={notify}
                />
              ) : tab === 'quests' ? (
                <QuestsScreen notify={notify} onCreateQuest={() => openCreate('quest')} onStartFocus={(label) => openFocus(label)} />
              ) : tab === 'plan' ? (
                <PlanScreen notify={notify} />
              ) : tab === 'recap' ? (
                <RecapScreen notify={notify} />
              ) : (
                <MeScreen
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenCreate={(kind) => openCreate(kind)}
                  onOpenNotes={() => setNotesOpen(true)}
                  onOpenMoney={() => setMoneyOpen(true)}
                  onOpenEvents={() => setEventsOpen(true)}
                  onOpenRecap={() => changeTab('recap')}
                  notify={notify}
                />
              )}
            </main>

            <nav
              aria-label="Primary"
              className={cn(
                'relative z-30 shrink-0 border-t-2 pb-[env(safe-area-inset-bottom)] transition-colors',
                createOpen ? 'border-background/15 bg-foreground text-background' : 'border-transparent bg-background text-foreground',
              )}
            >
              <div className="flex items-end gap-1 px-3 pb-2 pt-2">
                {NAV_ITEMS.slice(0, 2).map((item) => (
                  <NavButton key={item.tab} item={item} active={!createOpen && tab === item.tab} dark={createOpen} onSelect={() => changeTab(item.tab)} />
                ))}

                <button
                  type="button"
                  onClick={() => {
                    if (createOpen) {
                      setCreateOpen(false)
                      setCreateKind(null)
                    } else {
                      openCreate(null)
                    }
                  }}
                  aria-label={createOpen ? 'Close create' : 'Create something new'}
                  aria-expanded={createOpen}
                  className="flex min-h-[58px] min-w-[58px] flex-1 flex-col items-center justify-center gap-1"
                >
                  <span
                    className={cn(
                      'flex size-12 items-center justify-center rounded-full transition active:translate-y-px',
                      createOpen ? 'bg-lime text-lime-ink' : 'bg-foreground text-background',
                    )}
                  >
                    <Plus className={cn('size-6 transition-transform', createOpen && 'rotate-45')} strokeWidth={2.8} aria-hidden="true" />
                  </span>
                  <span className="sr-only">Create</span>
                </button>

                {NAV_ITEMS.slice(2).map((item) => (
                  <NavButton key={item.tab} item={item} active={!createOpen && tab === item.tab} dark={createOpen} onSelect={() => changeTab(item.tab)} />
                ))}
              </div>
            </nav>
          </>
        )}

        {toast ? (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className="sq-rise pointer-events-none absolute inset-x-0 bottom-[88px] z-[40] mx-auto w-fit max-w-[calc(100%-2rem)] rounded-full border-2 border-card-line bg-foreground px-4 py-2.5 text-center text-[13px] font-bold text-background shadow-lg"
          >
            {toast.message}
          </div>
        ) : null}
      </div>

      {state.onboarded ? (
        <>
          <SettingsSheet
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            notify={notify}
            account={account}
          />
          <NotesSheet open={notesOpen} onClose={() => setNotesOpen(false)} notify={notify} />
          <MoneySheet open={moneyOpen} onClose={() => setMoneyOpen(false)} notify={notify} />
          <EventsSheet open={eventsOpen} onClose={() => setEventsOpen(false)} notify={notify} />
          {focus ? <FocusTimer key={focus.key} initialLabel={focus.label} onClose={() => setFocus(null)} notify={notify} /> : null}
        </>
      ) : null}

      <AdConsentManager />
    </div>
  )
}

function NavButton({
  item,
  active,
  dark,
  onSelect,
}: {
  item: (typeof NAV_ITEMS)[number]
  active: boolean
  dark: boolean
  onSelect: () => void
}) {
  const Icon = item.icon
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'page' : undefined}
      className="group flex min-h-[58px] min-w-[58px] flex-1 flex-col items-center justify-center gap-0.5"
    >
      <span
        className={cn(
          'flex h-8 w-12 items-center justify-center rounded-full transition',
          active ? 'bg-lime text-lime-ink' : dark ? 'text-background/70 group-hover:bg-background/10' : 'text-foreground/70 group-hover:bg-muted',
        )}
      >
        <Icon className="size-[21px]" strokeWidth={2.4} aria-hidden="true" />
      </span>
      <span
        className={cn(
          'text-[10.5px] font-bold',
          active ? 'text-foreground' : dark ? 'text-background/70' : 'text-muted-foreground',
          active && 'text-foreground',
        )}
      >
        {item.label}
      </span>
    </button>
  )
}
