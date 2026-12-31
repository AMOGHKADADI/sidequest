import {
  EMAIL_CATEGORIES,
  canSendCategory,
  categoryDefinition,
  type EmailCategory,
  type EmailPreferences,
} from './catalog'

import { getDb } from '../auth/db.server'
import { findUserById, type UserRecord } from '../auth/users.server'

export interface EmailProviderStatus {
  configured: boolean
  provider: 'resend' | null
  from: string | null
  missing: string[]
}

/**
 * Email delivery is optional infrastructure. Nothing is ever sent until both a provider key and a
 * verified sender address are configured — and the UI says so instead of pretending.
 */
export function getEmailProviderStatus(): EmailProviderStatus {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  const missing: string[] = []
  if (!apiKey) missing.push('RESEND_API_KEY')
  if (!from) missing.push('EMAIL_FROM')
  return {
    configured: missing.length === 0,
    provider: missing.length === 0 ? 'resend' : null,
    from: from ?? null,
    missing,
  }
}

export type EnqueueResult =
  | { queued: true; id: number }
  | { queued: false; reason: 'no_email' | 'no_consent' | 'duplicate' }

export function enqueueEmail(input: {
  userId: string
  category: EmailCategory
  template: string
  payload?: Record<string, unknown>
  scheduledFor?: Date
  dedupeKey?: string | null
}): EnqueueResult {
  const user = findUserById(input.userId)
  if (!user || !user.email) return { queued: false, reason: 'no_email' }
  if (!canSendCategory(input.category, user.preferences)) return { queued: false, reason: 'no_consent' }

  try {
    const result = getDb()
      .prepare(
        `INSERT INTO email_jobs (user_id, category, template, payload, scheduled_for, status, dedupe_key, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
      )
      .run(
        user.id,
        input.category,
        input.template,
        JSON.stringify(input.payload ?? {}),
        (input.scheduledFor ?? new Date()).toISOString(),
        input.dedupeKey ?? null,
        new Date().toISOString(),
      )
    return { queued: true, id: Number(result.lastInsertRowid) }
  } catch (error) {
    if (input.dedupeKey && String(error).includes('UNIQUE')) return { queued: false, reason: 'duplicate' }
    throw error
  }
}

const HOUR_MS = 60 * 60 * 1000

function nextWeeklyRecap(now: Date): Date {
  const next = new Date(now)
  next.setUTCHours(9, 0, 0, 0)
  // Monday = 1
  const daysUntilMonday = (8 - next.getUTCDay()) % 7 || 7
  next.setUTCDate(next.getUTCDate() + daysUntilMonday)
  return next
}

function nextMonthlySummary(now: Date): Date {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 9, 0, 0, 0))
  return next
}

function nextGoalReminder(_user: UserRecord, now: Date): Date {
  const next = new Date(now.getTime() + 24 * HOUR_MS)
  next.setUTCHours(9, 0, 0, 0)
  return next
}

/**
 * Keeps the recurring queue in sync with what the person actually opted into: cancels pending
 * optional mail for categories that are off, and books the next run for categories that are on.
 */
export function syncRecurringEmailSchedule(userId: string, now: Date = new Date()): void {
  const user = findUserById(userId)
  if (!user) return
  const db = getDb()

  for (const category of EMAIL_CATEGORIES) {
    if (!category.recurring || category.basis !== 'consent') continue
    const optedIn = canSendCategory(category.id, user.preferences)
    if (!optedIn) {
      db.prepare("UPDATE email_jobs SET status = 'cancelled' WHERE user_id = ? AND category = ? AND status = 'pending'").run(
        user.id,
        category.id,
      )
      continue
    }
    if (!user.email) continue

    const existing = db
      .prepare("SELECT id FROM email_jobs WHERE user_id = ? AND category = ? AND status = 'pending' LIMIT 1")
      .get(user.id, category.id)
    if (existing) continue

    const scheduledFor =
      category.id === 'weekly_recap'
        ? nextWeeklyRecap(now)
        : category.id === 'monthly_summary'
          ? nextMonthlySummary(now)
          : nextGoalReminder(user, now)

    enqueueEmail({
      userId: user.id,
      category: category.id,
      template: category.id,
      scheduledFor,
      dedupeKey: `${user.id}:${category.id}:${scheduledFor.toISOString().slice(0, 10)}`,
    })
  }
}

export interface DeliverySummary {
  configured: boolean
  delivered: number
  failed: number
  pending: number
  missing: string[]
}

function renderEmail(template: string, category: EmailCategory): { subject: string; text: string } {
  const definition = categoryDefinition(category)
  if (template === 'weekly_recap') {
    return { subject: 'your SideQuest week, in one look', text: 'Your weekly recap is ready in SideQuest.' }
  }
  if (template === 'monthly_summary') {
    return { subject: 'your 2027 bucket list this month', text: 'Your monthly bucket-list summary is ready in SideQuest.' }
  }
  if (template === 'goal_reminders') {
    return { subject: 'a tiny nudge for your goals', text: 'One small quest is waiting for you in SideQuest.' }
  }
  return { subject: definition.label, text: definition.description }
}

/**
 * Delivers due jobs through Resend when configured. Re-checks consent and address at send time so a
 * queued job can never outlive an opt-out. Safe to call repeatedly — each job is claimed atomically.
 */
export async function deliverDueEmailJobs(now: Date = new Date(), limit = 25): Promise<DeliverySummary> {
  const status = getEmailProviderStatus()
  const db = getDb()
  const nowIso = now.toISOString()

  if (!status.configured) {
    const pending = db.prepare("SELECT COUNT(*) AS count FROM email_jobs WHERE status = 'pending'").get() as { count: number }
    return { configured: false, delivered: 0, failed: 0, pending: Number(pending.count), missing: status.missing }
  }

  const due = db
    .prepare("SELECT id, user_id, category, template, payload FROM email_jobs WHERE status = 'pending' AND scheduled_for <= ? ORDER BY id LIMIT ?")
    .all(nowIso, limit) as { id: number; user_id: string; category: EmailCategory; template: string; payload: string }[]

  let delivered = 0
  let failed = 0

  for (const job of due) {
    const claimed = db.prepare("UPDATE email_jobs SET status = 'sent', sent_at = ? WHERE id = ? AND status = 'pending'").run(nowIso, job.id)
    if (Number(claimed.changes) !== 1) continue

    const user = findUserById(job.user_id)
    if (!user || !user.email || !canSendCategory(job.category, user.preferences)) {
      db.prepare("UPDATE email_jobs SET status = 'cancelled', sent_at = NULL WHERE id = ?").run(job.id)
      continue
    }

    const { subject, text } = renderEmail(job.template, job.category)
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ from: status.from, to: [user.email], subject, text }),
        cache: 'no-store',
      })
      if (!response.ok) throw new Error(`resend ${response.status}`)
      delivered += 1
    } catch {
      failed += 1
      db.prepare("UPDATE email_jobs SET status = 'failed', sent_at = NULL WHERE id = ?").run(job.id)
    }
  }

  const pending = db.prepare("SELECT COUNT(*) AS count FROM email_jobs WHERE status = 'pending'").get() as { count: number }
  return { configured: true, delivered, failed, pending: Number(pending.count), missing: [] }
}

export interface EmailJobView {
  id: number
  category: EmailCategory
  template: string
  scheduledFor: string
  status: string
}

export function listEmailJobs(userId: string, limit = 20): EmailJobView[] {
  const rows = getDb()
    .prepare('SELECT id, category, template, scheduled_for, status FROM email_jobs WHERE user_id = ? ORDER BY id DESC LIMIT ?')
    .all(userId, limit) as { id: number; category: EmailCategory; template: string; scheduled_for: string; status: string }[]
  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    template: row.template,
    scheduledFor: row.scheduled_for,
    status: row.status,
  }))
}

export type { EmailPreferences }
