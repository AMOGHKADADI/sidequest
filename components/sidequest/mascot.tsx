import type { Mood } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

interface MascotProps {
  variant?: 'crown' | 'peek' | 'cheer'
  className?: string
}

/**
 * Original SideQuest doodle mascot: a round little guy wearing a lime crown
 * and sunglasses. Drawn with theme tokens so it adapts to light and dark.
 */
export function Mascot({ variant = 'crown', className }: MascotProps) {
  const arms =
    variant === 'cheer'
      ? 'M22 70 L8 54 M98 70 L112 54'
      : variant === 'peek'
        ? 'M26 96 Q10 92 6 78'
        : 'M26 96 Q14 98 10 88'
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label="SideQuest mascot: a round doodle character in a crown and sunglasses"
      className={cn('overflow-visible', className)}
      fill="none"
    >
      <path d="M28 58 L18 34 L38 44 L48 24 L58 42 L70 22 L78 44 L98 34 L90 60 Z" fill="var(--primary)" stroke="var(--card-line)" strokeWidth="4" strokeLinejoin="round" />
      <path
        d="M22 74 C22 50 42 40 60 40 C82 40 100 54 100 76 C100 98 82 110 60 110 C38 110 22 98 22 74 Z"
        fill="var(--lavender)"
        stroke="var(--card-line)"
        strokeWidth="4"
      />
      <path d={arms} stroke="var(--card-line)" strokeWidth="4" strokeLinecap="round" />
      <rect x="34" y="62" width="22" height="15" rx="5" fill="var(--card-line)" />
      <rect x="64" y="62" width="22" height="15" rx="5" fill="var(--card-line)" />
      <path d="M56 68 H64" stroke="var(--card-line)" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 61 L26 64 M88 61 L94 64" stroke="var(--card-line)" strokeWidth="4" strokeLinecap="round" />
      <path d="M50 89 Q60 96 70 89" stroke="var(--card-line)" strokeWidth="4" strokeLinecap="round" />
      <path d="M106 22 L108 28 L114 30 L108 32 L106 38 L104 32 L98 30 L104 28 Z" fill="var(--primary)" stroke="var(--card-line)" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12 44 L13.5 48 L17.5 49.5 L13.5 51 L12 55 L10.5 51 L6.5 49.5 L10.5 48 Z" fill="var(--coral)" stroke="var(--card-line)" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

interface MoodFaceProps {
  mood: Mood
  active?: boolean
  className?: string
}

/** Simple line-art mood faces. Always paired with a visible text label. */
export function MoodFace({ mood, active = false, className }: MoodFaceProps) {
  const stroke = active ? 'var(--primary-foreground)' : 'currentColor'
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={cn('size-7', className)}
      fill="none"
      stroke={stroke}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="20" cy="20" r="15.5" />
      {mood === 'great' ? (
        <>
          <rect x="9.5" y="16" width="9" height="6" rx="2" fill={stroke} stroke="none" />
          <rect x="21.5" y="16" width="9" height="6" rx="2" fill={stroke} stroke="none" />
          <path d="M18.5 19 H21.5" />
          <path d="M14 28 Q20 32 26 28" />
        </>
      ) : mood === 'good' ? (
        <>
          <path d="M14.5 17 V18.6 M25.5 17 V18.6" />
          <path d="M14 27 Q20 31.5 26 27" />
        </>
      ) : mood === 'meh' ? (
        <>
          <path d="M14.5 17 V18.6 M25.5 17 V18.6" />
          <path d="M15.5 28 H24.5" />
        </>
      ) : (
        <>
          <path d="M14.5 17 V18.6 M25.5 17 V18.6" />
          <path d="M14.5 30 Q20 25 25.5 30" />
        </>
      )}
    </svg>
  )
}
