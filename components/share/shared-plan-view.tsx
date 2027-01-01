'use client'

import { RotateCcw } from 'lucide-react'
import { useState } from 'react'

import type { SharedSnapshot } from '@/lib/sidequest/share'

import { ShareCard } from './share-card'

/**
 * Public, read-only view of a shared plan. Visitors can tick boxes for themselves —
 * those ticks live only in this tab and never touch the original planner.
 */
export function SharedPlanView({ snapshot, siteUrl }: { snapshot: SharedSnapshot; siteUrl: string }) {
  const interactive = snapshot.kind !== 'timetable' && snapshot.tasks.length > 0
  const [ticked, setTicked] = useState<boolean[]>(() => snapshot.tasks.map((task) => task.done))
  const [touched, setTouched] = useState(false)

  const toggle = (index: number) => {
    setTicked((previous) => {
      const base = previous.length === snapshot.tasks.length ? previous : snapshot.tasks.map((task) => task.done)
      const next = [...base]
      next[index] = !next[index]
      return next
    })
    setTouched(true)
  }

  const reset = () => {
    setTicked(snapshot.tasks.map((task) => task.done))
    setTouched(false)
  }

  return (
    <div>
      <ShareCard
        snapshot={snapshot}
        variant="full"
        ticked={interactive ? ticked : undefined}
        onToggle={interactive ? toggle : undefined}
        siteUrl={siteUrl}
        className="shadow-[0_36px_80px_-42px_rgba(24,12,64,0.6)]"
      />
      {interactive ? (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1.5">
          <p className="text-pretty text-[12px] font-bold text-foreground/70">
            tap any box to tick it off as you go. your ticks stay in this tab and never change the original.
          </p>
          {touched ? (
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 border-card-line bg-card px-3 text-[12px] font-extrabold text-foreground transition hover:bg-muted active:translate-y-px"
            >
              <RotateCcw className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
              reset ticks
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
