'use client'

import { Plus, Search, X } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'

import { AdSlot } from '@/components/ads/ad-slot'
import { SponsoredCollection } from '@/components/ads/sponsored-collection'
import { SponsoredQuestCard } from '@/components/ads/sponsored-quest-card'
import { useAdManager } from '@/components/ads/ad-manager'
import { effectiveEveryN } from '@/lib/ads/selection'
import { FEED_FILTERS, type FeedFilter } from '@/lib/sidequest/library'
import { resolveDailyQuests, resolveUserQuests, useSideQuest, type ResolvedQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { QuestCard } from './quest-card'
import { QuestDetailSheet } from './quest-detail-sheet'

function matchesQuery(quest: ResolvedQuest, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return quest.title.toLowerCase().includes(needle) || quest.premise.toLowerCase().includes(needle)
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
  const today = useMemo(() => resolveDailyQuests(state), [state])
  const mine = useMemo(() => resolveUserQuests(state), [state])

  const organic = useMemo(() => {
    if (filter === 'For You') return [...mine, ...today].filter((quest) => matchesQuery(quest, query))
    const tag = filter === 'IRL' ? 'irl' : 'chaos'
    return today.filter((quest) => quest.tags.includes(tag) && matchesQuery(quest, query))
  }, [filter, mine, query, today])

  const allQuests = useMemo(() => [...mine, ...today], [mine, today])
  const openQuest = openQuestId ? allQuests.find((quest) => quest.id === openQuestId) ?? null : null

  const clearFilters = () => {
    setFilter('For You')
    setQuery('')
  }

  return (
    <div className="sq-rise px-5 pb-6 pt-5">
      <header className="flex items-center justify-between gap-3">
        <h1 className="sq-display text-[34px] leading-none">Quest Feed</h1>
        <button
          type="button"
          aria-label={searchOpen ? 'Close quest search' : 'Search quests'}
          aria-expanded={searchOpen}
          onClick={() => {
            setSearchOpen((open) => !open)
            if (searchOpen) setQuery('')
          }}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition hover:bg-card active:translate-y-px"
        >
          {searchOpen ? <X className="size-6" strokeWidth={2.6} aria-hidden="true" /> : <Search className="size-6" strokeWidth={2.6} aria-hidden="true" />}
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
            className="h-12 w-full rounded-full border-2 border-card-line bg-card px-4 text-[14px] font-medium text-foreground placeholder:text-muted-foreground"
          />
        </div>
      ) : null}

      <div role="group" aria-label="Filter quests" className="mt-4 flex gap-2">
        {FEED_FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={cn(
              'min-h-10 flex-1 rounded-full px-4 text-[14px] font-bold transition active:translate-y-px',
              filter === item ? 'bg-lime text-lime-ink sq-card-shadow' : 'bg-card text-card-foreground sq-card-shadow hover:bg-muted',
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-3" data-testid="quest-feed">
        {organic.length === 0 ? (
          <div className="rounded-card border-2 border-dashed border-border bg-card p-6 text-center">
            <p className="sq-display text-[20px]">nothing found. suspiciously quiet.</p>
            <p className="mt-1 text-[13px] font-medium leading-relaxed text-muted-foreground">
              Try a different word, or write the quest yourself.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-11 rounded-full border-2 border-card-line bg-card px-4 text-[12px] font-bold uppercase tracking-wide transition hover:bg-muted"
              >
                reset filters
              </button>
              <button
                type="button"
                onClick={onCreateQuest}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lime px-4 text-[12px] font-bold uppercase tracking-wide text-lime-ink ring-2 ring-card-line transition hover:brightness-95"
              >
                <Plus className="size-4" strokeWidth={2.8} aria-hidden="true" />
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
                  onStart={() => setOpenQuestId(quest.id)}
                  onToggleSave={() => {
                    actions.toggleSaved(quest.yours ? quest.id : quest.templateId)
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

      {filter === 'For You' && !query ? (
        <p className="mt-5 text-center text-[12.5px] font-medium leading-relaxed text-muted-foreground">
          {today.length} fresh quests drop every midnight, picked for your domains.
          <br />
          finish any of them and your streak stays alive.
        </p>
      ) : null}

      <QuestDetailSheet quest={openQuest} onClose={() => setOpenQuestId(null)} notify={notify} onStartFocus={onStartFocus} />
    </div>
  )
}
