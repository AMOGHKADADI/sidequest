'use client'

import { Plus, Search, X } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'

import { AdSlot } from '@/components/ads/ad-slot'
import { SponsoredCollection } from '@/components/ads/sponsored-collection'
import { SponsoredQuestCard } from '@/components/ads/sponsored-quest-card'
import { useAdManager } from '@/components/ads/ad-manager'
import { FEED_FILTERS, type FeedFilter } from '@/lib/sidequest/library'
import { resolveFeedQuests } from '@/lib/sidequest/store'
import { effectiveEveryN } from '@/lib/ads/selection'
import { cn } from '@/lib/utils'

import { QuestCard } from './quest-card'
import { QuestDetailSheet } from './quest-detail-sheet'
import { useSideQuest } from '@/lib/sidequest/store'

function matchesQuery(title: string, premise: string, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return title.toLowerCase().includes(needle) || premise.toLowerCase().includes(needle)
}

interface QuestsScreenProps {
  notify: (message: string) => void
  onCreateQuest: () => void
  onStartFocus: (label: string) => void
}

/**
 * Quest Feed with data-driven sponsored placements.
 *
 * Ad slots are mounted after every Nth organic card and as a separate
 * discovery module at the end of the feed. With ads disabled (the default) all
 * AdSlots return null, so the feed's DOM is identical to a no-ads build.
 */
export function QuestsScreen({ notify, onCreateQuest, onStartFocus }: QuestsScreenProps) {
  const { state, actions } = useSideQuest()
  const ads = useAdManager()
  const [filter, setFilter] = useState<FeedFilter>('For You')
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [openQuestId, setOpenQuestId] = useState<string | null>(null)

  const everyN = effectiveEveryN(ads.config, 'quest_feed_card')
  const resolved = useMemo(() => resolveFeedQuests(state), [state])
  const organic = useMemo(
    () => resolved.filter((quest) => quest.filters.includes(filter) && matchesQuery(quest.title, quest.premise, query)),
    [resolved, filter, query],
  )
  const openQuest = openQuestId ? resolved.find((quest) => quest.id === openQuestId) ?? null : null

  const clearFilters = () => {
    setFilter('For You')
    setQuery('')
  }

  return (
    <div className="sq-rise">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            pick a quest. any quest.
          </p>
          <h1 className="sq-display mt-1 text-[32px] sm:text-[38px]">Quest Feed</h1>
        </div>
        <button
          type="button"
          aria-label={searchOpen ? 'Close quest search' : 'Search quests'}
          aria-expanded={searchOpen}
          onClick={() => {
            setSearchOpen((open) => !open)
            if (searchOpen) setQuery('')
          }}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-card-line bg-card text-card-foreground transition hover:bg-muted active:translate-y-px"
        >
          {searchOpen ? <X className="size-4" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
        </button>
      </header>

      {searchOpen ? (
        <div className="mt-3">
          <label htmlFor="quest-search" className="sr-only">
            Search quests
          </label>
          <input
            id="quest-search"
            type="search"
            value={query}
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            placeholder="search quests, e.g. email, money, grass"
            className="h-12 w-full rounded-btn border border-card-line bg-card px-4 text-sm text-card-foreground placeholder:text-muted-foreground"
          />
        </div>
      ) : null}

      <div
        role="group"
        aria-label="Filter quests"
        className="sq-no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1"
      >
        {FEED_FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={cn(
              'min-h-11 shrink-0 rounded-full border px-4 text-sm font-bold transition active:translate-y-px',
              filter === item
                ? 'border-card-line bg-primary text-primary-foreground'
                : 'border-border bg-card text-card-foreground hover:bg-muted',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3" data-testid="quest-feed">
        {organic.length === 0 ? (
          <div className="rounded-card border border-dashed border-border bg-card p-6 text-center">
            <p className="sq-display text-lg">nothing found. suspiciously quiet.</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              Try a different word, or write the quest yourself.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-11 rounded-btn border border-card-line bg-background px-4 text-xs font-bold uppercase tracking-wide transition hover:bg-muted"
              >
                reset filters
              </button>
              <button
                type="button"
                onClick={onCreateQuest}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-btn bg-primary px-4 text-xs font-bold uppercase tracking-wide text-primary-foreground transition hover:brightness-95"
              >
                <Plus className="size-4" aria-hidden="true" />
                create a quest
              </button>
            </div>
          </div>
        ) : (
          organic.map((quest, index) => {
            const afterCount = index + 1
            const slotIndex = afterCount / everyN
            const showSlotCandidate = afterCount % everyN === 0
            return (
              <Fragment key={quest.id}>
                <QuestCard
                  quest={quest}
                  onOpen={() => setOpenQuestId(quest.id)}
                  onStart={() => {
                    actions.startQuest(quest.id)
                    setOpenQuestId(quest.id)
                  }}
                  onToggleSave={() => {
                    actions.toggleSaved(quest.id)
                    notify(quest.saved ? 'removed from saved.' : 'saved for later.')
                  }}
                />
                {showSlotCandidate ? (
                  <AdSlot
                    key={`quest_feed_card:${slotIndex}`}
                    placement="quest_feed_card"
                    surface="quests_feed"
                    slotIndex={slotIndex}
                    organicCount={organic.length}
                  >
                    {(campaign) => <SponsoredQuestCard campaign={campaign} slotIndex={slotIndex} />}
                  </AdSlot>
                ) : null}
              </Fragment>
            )
          })
        )}

        <AdSlot placement="quest_feed_collection" surface="quests_discovery" slotIndex={1}>
          {(campaign) => <SponsoredCollection campaign={campaign} slotIndex={1} />}
        </AdSlot>
      </div>

      <QuestDetailSheet
        quest={openQuest}
        onClose={() => setOpenQuestId(null)}
        notify={notify}
        onStartFocus={onStartFocus}
      />
    </div>
  )
}
