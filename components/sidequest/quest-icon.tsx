import {
  CheckCheck,
  Footprints,
  GraduationCap,
  Mail,
  PencilLine,
  Phone,
  Repeat2,
  ScrollText,
  Sparkles,
  Wallet,
  Wind,
  Ghost,
  Coffee,
} from 'lucide-react'

import type { QuestIcon } from '@/lib/sidequest/library'
import { cn } from '@/lib/utils'

const ICONS = {
  scroll: ScrollText,
  mail: Mail,
  wallet: Wallet,
  footprints: Footprints,
  pen: PencilLine,
  spark: Sparkles,
  phone: Phone,
  cup: Coffee,
  broom: Wind,
  ghost: Ghost,
  repeat: Repeat2,
  cap: GraduationCap,
  check: CheckCheck,
} as const

export type IconKey = keyof typeof ICONS

export function QuestIconView({ icon, className }: { icon: QuestIcon | IconKey; className?: string }) {
  const Icon = ICONS[icon as IconKey] ?? Sparkles
  return <Icon className={cn('size-5', className)} aria-hidden="true" />
}
