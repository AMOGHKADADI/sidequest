'use client'

import { BarChart3, Compass, House, Plus, User } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { AdConsentManager } from '@/components/ads/ad-consent-manager'
import { cn } from '@/lib/utils'

import { CreateSheet, type CreateKind } from './create-sheet'
import { FocusTimer } from './focus-timer'
import { HomeScreen } from './home-screen'
import { MoneySheet, NotesSheet } from './library-panels'
import { MeScreen } from './me-screen'
import { QuestsScreen } from './quests-screen'
import { RecapScreen } from './recap-screen'
import { SettingsSheet } from './settings-sheet'

type Tab = 'home' | 'quests' | 'recap' | 'me'

const NAV_ITEMS: { tab: Tab; label: string; icon: typeof House }[] = [
  { tab: 'home', label: 'home', icon: House },
  { tab: 'quests', label: 'quests', icon: Compass },
  { tab: 'recap', label: 'recap', icon: BarChart3 },
  { tab: 'me', label: 'me', icon: User },
]

const STICKERS = ['plan', 'do', 'crash', 'recover', 'repeat']

export function SideQuestApp() {
  const [tab, setTab] = useState<Tab>('home')
  const [createOpen, setCreateOpen] = useState(false)
  const [createKind, setCreateKind] = useState<CreateKind | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [moneyOpen, setMoneyOpen] = useState(false)
  const [focus, setFocus] = useState<{ key: number; label?: string } | null>(null)
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now(), message })
    if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3600)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current !== undefined) window.clearTimeout(toastTimer.current)
    }
  }, [])

  const changeTab = (next: Tab) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }

  const openCreate = (kind: CreateKind | null = null) => {
    setCreateKind(kind)
    setCreateOpen(true)
  }

  const openFocus = (label?: string) => {
    setFocus({ key: Date.now(), label })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background font-sans text-foreground">
      <a
        href="#sidequest-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="mx-auto hidden w-full max-w-[1040px] items-center justify-between gap-6 px-8 pb-5 pt-7 lg:flex">
        <p className="sq-display text-[28px] leading-none">
          sidequest
          <span className="ml-1.5 align-top font-sans text-[10px] font-bold tracking-[0.22em] text-muted-foreground">
            2027
          </span>
        </p>
        <ul className="flex items-center gap-2" aria-label="SideQuest mantra">
          {STICKERS.map((word, index) => (
            <li
              key={word}
              className={cn(
                'rounded-full border border-card-line px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em]',
                index === 1 ? 'sq-tape -rotate-2' : 'bg-card text-card-foreground',
              )}
            >
              {word}
            </li>
          ))}
        </ul>
      </header>

      <main id="sidequest-main" className="mx-auto w-full max-w-[560px] flex-1 px-4 pb-12 pt-5 sm:px-5">
        {tab === 'home' ? (
          <HomeScreen onStartFocus={() => openFocus()} onOpenSettings={() => setSettingsOpen(true)} notify={notify} />
        ) : null}
        {tab === 'quests' ? (
          <QuestsScreen notify={notify} onCreateQuest={() => openCreate('quest')} onStartFocus={(label) => openFocus(label)} />
        ) : null}
        {tab === 'recap' ? <RecapScreen notify={notify} /> : null}
        {tab === 'me' ? (
          <MeScreen
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenNotes={() => setNotesOpen(true)}
            onOpenMoney={() => setMoneyOpen(true)}
            notify={notify}
          />
        ) : null}
      </main>

      <nav
        aria-label="Primary"
        className="sticky bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85"
      >
        <div className="mx-auto flex w-full max-w-[560px] items-end gap-1 px-3 pb-[calc(0.45rem+env(safe-area-inset-bottom))] pt-1.5 sm:px-5">
          {NAV_ITEMS.slice(0, 2).map((item) => (
            <NavButton key={item.tab} item={item} active={tab === item.tab} onSelect={() => changeTab(item.tab)} />
          ))}

          <button
            type="button"
            onClick={() => openCreate(null)}
            aria-label="Create something new"
            className="flex min-w-[58px] flex-1 flex-col items-center gap-1"
          >
            <span className="flex size-12 -translate-y-1 items-center justify-center rounded-2xl border border-card-line bg-foreground text-background shadow-md transition hover:opacity-90 active:translate-y-0">
              <Plus className="size-5" aria-hidden="true" />
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted-foreground">create</span>
          </button>

          {NAV_ITEMS.slice(2).map((item) => (
            <NavButton key={item.tab} item={item} active={tab === item.tab} onSelect={() => changeTab(item.tab)} />
          ))}
        </div>
      </nav>

      <CreateSheet
        open={createOpen}
        initialKind={createKind}
        onClose={() => {
          setCreateOpen(false)
          setCreateKind(null)
        }}
        notify={notify}
      />
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} notify={notify} />
      <NotesSheet open={notesOpen} onClose={() => setNotesOpen(false)} notify={notify} />
      <MoneySheet open={moneyOpen} onClose={() => setMoneyOpen(false)} notify={notify} />

      {focus ? (
        <FocusTimer key={focus.key} initialLabel={focus.label} onClose={() => setFocus(null)} notify={notify} />
      ) : null}

      <AdConsentManager />

      {toast ? (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="sq-rise pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-[70] mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-full border border-card-line bg-foreground px-4 py-2.5 text-center text-[13px] font-semibold text-background shadow-lg"
        >
          {toast.message}
        </div>
      ) : null}
    </div>
  )
}

function NavButton({
  item,
  active,
  onSelect,
}: {
  item: (typeof NAV_ITEMS)[number]
  active: boolean
  onSelect: () => void
}) {
  const Icon = item.icon
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'page' : undefined}
      className="group flex min-h-[58px] min-w-[58px] flex-1 flex-col items-center gap-1 py-0.5"
    >
      <span
        className={cn(
          'flex h-8 w-14 items-center justify-center rounded-full transition',
          active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground group-hover:bg-muted group-hover:text-foreground',
        )}
      >
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <span
        className={cn(
          'text-[10.5px] font-bold uppercase tracking-[0.08em]',
          active ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {item.label}
      </span>
    </button>
  )
}
