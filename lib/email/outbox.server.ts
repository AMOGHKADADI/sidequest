import {
  EMAIL_CATEGORIES,
  canSendCategory,
  categoryDefinition,
  type EmailCategory,
  type EmailPreferences,
} from './catalog'

import { dbGet, dbQuery, dbRun } from '../auth/db.server'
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

export async function enqueueEmail(input: {
  userId: string
  category: EmailCategory
  template: string
  payload?: Record<string, unknown>
  scheduledFor?: Date
  dedupeKey?: string | null
}): Promise<EnqueueResult> {
  const user = await findUserById(input.userId)
  if (!user || !user.email) return { queued: false, reason: 'no_email' }
  if (!canSendCategory(input.category, user.preferences)) return { queued: false, reason: 'no_consent' }

  const row = await dbGet<{ id: string }>(
    `INSERT INTO email_jobs (user_id, category, template, payload, scheduled_for, status, dedupe_key, created_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, 'pending', $6, $7)
     ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
     RETURNING id`,
    [
      user.id,
      input.category,
      input.template,
      JSON.stringify(input.payload ?? {}),
      (input.scheduledFor ?? new Date()).toISOString(),
      input.dedupeKey ?? null,
      new Date().toISOString(),
    ],
  )
  if (!row) return { queued: false, reason: 'duplicate' }
  return { queued: true, id: Number(row.id) }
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
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 9, 0, 0, 0))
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
export async function syncRecurringEmailSchedule(userId: string, now: Date = new Date()): Promise<void> {
  const user = await findUserById(userId)
  if (!user) return

  for (const category of EMAIL_CATEGORIES) {
    if (!category.recurring || category.basis !== 'consent') continue
    const optedIn = canSendCategory(category.id, user.preferences)
    if (!optedIn) {
      await dbRun("UPDATE email_jobs SET status = 'cancelled' WHERE user_id = $1 AND category = $2 AND status = 'pending'", [
        user.id,
        category.id,
      ])
      continue
    }
    if (!user.email) continue

    const existing = await dbGet<{ id: string }>(
      "SELECT id FROM email_jobs WHERE user_id = $1 AND category = $2 AND status = 'pending' LIMIT 1",
      [user.id, category.id],
    )
    if (existing) continue

    const scheduledFor =
      category.id === 'weekly_recap'
        ? nextWeeklyRecap(now)
        : category.id === 'monthly_summary'
          ? nextMonthlySummary(now)
          : nextGoalReminder(user, now)

    await enqueueEmail({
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

async function countPending(): Promise<number> {
  const row = await dbGet<{ count: number }>("SELECT COUNT(*)::int AS count FROM email_jobs WHERE status = 'pending'")
  return Number(row?.count ?? 0)
}

/**
 * Delivers due jobs through Resend when configured. Re-checks consent and address at send time so a
 * queued job can never outlive an opt-out. Safe to call repeatedly — each job is claimed atomically.
 */
export async function deliverDueEmailJobs(now: Date = new Date(), limit = 25): Promise<DeliverySummary> {
  const status = getEmailProviderStatus()
  const nowIso = now.toISOString()

  if (!status.configured) {
    return { configured: false, delivered: 0, failed: 0, pending: await countPending(), missing: status.missing }
  }

  const due = await dbQuery<{ id: string; user_id: string; category: EmailCategory; template: string }>(
    "SELECT id, user_id, category, template FROM email_jobs WHERE status = 'pending' AND scheduled_for <= $1 ORDER BY id LIMIT $2",
    [nowIso, limit],
  )

  let delivered = 0
  let failed = 0

  for (const job of due) {
    const claimed = await dbGet<{ id: string }>(
      "UPDATE email_jobs SET status = 'sent', sent_at = $1 WHERE id = $2 AND status = 'pending' RETURNING id",
      [nowIso, job.id],
    )
    if (!claimed) continue

    const user = await findUserById(job.user_id)
    if (!user || !user.email || !canSendCategory(job.category, user.preferences)) {
      await dbRun("UPDATE email_jobs SET status = 'cancelled', sent_at = NULL WHERE id = $1", [job.id])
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
      await dbRun("UPDATE email_jobs SET status = 'failed', sent_at = NULL WHERE id = $1", [job.id])
    }
  }

  return { configured: true, delivered, failed, pending: await countPending(), missing: [] }
}

export interface EmailJobView {
  id: number
  category: EmailCategory
  template: string
  scheduledFor: string
  status: string
}

export async function listEmailJobs(userId: string, limit = 20): Promise<EmailJobView[]> {
  const rows = await dbQuery<{ id: string; category: EmailCategory; template: string; scheduled_for: string; status: string }>(
    'SELECT id, category, template, scheduled_for, status FROM email_jobs WHERE user_id = $1 ORDER BY id DESC LIMIT $2',
    [userId, limit],
  )
  return rows.map((row) => ({
    id: Number(row.id),
    category: row.category,
    template: row.template,
    scheduledFor: row.scheduled_for,
    status: row.status,
  }))
}

export type { EmailPreferences }
