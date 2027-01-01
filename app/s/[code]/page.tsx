import { ArrowRight, Check, Share2 } from 'lucide-react'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { after } from 'next/server'

import { CopyLinkButton } from '@/components/share/copy-link-button'
import { SharedPlanView } from '@/components/share/shared-plan-view'
import { getPublicShare, recordShareView } from '@/lib/share/share.server'
import { describeShare, SHARE_KIND_META } from '@/lib/sidequest/share'

export const dynamic = 'force-dynamic'

type PageProps = { params: Promise<{ code: string }> }

async function siteOrigin(): Promise<string> {
  const store = await headers()
  const host = (store.get('x-forwarded-host') ?? store.get('host') ?? '').split(',')[0].trim()
  if (!host) return ''
  const forwardedProto = store.get('x-forwarded-proto')?.split(',')[0]?.trim()
  const local = host.startsWith('localhost') || host.startsWith('127.0.0.1')
  return `${forwardedProto || (local ? 'http' : 'https')}://${host}`
}

const PERKS = [
  'to-do lists with priorities, deadlines and subtasks',
  'a weekly timetable you can drag and snap into place',
  'one link to share any list — exactly like this one',
]

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params
  const share = await getPublicShare(code).catch(() => null)
  if (!share) {
    return { title: 'This link is not live — SideQuest', robots: { index: false, follow: false } }
  }
  const origin = await siteOrigin()
  const imagePath = `/api/shares/${code}/image`
  const imageUrl = origin ? `${origin}${imagePath}` : imagePath
  const title = `${share.snapshot.title} · shared by ${share.snapshot.author} — SideQuest`
  const description = describeShare(share.snapshot)
  const absolute = origin ? `${origin}/s/${code}` : undefined

  return {
    metadataBase: origin ? new URL(origin) : undefined,
    title,
    description,
    robots: { index: false, follow: false },
    alternates: absolute ? { canonical: absolute } : undefined,
    openGraph: {
      type: 'website',
      siteName: 'SideQuest',
      title,
      description,
      url: absolute,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: `${share.snapshot.title} — shared on SideQuest` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [imageUrl],
    },
  }
}

export default async function SharedPlanPage({ params }: PageProps) {
  const { code } = await params
  const share = await getPublicShare(code).catch(() => null)
  if (!share) notFound()

  after(() => {
    recordShareView(code).catch(() => undefined)
  })

  const origin = await siteOrigin()
  const absoluteUrl = `${origin}/s/${code}`
  const siteUrl = `${origin.replace(/^https?:\/\//, '') || 'sidequest'}/s/${code}`
  const snapshot = share.snapshot

  return (
    <div className="min-h-dvh bg-backdrop font-sans text-foreground">
      <a
        href="#shared-plan"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[80] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-foreground"
      >
        Skip to the shared plan
      </a>

      <header className="mx-auto flex w-full max-w-[1000px] items-center justify-between gap-2 px-4 pb-1 pt-5 sm:px-8">
        <Link href="/" aria-label="SideQuest — make your own" className="inline-flex items-end">
          <span className="sq-display text-[26px] leading-none tracking-[-0.03em] sm:text-[30px]">
            <span className="sq-highlight">SIDE</span>QUEST
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <CopyShareLink url={absoluteUrl} />
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-card-line bg-lime px-4 text-[12.5px] font-extrabold text-lime-ink transition hover:brightness-95 active:translate-y-px"
          >
            make your own
            <ArrowRight className="size-3.5" strokeWidth={3} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main id="shared-plan" className="mx-auto w-full max-w-[1000px] px-4 pb-14 pt-4 sm:px-8">
        <div className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 px-0.5">
          <span className="inline-flex -rotate-2 items-center gap-1.5 rounded-lg border-2 border-card-line bg-card px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.1em] shadow-[2px_2px_0_0_var(--card-line)]">
            <Share2 className="size-3.5" strokeWidth={3} aria-hidden="true" />
            {SHARE_KIND_META[snapshot.kind].label} · shared with you
          </span>
          <span className="text-[12px] font-bold text-foreground/60">no account needed to look around.</span>
        </div>

        <SharedPlanView snapshot={snapshot} siteUrl={siteUrl} />

        <section
          aria-labelledby="share-cta"
          className="mt-10 overflow-hidden rounded-[30px] border-[3px] border-card-line bg-foreground px-5 py-7 text-background sm:mt-14 sm:rounded-[38px] sm:px-10 sm:py-10"
        >
          <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-[540px]">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-lime">your turn</p>
              <h2 id="share-cta" className="sq-display mt-2 text-balance text-[38px] leading-[0.94] sm:text-[52px]">
                a plan this clear, <span className="text-lime">for your own life.</span>
              </h2>
              <p className="mt-3 max-w-[460px] text-pretty text-[14px] font-medium leading-relaxed text-background/70">
                {"SideQuest is the planner for real life: to-do lists that don't feel like homework, a timetable you can drag around, and tiny daily quests that keep your streak alive."}
              </p>
              <ul className="mt-5 flex flex-col gap-2">
                {PERKS.map((perk) => (
                  <li key={perk} className="flex items-start gap-2.5 text-[13px] font-bold leading-snug">
                    <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-lime text-lime-ink">
                      <Check className="size-3" strokeWidth={3.6} aria-hidden="true" />
                    </span>
                    {perk}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2 lg:items-end">
              <Link
                href="/"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-background bg-lime px-6 text-[15px] font-extrabold text-lime-ink transition hover:brightness-95 active:translate-y-px"
              >
                start your sidequest
                <ArrowRight className="size-4" strokeWidth={3} aria-hidden="true" />
              </Link>
              <p className="text-[11.5px] font-bold text-background/60">free · works in your browser · no download</p>
            </div>
          </div>
        </section>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px] font-bold text-foreground/55">
          <span>SIDEQUEST — the gen z planner for real life</span>
          <span>plan · do · crash · recover · repeat</span>
        </footer>
      </main>
    </div>
  )
}

function CopyShareLink({ url }: { url: string }) {
  return <CopyLinkButton url={url} label="copy link" copiedLabel="link copied" className="hidden sm:inline-flex" iconOnly={false} />
}
