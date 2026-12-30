'use client'

import { Check, Pause, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { XP_RULES, useSideQuest } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

import { Mascot } from './mascot'

const DURATIONS = [15, 25, 45] as const

interface FocusTimerProps {
  initialLabel?: string
  onClose: () => void
  notify: (message: string) => void
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/**
 * Full-screen focus mode. This is a protected surface: no AdSlot is mounted
 * here, and the selection layer would refuse one even if it were.
 */
export function FocusTimer({ initialLabel, onClose, notify }: FocusTimerProps) {
  const { actions } = useSideQuest()
  const [duration, setDuration] = useState<number>(25)
  const [remaining, setRemaining] = useState(25 * 60)
  const [running, setRunning] = useState(true)
  const [label, setLabel] = useState(initialLabel?.slice(0, 60) || 'side quest')
  const [completed, setCompleted] = useState(false)
  const finalizedRef = useRef(false)

  const total = duration * 60
  const elapsed = total - remaining
  const progress = total > 0 ? elapsed / total : 0

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      setRemaining((previous) => Math.max(0, previous - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [running])

  useEffect(() => {
    if (remaining !== 0 || finalizedRef.current) return
    finalizedRef.current = true
    setRunning(false)
    setCompleted(true)
    actions.addFocusSession({ minutes: duration, label, qualifying: true })
  }, [remaining, actions, duration, label])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') endSession()
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed])

  function endSession() {
    if (completed) {
      onClose()
      return
    }
    const elapsedMinutes = Math.floor(elapsed / 60)
    if (elapsedMinutes >= 1 && !finalizedRef.current) {
      finalizedRef.current = true
      actions.addFocusSession({ minutes: elapsedMinutes, label, qualifying: false })
      notify(`session ended early. ${elapsedMinutes} min logged — no XP for a partial session.`)
    }
    onClose()
  }

  function selectDuration(next: number) {
    if (completed) return
    setDuration(next)
    setRemaining(next * 60)
    setRunning(false)
  }

  const radius = 116
  const circumference = 2 * Math.PI * radius

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus mode"
      data-surface="focus_timer"
      className="fixed inset-0 z-[60] overflow-y-auto bg-background text-foreground"
    >
      <div className="mx-auto flex min-h-full w-full max-w-[430px] flex-col px-5 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lime px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-lime-ink">
            focus mode
          </span>
          <button
            type="button"
            onClick={endSession}
            aria-label={completed ? 'Close focus mode' : 'End focus session and close'}
            className="flex size-11 items-center justify-center rounded-full border-2 border-card-line bg-card text-foreground transition hover:bg-muted active:translate-y-px"
          >
            <X className="size-5" strokeWidth={2.6} aria-hidden="true" />
          </button>
        </header>

        <div className="mt-5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="sq-display text-pretty text-[32px] leading-[0.98] sm:text-[36px]">
              {completed ? 'session logged. look at you.' : "we're locking in."}
            </h1>
            <p className="mt-2 text-[13px] font-medium leading-relaxed text-muted-foreground">
              {completed
                ? `future-you says thanks. +${XP_RULES.focus} XP for a full session.`
                : 'one thing. one timer. no ads here, ever.'}
            </p>
          </div>
          <Mascot variant={completed ? 'cheer' : 'crown'} className="w-[86px] shrink-0" />
        </div>

        <div className="mt-4">
          <label htmlFor="focus-label" className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            what are we doing?
          </label>
          <input
            id="focus-label"
            value={label}
            maxLength={60}
            disabled={completed}
            onChange={(event) => setLabel(event.target.value)}
            className="mt-1.5 h-13 w-full rounded-full border-2 border-card-line bg-card px-4 text-[14px] font-semibold text-card-foreground disabled:opacity-70"
          />
        </div>

        <div className="mt-5 flex justify-center">
          <div className="relative flex size-[260px] items-center justify-center">
            <svg viewBox="0 0 272 272" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
              <circle cx="136" cy="136" r={radius} fill="none" stroke="var(--sunk)" strokeWidth="16" />
              <circle
                cx="136"
                cy="136"
                r={radius}
                fill="none"
                stroke="var(--lime)"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progress)}
                className="transition-[stroke-dashoffset] duration-500 ease-linear"
              />
            </svg>
            <div className="flex flex-col items-center">
              <p className="sq-display text-[58px] leading-none tabular-nums" aria-hidden="true">
                {formatClock(remaining)}
              </p>
              <p className="sr-only" role="status">
                {completed ? 'Focus session complete' : running ? 'Focus timer running' : 'Focus timer paused'}
              </p>
              <p className="mt-2 rounded-full bg-lime px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-lime-ink">
                {completed ? 'complete' : `${Math.ceil(remaining / 60)} min left`}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2" role="group" aria-label="Session length">
          {DURATIONS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={duration === value}
              disabled={completed}
              onClick={() => selectDuration(value)}
              className={cn(
                'min-h-11 rounded-full border-2 border-card-line text-[14px] font-bold transition active:translate-y-px disabled:opacity-50',
                duration === value ? 'bg-lime text-lime-ink' : 'bg-card text-foreground hover:bg-muted',
              )}
            >
              {value} min
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {completed ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-lime px-4 text-[15px] font-bold text-lime-ink ring-2 ring-card-line transition hover:brightness-95 active:translate-y-px"
            >
              <Check className="size-4" strokeWidth={3} aria-hidden="true" />
              back to sidequest
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setRunning((value) => !value)}
                className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-foreground px-4 text-[15px] font-bold text-background transition hover:opacity-90 active:translate-y-px"
              >
                {running ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
                {running ? 'pause' : elapsed > 0 ? 'resume' : 'start'}
              </button>
              <button
                type="button"
                onClick={endSession}
                className="min-h-11 rounded-full border-2 border-card-line bg-card px-4 text-[12px] font-bold uppercase tracking-wide text-foreground transition hover:bg-muted active:translate-y-px"
              >
                end session
              </button>
            </>
          )}
        </div>

        <p className="mt-4 text-center text-[12px] font-medium leading-snug text-muted-foreground">
          {`XP is only awarded after the full ${duration}-minute session. Ending early logs your minutes without XP.`}
        </p>
      </div>
    </div>
  )
}
