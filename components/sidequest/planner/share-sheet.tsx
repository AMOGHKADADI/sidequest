'use client'

import {
  Check,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Link2,
  ListTodo,
  QrCode,
  Send,
  Share2,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import useSWR from 'swr'

import { copyText } from '@/components/share/copy-link-button'
import { ShareCard } from '@/components/share/share-card'
import { Sheet } from '@/components/sidequest/sheet'
import { COLOR_STYLES, todayKey } from '@/lib/sidequest/planner'
import {
  SHARE_EXPIRY_CHOICES,
  SHARE_KIND_META,
  SHARE_KINDS,
  buildListShare,
  buildTodayShare,
  buildTimetableShare,
  shareAuthorName,
  type ShareKind,
  type SharedSnapshot,
} from '@/lib/sidequest/share'
import { useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

interface ShareItem {
  code: string
  kind: ShareKind
  title: string
  viewCount: number
  createdAt: string
  expiresAt: string | null
  lastViewedAt: string | null
  url: string
}

interface ShareSheetProps {
  open: boolean
  onClose: () => void
  notify: (message: string) => void
  initialKind?: ShareKind
  initialListId?: string
}

const KIND_ICONS: Record<ShareKind, typeof ListTodo> = {
  list: ListTodo,
  timetable: Clock3,
  today: Share2,
}

const KIND_PICKER_LABELS: Record<ShareKind, string> = {
  list: 'a list',
  timetable: 'timetable',
  today: 'today',
}

const CHIP_BUTTON =
  'inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full border-2 border-card-line bg-card px-2.5 text-[11.5px] font-extrabold text-foreground transition hover:bg-muted active:translate-y-px'

async function fetchShares(url: string): Promise<{ shares: ShareItem[] }> {
  const res = await fetch(url)
  if (!res.ok) throw new Error('failed to load links')
  return res.json()
}

function expiryLabel(expiresAt: string | null): string {
  if (!expiresAt) return 'never expires'
  const date = new Date(expiresAt)
  if (Number.isNaN(date.getTime())) return 'never expires'
  if (date.getTime() <= Date.now()) return 'expired'
  return `ends ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'plan'
  )
}

export function ShareSheet({ open, onClose, notify, initialKind = 'list', initialListId }: ShareSheetProps) {
  const { state } = useSideQuest()
  const planner = state.planner
  const author = shareAuthorName(state.answers.name)

  const [kind, setKind] = useState<ShareKind>(initialKind)
  const [listId, setListId] = useState(() =>
    initialListId && planner.lists.some((list) => list.id === initialListId) ? initialListId : (planner.lists[0]?.id ?? ''),
  )
  const [includeCompleted, setIncludeCompleted] = useState(true)
  const [expiryDays, setExpiryDays] = useState(0)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<ShareItem | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [qrData, setQrData] = useState<string | null>(null)
  const [revoking, setRevoking] = useState<string | null>(null)
  const [error, setError] = useState('')

  const { data, mutate, isLoading } = useSWR<{ shares: ShareItem[] }>(open ? '/api/shares' : null, fetchShares, {
    revalidateOnFocus: false,
  })
  const shares = data?.shares ?? []

  const preview = useMemo<SharedSnapshot | null>(() => {
    const options = { author, includeCompleted, today: todayKey() }
    if (kind === 'list') return buildListShare(planner, listId, options)
    if (kind === 'timetable') return buildTimetableShare(planner, options)
    return buildTodayShare(planner, options)
  }, [kind, listId, includeCompleted, planner, author])

  const hasContent = preview
    ? kind === 'timetable'
      ? preview.blocks.length > 0
      : preview.tasks.length + (kind === 'today' ? preview.blocks.length : 0) > 0
    : false

  useEffect(() => {
    if (!created?.url) {
      setQrData(null)
      return
    }
    let alive = true
    import('qrcode')
      .then((mod) =>
        mod.toDataURL(created.url, {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 480,
          color: { dark: '#121212', light: '#ffffff' },
        }),
      )
      .then((dataUrl) => {
        if (alive) setQrData(dataUrl)
      })
      .catch(() => {
        if (alive) setQrData(null)
      })
    return () => {
      alive = false
    }
  }, [created?.url])

  const create = async () => {
    if (!preview || !hasContent || creating) return
    setCreating(true)
    setError('')
    try {
      const res = await fetch('/api/shares', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ snapshot: preview, expiresInDays: expiryDays }),
      })
      const json = (await res.json().catch(() => null)) as { share?: ShareItem; message?: string } | null
      if (!res.ok || !json?.share) {
        setError(typeof json?.message === 'string' && json.message ? json.message : 'could not create the link. try again.')
        return
      }
      setCreated(json.share)
      setQrOpen(false)
      notify('link is live. send it anywhere.')
      void mutate()
    } catch {
      setError('you seem offline. try again in a second.')
    } finally {
      setCreating(false)
    }
  }

  const copyLink = async (item: ShareItem) => {
    const ok = await copyText(item.url)
    notify(ok ? 'link copied. paste it anywhere.' : 'could not copy — long-press the link to copy it.')
  }

  const shareNative = async (item: ShareItem) => {
    const payload: ShareData = {
      title: `${item.title} — SideQuest`,
      text: 'a plan from SideQuest',
      url: item.url,
    }
    try {
      const res = await fetch(`/api/shares/${item.code}/image`)
      if (res.ok) {
        const blob = await res.blob()
        const file = new File([blob], `sidequest-${slugify(item.title)}.png`, { type: 'image/png' })
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) payload.files = [file]
      }
    } catch {
      // Share the link alone when the card image is unavailable.
    }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(payload)
      } catch {
        // Cancelled share sheets are not errors.
      }
      return
    }
    await copyLink(item)
  }

  const downloadImage = async (item: ShareItem) => {
    try {
      const res = await fetch(`/api/shares/${item.code}/image`)
      if (!res.ok) throw new Error('image unavailable')
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `sidequest-${slugify(item.title)}-${item.code}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000)
      notify('image saved. drop it in the group chat.')
    } catch {
      notify('could not download the image — open the link instead.')
    }
  }

  const revoke = async (item: ShareItem) => {
    setRevoking(item.code)
    try {
      const res = await fetch(`/api/shares/${item.code}`, { method: 'DELETE' })
      if (!res.ok) {
        notify('could not turn that link off. try again.')
        return
      }
      if (created?.code === item.code) {
        setCreated(null)
        setQrOpen(false)
      }
      void mutate()
      notify('link turned off. it no longer opens.')
    } catch {
      notify('could not turn that link off. try again.')
    } finally {
      setRevoking(null)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="share your plan" eyebrow="send it to anyone">
      <div className="flex flex-col gap-5">
        {created ? (
          <section aria-label="Your new share link" className="sq-pop rounded-[26px] border-2 border-card-line bg-lime p-4 text-lime-ink">
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-lime-ink text-lime">
                <Check className="size-3.5" strokeWidth={3.6} aria-hidden="true" />
              </span>
              <p className="text-[11.5px] font-extrabold uppercase tracking-[0.16em]">your link is live</p>
            </div>
            <p className="sq-display mt-2 text-balance text-[22px] leading-[0.98]">{created.title}</p>

            <div className="mt-3 flex items-center gap-2 rounded-2xl border-2 border-card-line bg-background px-3 py-2">
              <Link2 className="size-4 shrink-0 text-muted-foreground" strokeWidth={2.6} aria-hidden="true" />
              <p className="min-w-0 flex-1 truncate font-mono text-[11.5px] font-semibold text-foreground">{created.url.replace(/^https?:\/\//, '')}</p>
              <button
                type="button"
                onClick={() => copyLink(created)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border-2 border-card-line bg-foreground px-3 text-[12px] font-extrabold text-background transition hover:opacity-90 active:translate-y-px"
              >
                <Copy className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                copy
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button type="button" onClick={() => void shareNative(created)} className={CHIP_BUTTON}>
                <Send className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                share
              </button>
              <button type="button" onClick={() => void downloadImage(created)} className={CHIP_BUTTON}>
                <Download className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                image
              </button>
              <button
                type="button"
                aria-pressed={qrOpen}
                onClick={() => setQrOpen((value) => !value)}
                className={cn(CHIP_BUTTON, qrOpen && 'bg-foreground text-background hover:bg-foreground')}
              >
                <QrCode className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                qr code
              </button>
            </div>

            {qrOpen ? (
              <div className="sq-rise mt-3 flex flex-col items-center gap-2 rounded-2xl border-2 border-card-line bg-card p-3 text-foreground">
                {qrData ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrData} alt={`QR code to open ${created.url}`} width={176} height={176} className="size-44 rounded-xl border-2 border-card-line/10" />
                ) : (
                  <div className="flex size-44 items-center justify-center rounded-xl border-2 border-dashed border-card-line/20 text-[12px] font-bold text-muted-foreground">
                    making the code…
                  </div>
                )}
                <p className="max-w-[240px] text-center text-[11.5px] font-bold leading-snug text-muted-foreground">
                  point a camera at it to open this plan on another phone.
                </p>
              </div>
            ) : null}

            <div className="mt-3 flex items-center justify-between gap-2 text-[12px] font-extrabold">
              <a href={created.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                open the public page
                <ExternalLink className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setCreated(null)
                  setQrOpen(false)
                  setError('')
                }}
                className="underline underline-offset-2"
              >
                make another link
              </button>
            </div>
          </section>
        ) : (
          <>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">what are we sharing?</p>
              <div role="group" aria-label="What to share" className="mt-2 grid grid-cols-3 gap-1.5">
                {SHARE_KINDS.map((option) => {
                  const Icon = KIND_ICONS[option]
                  const active = kind === option
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setKind(option)
                        setError('')
                      }}
                      className={cn(
                        'flex min-h-[66px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 text-[12px] font-extrabold transition active:translate-y-px',
                        active ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
                      )}
                    >
                      <Icon className={cn('size-[18px]', active ? 'text-lime' : 'text-foreground/70')} strokeWidth={2.6} aria-hidden="true" />
                      {KIND_PICKER_LABELS[option]}
                    </button>
                  )
                })}
              </div>
            </div>

            {kind === 'list' ? (
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">which list?</p>
                <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1 sq-no-scrollbar" role="group" aria-label="Pick a list">
                  {planner.lists.map((list) => {
                    const active = list.id === listId
                    const count = planner.tasks.filter((task) => task.listId === list.id).length
                    return (
                      <button
                        key={list.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setListId(list.id)}
                        className={cn(
                          'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border-2 px-3 text-[12px] font-bold transition active:translate-y-px',
                          active ? 'border-card-line bg-lime text-lime-ink' : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
                        )}
                      >
                        <span aria-hidden="true" className={cn('size-2.5 rounded-full border border-card-line/40', COLOR_STYLES[list.color].dot)} />
                        {list.name}
                        <span className={cn('rounded-full px-1.5 text-[10.5px] font-extrabold tabular-nums', active ? 'bg-lime-ink/10' : 'bg-muted')}>{count}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl border-2 border-card-line/15 bg-card p-3.5">
              {kind !== 'timetable' ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p id="share-completed-label" className="text-[13px] font-extrabold">
                      include ticked-off tasks
                    </p>
                    <p className="text-[11.5px] font-semibold leading-snug text-muted-foreground">shows how far along the list is.</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeCompleted}
                    aria-labelledby="share-completed-label"
                    onClick={() => setIncludeCompleted((value) => !value)}
                    className={cn(
                      'relative h-7 w-12 shrink-0 rounded-full border-2 border-card-line transition-colors',
                      includeCompleted ? 'bg-lime' : 'bg-muted',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-2 border-card-line bg-card transition-all',
                        includeCompleted ? 'left-[23px]' : 'left-[3px]',
                      )}
                    />
                  </button>
                </div>
              ) : null}

              <div className={cn(kind !== 'timetable' && 'mt-3 border-t-2 border-card-line/10 pt-3')}>
                <p id="share-expiry-label" className="text-[13px] font-extrabold">
                  stop working after
                </p>
                <div role="group" aria-labelledby="share-expiry-label" className="mt-2 flex gap-1.5">
                  {SHARE_EXPIRY_CHOICES.map((choice) => {
                    const active = expiryDays === choice.days
                    return (
                      <button
                        key={choice.days}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setExpiryDays(choice.days)}
                        className={cn(
                          'min-h-9 flex-1 rounded-full border-2 px-2 text-[11.5px] font-extrabold transition active:translate-y-px',
                          active ? 'border-card-line bg-foreground text-background' : 'border-card-line/15 bg-background text-foreground hover:bg-muted',
                        )}
                      >
                        {choice.short}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">a peek at what they see</p>
              <div className="relative mt-3">
                <div className="rounded-[26px] border-2 border-card-line/10 bg-backdrop p-2.5">
                  {preview ? (
                    <ShareCard snapshot={preview} variant="compact" />
                  ) : (
                    <div className="rounded-[20px] border-2 border-dashed border-card-line/25 bg-card px-4 py-8 text-center text-[12.5px] font-bold text-muted-foreground">
                      pick a list to preview it here.
                    </div>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className="absolute -top-2 right-6 rotate-3 rounded-md border-2 border-card-line bg-lime px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-lime-ink shadow-[2px_2px_0_0_var(--card-line)]"
                >
                  live preview
                </span>
              </div>
            </div>

            {!hasContent ? (
              <p className="rounded-2xl border-2 border-dashed border-card-line/25 bg-card px-3.5 py-3 text-[12px] font-bold leading-snug text-muted-foreground">
                {kind === 'timetable'
                  ? 'your timetable is empty. add a block first, then come back to share the week.'
                  : kind === 'today'
                    ? 'nothing is due today yet. add a task or block for today, then share it.'
                    : 'this list is empty. add a task first, then come back to share it.'}
              </p>
            ) : null}

            {error ? (
              <p role="alert" className="text-[12.5px] font-bold text-coral">
                {error}
              </p>
            ) : null}

            <div>
              <button
                type="button"
                onClick={() => void create()}
                disabled={!hasContent || creating}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border-2 border-card-line bg-lime px-4 text-[14.5px] font-extrabold text-lime-ink transition hover:brightness-95 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Share2 className="size-4" strokeWidth={2.8} aria-hidden="true" />
                {creating ? 'making your link…' : 'create share link'}
              </button>
              <p className="mt-2 text-center text-[11px] font-semibold leading-snug text-muted-foreground">
                anyone with the link can open this one snapshot. they never see the rest of your planner.
              </p>
            </div>
          </>
        )}

        <section aria-labelledby="your-links" className="border-t-2 border-card-line/10 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id="your-links" className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
              your links
            </h3>
            {shares.length > 0 ? (
              <span className="text-[11px] font-bold text-muted-foreground">
                {shares.length} live · {shares.reduce((sum, item) => sum + item.viewCount, 0)} view{shares.reduce((sum, item) => sum + item.viewCount, 0) === 1 ? '' : 's'}
              </span>
            ) : null}
          </div>

          {isLoading && shares.length === 0 ? (
            <div className="mt-2.5 h-[88px] animate-pulse rounded-2xl bg-muted" aria-hidden="true" />
          ) : shares.length === 0 ? (
            <p className="mt-2.5 rounded-2xl border-2 border-dashed border-card-line/20 px-3.5 py-3 text-[12px] font-bold leading-snug text-muted-foreground">
              no links yet. every link you make shows up here with its views — and you can turn it off whenever.
            </p>
          ) : (
            <ul className="mt-2.5 flex flex-col gap-2">
              {shares.map((item) => {
                const Icon = KIND_ICONS[item.kind] ?? Share2
                return (
                  <li
                    key={item.code}
                    className={cn(
                      'rounded-2xl border-2 bg-card p-3',
                      created?.code === item.code ? 'border-card-line' : 'border-card-line/15',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-card-line/15 bg-background">
                          <Icon className="size-4" strokeWidth={2.6} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-extrabold">{item.title}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold text-muted-foreground">
                            <span>{SHARE_KIND_META[item.kind].noun}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Eye className="size-3" strokeWidth={2.8} aria-hidden="true" />
                              {item.viewCount} view{item.viewCount === 1 ? '' : 's'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{expiryLabel(item.expiresAt)}</span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void revoke(item)}
                        disabled={revoking === item.code}
                        aria-label={`Turn off the link for ${item.title}`}
                        className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-card-line/15 text-muted-foreground transition hover:border-card-line hover:bg-coral/25 hover:text-foreground active:translate-y-px disabled:opacity-40"
                      >
                        <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => void copyLink(item)} className={CHIP_BUTTON}>
                        <Copy className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                        copy
                      </button>
                      <button type="button" onClick={() => void shareNative(item)} className={CHIP_BUTTON}>
                        <Send className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                        share
                      </button>
                      <button type="button" onClick={() => void downloadImage(item)} className={CHIP_BUTTON}>
                        <Download className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                        image
                      </button>
                      <a href={item.url} target="_blank" rel="noreferrer" className={CHIP_BUTTON}>
                        <ExternalLink className="size-3.5" strokeWidth={2.8} aria-hidden="true" />
                        open
                      </a>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  )
}
