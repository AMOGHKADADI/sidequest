'use client'

import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/utils'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  children: ReactNode
  /** Renders the heading visually hidden when a custom hero is provided. */
  hideTitle?: boolean
  className?: string
  /** Dialogs/detail sheets are protected surfaces: never host ads inside. */
  surface?: string
}

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  hideTitle = false,
  className,
  surface = 'dialog',
}: SheetProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef<Element | null>(null)

  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus({ preventScroll: true })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      const previous = restoreFocusRef.current
      if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  // Portalled to <body> so sheets are never trapped inside a transformed or
  // lower-stacked ancestor (for example an animated screen wrapper).
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" data-surface={surface}>
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'sq-sheet-in relative z-10 max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] border border-card-line bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-card-foreground shadow-[0_-18px_50px_-20px_rgba(0,0,0,0.45)] outline-none sm:rounded-[28px] sm:pb-5',
          className,
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
            ) : null}
            <h2 id={titleId} className={cn('sq-display text-xl text-balance', hideTitle && 'sr-only')}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-card-line bg-background text-foreground transition hover:bg-muted active:translate-y-px"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
