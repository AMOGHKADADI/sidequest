import type { ReactNode } from 'react'

import { CrownDoodle, ScribbleDoodle } from '@/components/sidequest/doodles'
import { cn } from '@/lib/utils'

export function AuthWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span className="sq-display relative text-[21px] leading-none tracking-[-0.04em]">
        <span className="sq-highlight">SIDE</span>QUEST
      </span>
      <CrownDoodle className="h-4 w-6 -rotate-6" />
    </span>
  )
}

/** Two-step progress rail used by the display-name and email-preference screens. */
export function AuthProgress({ current, total = 2 }: { current: number; total?: number }) {
  return (
    <div className="mt-3 flex gap-1.5 px-5" aria-hidden="true">
      {Array.from({ length: total }).map((_, index) => (
        <span
          key={index}
          className={cn('h-1.5 flex-1 rounded-full transition-colors', index < current ? 'bg-foreground' : 'bg-border')}
        />
      ))}
    </div>
  )
}

/**
 * Same poster backdrop and rounded phone card as the main app, so signing in feels like the
 * first screen of SideQuest rather than a separate login product bolted on top.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center bg-backdrop font-sans text-foreground lg:justify-center lg:py-6">
      <header className="hidden w-full max-w-[900px] shrink-0 flex-col items-center px-6 pb-5 lg:flex">
        <div className="flex items-end gap-2">
          <span className="sq-display relative text-[64px] leading-none tracking-[-0.04em]">
            <span className="sq-highlight">SIDE</span>QUEST
          </span>
          <CrownDoodle className="mb-1 h-12 w-16 -rotate-6 sq-wiggle" />
        </div>
        <p className="mt-1 text-[12px] font-bold uppercase tracking-[0.34em] text-foreground">
          the gen z planner for real life
        </p>
        <ScribbleDoodle className="mt-3 text-lime" />
      </header>

      <div className="relative flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-background sm:h-[min(900px,calc(100dvh-2rem))] sm:rounded-[44px] sm:border-[3px] sm:border-card-line sm:shadow-[0_34px_90px_-34px_rgba(24,12,64,0.55)] lg:h-[min(900px,calc(100dvh-232px))]">
        {children}
      </div>
    </div>
  )
}
