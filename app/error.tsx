'use client'

import { RotateCw } from 'lucide-react'

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">sidequest hit a snag</p>
      <h1 className="sq-display text-balance text-[32px] leading-[0.98]">we couldn’t load your arc just now.</h1>
      <p className="max-w-sm text-pretty text-[14px] leading-relaxed text-muted-foreground">
        Nothing you saved was changed. This is usually a short connection hiccup with the database — try again in a
        moment.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-[14px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
      >
        <RotateCw className="size-4" aria-hidden="true" />
        try again
      </button>
    </main>
  )
}
