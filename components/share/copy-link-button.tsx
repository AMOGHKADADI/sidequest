'use client'

import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

interface CopyLinkButtonProps {
  url: string
  label?: string
  copiedLabel?: string
  className?: string
  iconOnly?: boolean
}

export async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall through to the selection-based copy below.
  }
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function CopyLinkButton({ url, label = 'copy link', copiedLabel = 'copied', className, iconOnly = false }: CopyLinkButtonProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    return () => {
      if (timer.current !== undefined) window.clearTimeout(timer.current)
    }
  }, [])

  const onCopy = async () => {
    const ok = await copyText(url)
    if (!ok) return
    setCopied(true)
    if (timer.current !== undefined) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 2200)
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={iconOnly ? (copied ? copiedLabel : label) : undefined}
      className={cn(
        'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border-2 border-card-line bg-card px-3.5 text-[12.5px] font-extrabold text-foreground transition hover:bg-muted active:translate-y-px',
        copied && 'bg-lime text-lime-ink hover:bg-lime',
        iconOnly && 'size-10 px-0',
        className,
      )}
    >
      {copied ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : <Copy className="size-4" strokeWidth={2.6} aria-hidden="true" />}
      {iconOnly ? null : <span>{copied ? copiedLabel : label}</span>}
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? 'link copied to clipboard' : ''}
      </span>
    </button>
  )
}
