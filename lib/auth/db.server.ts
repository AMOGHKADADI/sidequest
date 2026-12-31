import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

declare global {
  // eslint-disable-next-line no-var
  var __sidequestDb: DatabaseSync | undefined
}

const SCHEMA_VERSION = 1

function resolveDataDir(): string {
  if (process.env.SIDEQUEST_DATA_DIR) return process.env.SIDEQUEST_DATA_DIR
  // Serverless bundles ship a read-only filesystem apart from /tmp; local dev keeps a durable folder.
  if (process.env.VERCEL) return '/tmp/sidequest'
  return path.join(process.cwd(), '.data')
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL CHECK (provider IN ('google', 'email', 'guest')),
      provider_subject TEXT,
      email TEXT,
      email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
      password_hash TEXT,
      display_name TEXT,
      display_name_set_at TEXT,
      email_prefs_completed_at TEXT,
      weekly_recap INTEGER NOT NULL DEFAULT 0 CHECK (weekly_recap IN (0, 1)),
      goal_reminders INTEGER NOT NULL DEFAULT 0 CHECK (goal_reminders IN (0, 1)),
      monthly_summary INTEGER NOT NULL DEFAULT 0 CHECK (monthly_summary IN (0, 1)),
      product_updates INTEGER NOT NULL DEFAULT 0 CHECK (product_updates IN (0, 1)),
      created_at TEXT NOT NULL,
      last_sign_in_at TEXT,
      CHECK (provider <> 'google' OR provider_subject IS NOT NULL),
      CHECK (provider <> 'email' OR (provider_subject IS NOT NULL AND password_hash IS NOT NULL AND email IS NOT NULL)),
      CHECK (provider <> 'guest' OR (email IS NULL AND password_hash IS NULL AND provider_subject IS NULL)),
      CHECK (display_name IS NULL OR (length(display_name) >= 1 AND length(display_name) <= 40))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS users_identity_idx
      ON users (provider, provider_subject) WHERE provider_subject IS NOT NULL;

    -- An email address only identifies an email-provider account. Google accounts keep their own
    -- subject identity, so two providers can never be merged just by sharing an address.
    CREATE UNIQUE INDEX IF NOT EXISTS users_email_identity_idx
      ON users (email) WHERE provider = 'email';

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      user_agent TEXT
    );
    CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

    CREATE TABLE IF NOT EXISTS oauth_states (
      state_hash TEXT PRIMARY KEY,
      nonce TEXT NOT NULL,
      code_verifier TEXT NOT NULL,
      next_path TEXT NOT NULL DEFAULT '/',
      guest_user_id TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      consumed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS email_consent_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS email_consent_user_idx ON email_consent_events (user_id, id DESC);

    CREATE TABLE IF NOT EXISTS app_states (
      user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      template TEXT NOT NULL,
      payload TEXT NOT NULL DEFAULT '{}',
      scheduled_for TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'failed')),
      dedupe_key TEXT,
      created_at TEXT NOT NULL,
      sent_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS email_jobs_dedupe_idx ON email_jobs (dedupe_key) WHERE dedupe_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS email_jobs_user_idx ON email_jobs (user_id, status);

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      window_start INTEGER NOT NULL,
      count INTEGER NOT NULL
    );
  `)

  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined
  if (!row || row.user_version < SCHEMA_VERSION) {
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
  }
}

export function getDb(): DatabaseSync {
  if (globalThis.__sidequestDb) return globalThis.__sidequestDb
  const dir = resolveDataDir()
  mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(path.join(dir, 'sidequest.sqlite'))
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  migrate(db)
  globalThis.__sidequestDb = db
  return db
}

/** Test helper: drop the cached handle so a fresh SIDEQUEST_DATA_DIR is honoured. */
export function closeDb(): void {
  if (!globalThis.__sidequestDb) return
  globalThis.__sidequestDb.close()
  globalThis.__sidequestDb = undefined
}

export function withTransaction<T>(fn: () => T): T {
  const db = getDb()
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
