'use client'

import { Check } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { COLOR_LABELS, COLOR_STYLES, PLANNER_COLORS, type PlannerColor } from '@/lib/sidequest/planner'
import { cn } from '@/lib/utils'

/** Re-renders the caller every 30s so "now" markers and current blocks stay fresh. */
export function useMinuteTick() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((value) => (value + 1) % 100_000), 30_000)
    return () => window.clearInterval(id)
  }, [])
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground', className)}>{children}</p>
  )
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: { id: T; label: string }[]
  label: string
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((option) => {
        const active = value === option.id
        return (
          <button
            key={String(option.id)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              'min-h-9 rounded-full border-2 px-3 text-[12px] font-bold transition active:translate-y-px',
              active
                ? 'border-card-line bg-foreground text-background'
                : 'border-card-line/15 bg-card text-foreground hover:bg-muted',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function ColorPicker({
  value,
  onChange,
  label = 'Colour',
}: {
  value: PlannerColor
  onChange: (color: PlannerColor) => void
  label?: string
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {PLANNER_COLORS.map((color) => {
        const active = value === color
        return (
          <button
            key={color}
            type="button"
            aria-label={COLOR_LABELS[color]}
            aria-pressed={active}
            onClick={() => onChange(color)}
            className={cn(
              'flex size-9 items-center justify-center rounded-full border-2 border-card-line transition active:translate-y-px',
              COLOR_STYLES[color].bg,
              active && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
            )}
          >
            {active ? <Check className="size-4 text-foreground" strokeWidth={3.2} aria-hidden="true" /> : null}
          </button>
        )
      })}
    </div>
  )
}

export function ColorDot({ color, className }: { color: PlannerColor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-2.5 shrink-0 rounded-full border border-card-line', COLOR_STYLES[color].dot, className)}
    />
  )
}

export function ProgressRing({
  percent,
  size = 92,
  stroke = 10,
  trackClassName = 'text-background/35',
  barClassName = 'text-foreground',
  label,
  children,
}: {
  percent: number
  size?: number
  stroke?: number
  trackClassName?: string
  barClassName?: string
  label: string
  children?: ReactNode
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(100, Math.max(0, percent))
  return (
    <div role="img" aria-label={label} className="relative inline-flex shrink-0 items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} stroke="currentColor" className={trackClassName} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke="currentColor"
          className={barClassName}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export const FIELD_INPUT =
  'h-11 w-full rounded-2xl border-2 border-card-line/20 bg-card px-3.5 text-[14px] font-semibold text-foreground placeholder:text-muted-foreground focus:border-card-line'

export const FIELD_SELECT =
  'h-11 w-full rounded-2xl border-2 border-card-line/20 bg-card px-3 text-[14px] font-semibold text-foreground focus:border-card-line'

export const FIELD_LABEL = 'mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground'

export const PRIMARY_BUTTON =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-4 text-[14px] font-bold text-background transition hover:opacity-90 active:translate-y-px disabled:opacity-40'

export const SECONDARY_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-card-line bg-card px-4 text-[13px] font-bold text-foreground transition hover:bg-muted active:translate-y-px'

export const DANGER_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-2 border-coral bg-coral/20 px-4 text-[13px] font-bold text-foreground transition hover:bg-coral/35 active:translate-y-px'
