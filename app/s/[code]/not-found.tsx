import { ArrowRight } from 'lucide-react'
import Link from 'next/link'

export default function ShareNotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-backdrop font-sans text-foreground">
      <header className="mx-auto flex w-full max-w-[1000px] items-center px-4 pt-5 sm:px-8">
        <Link href="/" aria-label="SideQuest — home" className="inline-flex items-end">
          <span className="sq-display text-[26px] leading-none tracking-[-0.03em] sm:text-[30px]">
            <span className="sq-highlight">SIDE</span>QUEST
          </span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center px-5 py-12 text-center">
        <span className="inline-flex -rotate-2 items-center rounded-lg border-2 border-card-line bg-card px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.12em] shadow-[2px_2px_0_0_var(--card-line)]">
          404 · link not live
        </span>
        <h1 className="sq-display mt-4 text-balance text-[44px] leading-[0.92] sm:text-[56px]">this link isn&apos;t live anymore.</h1>
        <p className="mt-4 max-w-[390px] text-pretty text-[14px] font-medium leading-relaxed text-muted-foreground">
          whoever shared it may have turned it off, or it reached its expiry date. ask them for a fresh link — or start a plan of your own in about a minute.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-card-line bg-foreground px-6 text-[14px] font-extrabold text-background transition hover:opacity-90 active:translate-y-px"
        >
          open SideQuest
          <ArrowRight className="size-4" strokeWidth={3} aria-hidden="true" />
        </Link>
      </main>
    </div>
  )
}
