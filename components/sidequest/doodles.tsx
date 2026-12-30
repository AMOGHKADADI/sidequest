import { cn } from '@/lib/utils'

/** Hand-drawn sparkle burst used next to big headlines. */
export function SparkleDoodle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn('size-8', className)} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round">
      <path d="M24 6 V18 M24 30 V42 M6 24 H18 M30 24 H42 M12 12 L19 19 M36 36 L29 29 M36 12 L29 19 M12 36 L19 29" />
    </svg>
  )
}

/** A little lime lightning bolt. */
export function BoltDoodle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 44" aria-hidden="true" className={cn('h-10 w-7', className)} fill="none">
      <path d="M18 2 L4 24 H14 L11 42 L28 18 H17 Z" fill="var(--lime)" stroke="var(--card-line)" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  )
}

/** The crown from the poster wordmark. */
export function CrownDoodle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 44" aria-hidden="true" className={cn('h-9 w-12', className)} fill="none">
      <path d="M6 38 L2 8 L20 20 L32 2 L44 20 L62 8 L58 38 Z" fill="var(--lime)" stroke="var(--card-line)" strokeWidth="4.5" strokeLinejoin="round" />
    </svg>
  )
}

/** Marker scribble under the poster tagline. */
export function ScribbleDoodle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 14" aria-hidden="true" className={cn('h-3 w-40', className)} fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round">
      <path d="M4 9 C 40 2, 70 12, 108 7 S 180 3, 216 8" />
    </svg>
  )
}

/** Small arrow pointing at something. */
export function ArrowDoodle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 32" aria-hidden="true" className={cn('h-6 w-8', className)} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 22 C 10 8, 22 6, 34 10" />
      <path d="M26 3 L35 10 L27 17" />
    </svg>
  )
}
