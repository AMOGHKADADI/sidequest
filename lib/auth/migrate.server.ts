import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { PoolClient } from 'pg'

import { getPool } from './db.server'

const MIGRATIONS_DIR = path.join(process.cwd(), 'db', 'migrations')
// Arbitrary constant shared by every deploy so two migration runs can never interleave.
const MIGRATION_LOCK_ID = 20270207

export class MigrationError extends Error {
  constructor(version: string, cause: unknown) {
    super(`migration ${version} failed: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'MigrationError'
  }
}

/**
 * Applies every `db/migrations/*.sql` file that has not been recorded in `schema_migrations`,
 * each inside its own transaction under an advisory lock. Safe to run repeatedly.
 */
export async function runMigrations(): Promise<string[]> {
  const client: PoolClient = await getPool().connect()
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID])
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)

    const files = (await readdir(MIGRATIONS_DIR)).filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name)).sort()
    const appliedRows = await client.query<{ version: string }>('SELECT version FROM schema_migrations')
    const applied = new Set(appliedRows.rows.map((row) => row.version))
    const newlyApplied: string[] = []

    for (const file of files) {
      const version = file.slice(0, -4)
      if (applied.has(version)) continue
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
      try {
        await client.query('BEGIN')
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version])
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined)
        throw new MigrationError(version, error)
      }
      newlyApplied.push(version)
    }

    return newlyApplied
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => undefined)
    client.release()
  }
}
