import { cn } from '@/lib/utils'

interface AdFallbackProps {
  /** `collapse` renders nothing so a missing ad leaves no empty box. */
  variant?: 'collapse' | 'inline'
  label?: string
  className?: string
}

export function AdFallback({ variant = 'collapse', label, className }: AdFallbackProps) {
  if (variant === 'collapse') return null
  return (
    <p
      role="status"
      className={cn(
        'rounded-tile border border-dashed border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground',
        className,
      )}
    >
      {label ?? 'Sponsored slot unavailable. Nothing loaded, nothing tracked.'}
    </p>
  )
}
