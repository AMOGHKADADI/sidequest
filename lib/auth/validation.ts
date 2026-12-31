export const DISPLAY_NAME_MAX = 40
export const EMAIL_MAX = 254
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 200

export type ValidationResult = { ok: true; value: string } | { ok: false; error: string }

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g
// Letters, marks and numbers in any script, spaces, and everyday name punctuation.
const DISPLAY_NAME_CHARS = /^[\p{L}\p{M}\p{N} '’\-._&!?+·,()/#]+$/u
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function normalizeDisplayName(raw: string): string {
  return raw.replace(ZERO_WIDTH, '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim()
}

export function displayNameLength(raw: string): number {
  return [...normalizeDisplayName(raw)].length
}

export function validateDisplayName(raw: unknown): ValidationResult {
  if (typeof raw !== 'string') return { ok: false, error: 'enter a display name first.' }
  const value = normalizeDisplayName(raw)
  if (!value) return { ok: false, error: 'your display name can’t be empty. pick something that feels like you.' }
  if ([...value].length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `a little shorter — ${DISPLAY_NAME_MAX} characters max.` }
  }
  if (!HAS_LETTER_OR_DIGIT.test(value)) {
    return { ok: false, error: 'include at least one letter or number in your name.' }
  }
  if (!DISPLAY_NAME_CHARS.test(value)) {
    return { ok: false, error: 'letters, numbers, spaces and simple punctuation only — skip symbols like < > { } @.' }
  }
  return { ok: true, value }
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function validateEmail(raw: unknown): ValidationResult {
  if (typeof raw !== 'string') return { ok: false, error: 'enter your email address.' }
  const value = normalizeEmail(raw)
  if (!value) return { ok: false, error: 'enter your email address.' }
  if (value.length > EMAIL_MAX || !EMAIL_SHAPE.test(value)) {
    return { ok: false, error: 'that email doesn’t look right. double-check it?' }
  }
  return { ok: true, value }
}

export function validatePassword(raw: unknown): ValidationResult {
  if (typeof raw !== 'string' || raw.length === 0) return { ok: false, error: 'enter a password.' }
  if (raw.length < PASSWORD_MIN) return { ok: false, error: `use at least ${PASSWORD_MIN} characters.` }
  if (raw.length > PASSWORD_MAX) return { ok: false, error: `keep it under ${PASSWORD_MAX} characters.` }
  return { ok: true, value: raw }
}

/** Only same-app, path-relative redirect targets are ever honoured. */
export function safeNextPath(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || raw.includes('\n') || raw.includes('\r')) return '/'
  return raw
}

/** Public-facing hint of an email, never the full address. */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return ''
  const [local, domain] = email.split('@')
  if (!local || !domain) return ''
  const head = local.slice(0, 1)
  return `${head}•••@${domain}`
}
