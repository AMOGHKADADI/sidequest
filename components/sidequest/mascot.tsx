import type { Mood } from '@/lib/sidequest/store'
import { cn } from '@/lib/utils'

interface MascotProps {
  /** face = avatar crop, peek = crown + wave, cheer = crown + both arms up */
  variant?: 'face' | 'peek' | 'crown' | 'cheer'
  className?: string
}

/**
 * The SideQuest doodle guy: a round white gremlin in chunky sunglasses with a
 * lime crown. One drawing, four crops, all theme tokens so it sits on cream,
 * lime, lavender, or ink without a stroke going missing.
 */
export function Mascot({ variant = 'crown', className }: MascotProps) {
  const face = variant === 'face'
  const crown = variant !== 'face'
  const armsUp = variant === 'cheer'
  const wave = variant === 'peek' || variant === 'crown'

  return (
    <svg
      viewBox={face ? '12 30 96 90' : '0 0 128 124'}
      role="img"
      aria-label="SideQuest mascot: a round doodle character in sunglasses"
      className={cn('overflow-visible', className)}
      fill="none"
    >
      {crown ? (
        <path
          d="M37 36 L29 10 L48 21 L60 2 L72 21 L91 10 L83 36 Z"
          fill="var(--lime)"
          stroke="var(--card-line)"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />
      ) : null}

      {/* head */}
      <path
        d="M20 71 C20 46 38 34 61 34 C85 34 104 47 104 71 C104 97 85 112 61 112 C37 112 20 97 20 71 Z"
        fill="var(--card)"
        stroke="var(--card-line)"
        strokeWidth="4.5"
      />

      {/* arms */}
      {armsUp ? (
        <>
          <path d="M24 82 Q 10 78 5 62" stroke="var(--card-line)" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M99 82 Q 113 78 118 62" stroke="var(--card-line)" strokeWidth="4.5" strokeLinecap="round" />
        </>
      ) : wave ? (
        <path d="M100 80 Q 112 76 118 64" stroke="var(--card-line)" strokeWidth="4.5" strokeLinecap="round" />
      ) : null}

      {/* sunglasses */}
      <rect x="30" y="58" width="26" height="18" rx="8" fill="var(--card-line)" />
      <rect x="67" y="57" width="26" height="18" rx="8" fill="var(--card-line)" />
      <path d="M56 66 H67" stroke="var(--card-line)" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M27 60 L22 57 M95 59 L100 56" stroke="var(--card-line)" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M37 64 L43 64" stroke="var(--card)" strokeWidth="3" strokeLinecap="round" />
      <path d="M74 63 L80 63" stroke="var(--card)" strokeWidth="3" strokeLinecap="round" />

      {/* mouth */}
      <path d="M52 90 Q 61 97 70 90" stroke="var(--card-line)" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  )
}

interface MoodFaceProps {
  mood: Mood
  active?: boolean
  className?: string
}

/** Four line-art mood faces. Always paired with a visible text label. */
export function MoodFace({ mood, active = false, className }: MoodFaceProps) {
  const stroke = active ? 'var(--primary-foreground)' : 'currentColor'
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={cn('size-8', className)}
      fill="none"
      stroke={stroke}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="20" cy="20" r="15.5" />
      {mood === 'great' ? (
        <>
          <path d="M12.5 17.5 Q 15 14.5 17.5 17.5" />
          <path d="M22.5 17.5 Q 25 14.5 27.5 17.5" />
          <path d="M13.5 24 Q 20 31 26.5 24 Z" fill={stroke} />
        </>
      ) : mood === 'good' ? (
        <>
          <path d="M14.5 17 V19.5 M25.5 17 V19.5" />
          <path d="M14 25.5 Q 20 30.5 26 25.5" />
        </>
      ) : mood === 'meh' ? (
        <>
          <path d="M14.5 17 V19.5 M25.5 17 V19.5" />
          <path d="M15.5 27 H24.5" />
        </>
      ) : (
        <>
          <path d="M14.5 17 V19.5 M25.5 17 V19.5" />
          <path d="M14.5 29.5 Q 20 24 25.5 29.5" />
        </>
      )}
    </svg>
  )
}
