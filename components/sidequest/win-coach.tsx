'use client'

import { ArrowUp, Check, ChevronDown, Copy, ExternalLink, MessageCircleQuestion, ShieldCheck } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import type { DomainId } from '@/lib/sidequest/library'
import {
  WIN_AI_PROVIDERS,
  analyzeWinAnswer,
  buildWinInterviewPrompt,
  winAiProvider,
  type WinAiProviderId,
} from '@/lib/sidequest/win-interview'
import { cn } from '@/lib/utils'

type CopyState = 'idle' | 'copied' | 'failed'

function hostOf(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
}

/**
 * Non-blocking read on the Q3 answer. Vague answers get one optional
 * clarification; clear answers get a quiet confirmation. It never edits the
 * user's text and never invents specifics.
 */
export function WinAnswerCheck({ value, onAddDetail }: { value: string; onAddDetail: () => void }) {
  const analysis = useMemo(() => analyzeWinAnswer(value), [value])
  const [dismissedFor, setDismissedFor] = useState<string | null>(null)
  const current = value.trim()

  if (analysis.ambiguity === 'empty') return null

  if (analysis.ambiguity === 'vague' && dismissedFor !== current) {
    return (
      <div className="sq-rise mt-2.5 rounded-tile border-2 border-card-line bg-lavender p-3.5 text-lavender-ink">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] opacity-75">
          <MessageCircleQuestion className="size-3.5" aria-hidden="true" />
          quick check
        </p>
        <p className="mt-1.5 text-[14px] font-bold leading-snug">{analysis.clarification}</p>
        <p className="mt-1 text-[12.5px] font-medium leading-snug opacity-80">
          totally optional — your wording still works as it is.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onAddDetail}
            className="min-h-11 rounded-full border-2 border-lavender-ink bg-lime px-4 text-[13px] font-bold text-lime-ink transition active:translate-y-px"
          >
            add a detail
          </button>
          <button
            type="button"
            onClick={() => setDismissedFor(current)}
            className="min-h-11 rounded-full border-2 border-lavender-ink bg-background px-4 text-[13px] font-bold text-foreground transition hover:bg-paper-tone active:translate-y-px"
          >
            keep my wording
          </button>
        </div>
      </div>
    )
  }

  if (analysis.ambiguity === 'clear' && analysis.original.length >= 20) {
    return (
      <p className="mt-2 flex items-start gap-1.5 text-[12.5px] font-semibold leading-snug text-muted-foreground">
        <Check className="mt-0.5 size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />
        reads clear — we&apos;ll pin your exact words to your 2027 checklist.
      </p>
    )
  }

  return null
}

/**
 * Progressive-disclosure helper for Q3. Generates a self-contained interview
 * prompt locally, copies it to the clipboard, and never calls an AI provider.
 */
export function WinCoach({
  draft,
  domains,
  onBackToAnswer,
}: {
  draft: string
  domains: DomainId[]
  onBackToAnswer: () => void
}) {
  const [open, setOpen] = useState(false)
  const [providerId, setProviderId] = useState<WinAiProviderId | null>(null)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const titleId = useId()
  const panelId = useId()
  const promptId = useId()
  const statusId = useId()
  const promptRef = useRef<HTMLTextAreaElement>(null)

  const provider = providerId ? winAiProvider(providerId) : null
  const prompt = useMemo(
    () => (providerId ? buildWinInterviewPrompt({ provider: providerId, domains, draft }) : ''),
    [providerId, domains, draft],
  )

  useEffect(() => {
    setCopyState('idle')
  }, [prompt])

  const selectProvider = (id: WinAiProviderId) => {
    setProviderId(id)
    setCopyState('idle')
  }

  const copyPrompt = async () => {
    if (!prompt) return
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('clipboard unavailable')
      }
      await navigator.clipboard.writeText(prompt)
      setCopyState('copied')
      return
    } catch {
      // Fall through to selecting the prompt so the user can copy it manually.
    }
    const node = promptRef.current
    if (node) {
      node.focus()
      node.select()
      node.setSelectionRange(0, prompt.length)
      try {
        if (typeof document.execCommand === 'function' && document.execCommand('copy')) {
          setCopyState('copied')
          return
        }
      } catch {
        // Fall through to the manual instruction below.
      }
    }
    setCopyState('failed')
  }

  const backToAnswer = () => {
    setOpen(false)
    onBackToAnswer()
  }

  const providerLabel = provider ? (provider.id === 'any' ? 'your preferred AI' : provider.label) : ''
  const steps = provider
    ? [
        'copy your prompt',
        `paste it into ${provider.destination}`,
        'answer its 3 to 5 questions — skip any, or say “don’t know”',
        'copy the single final answer it gives you',
        'come back here and paste it into your answer field',
      ]
    : []

  return (
    <section aria-labelledby={titleId} className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'flex w-full items-center gap-3 rounded-tile border-2 border-card-line px-3.5 py-3 text-left transition active:translate-y-px',
          open ? 'bg-paper-tone text-paper-tone-ink' : 'bg-card text-card-foreground hover:bg-muted',
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-card-line bg-lime text-lime-ink"
        >
          <MessageCircleQuestion className="size-4" strokeWidth={2.6} />
        </span>
        <span className="min-w-0 flex-1">
          <span id={titleId} className="sq-display block text-[15px] leading-tight">
            not sure how to put it into words?
          </span>
          <span className="mt-1 block text-[12.5px] font-medium leading-snug opacity-75">
            let an AI you already use interview you, then paste the one-line answer back here.
          </span>
        </span>
        <ChevronDown
          className={cn('size-5 shrink-0 transition-transform', open && 'rotate-180')}
          strokeWidth={2.4}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div id={panelId} className="sq-rise mt-2 rounded-tile border-2 border-card-line bg-card p-3.5">
          <p className="text-[12.5px] font-medium leading-relaxed text-muted-foreground">
            pick the AI you want to talk to. sidequest writes the prompts right here on your device — it never calls an
            AI and sends nothing until you paste the prompt yourself.
          </p>

          <div
            role="radiogroup"
            aria-label="Choose which AI interviews you"
            className="mt-3 grid grid-cols-2 gap-2"
          >
            {WIN_AI_PROVIDERS.map((option) => {
              const active = providerId === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => selectProvider(option.id)}
                  className={cn(
                    'min-h-12 rounded-full border-2 border-card-line px-3 text-[13.5px] font-bold transition active:translate-y-px',
                    active ? 'bg-lime text-lime-ink' : 'bg-background text-foreground hover:bg-muted',
                  )}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          {provider ? (
            <div className="mt-3.5">
              <div className="rounded-tile bg-paper-tone p-3 text-paper-tone-ink">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p className="text-[12.5px] font-semibold leading-snug">
                    you&apos;ll be chatting with {providerLabel}, not sidequest.{' '}
                    {provider.id === 'any' ? 'Its' : `${providerLabel}'s`} own privacy policy applies — only share
                    what you&apos;re comfortable sharing.
                  </p>
                </div>
                {provider.url ? (
                  <a
                    href={provider.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 border-card-line bg-card px-3 text-[12.5px] font-bold text-foreground underline-offset-2 hover:bg-muted"
                  >
                    open {hostOf(provider.url)}
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : null}
              </div>

              <label
                htmlFor={promptId}
                className="mt-3.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
              >
                your prompt for {provider.label}
              </label>
              <textarea
                id={promptId}
                ref={promptRef}
                readOnly
                value={prompt}
                rows={7}
                spellCheck={false}
                onFocus={(event) => event.currentTarget.select()}
                aria-describedby={statusId}
                className="mt-1.5 block max-h-56 w-full resize-none rounded-tile border-2 border-card-line bg-background px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-foreground"
              />

              <button
                type="button"
                onClick={() => void copyPrompt()}
                className="mt-2.5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-lime px-4 text-[14px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
              >
                {copyState === 'copied' ? (
                  <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copyState === 'copied' ? 'prompt copied' : 'copy prompt'}
              </button>

              <p
                id={statusId}
                aria-live="polite"
                className={cn(
                  'mt-1.5 text-[12.5px] font-semibold leading-snug',
                  copyState === 'failed'
                    ? 'rounded-tile bg-coral px-3 py-2 text-coral-ink'
                    : 'text-muted-foreground',
                )}
              >
                {copyState === 'copied'
                  ? `copied — paste it into ${provider.destination}.`
                  : copyState === 'failed'
                    ? 'couldn’t copy automatically. the prompt is selected above — copy it manually (long-press on mobile, or Ctrl/⌘ + C).'
                    : 'this only copies the prompt. nothing opens or is sent automatically.'}
              </p>

              <ol className="mt-3.5 flex flex-col gap-2">
                {steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2.5 text-[13px] font-medium leading-snug">
                    <span
                      aria-hidden="true"
                      className="flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-bold tabular-nums text-background"
                    >
                      {index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <button
                type="button"
                onClick={backToAnswer}
                className="mt-3.5 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-foreground underline underline-offset-4"
              >
                <ArrowUp className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
                back to my answer
              </button>
            </div>
          ) : (
            <p className="mt-2.5 text-[12px] font-semibold text-muted-foreground">
              pick one above to see your prompt — it works the same in any of them.
            </p>
          )}
        </div>
      ) : null}
    </section>
  )
}
