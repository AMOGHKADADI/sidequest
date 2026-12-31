import { Pool, types, type PoolClient, type QueryResultRow } from 'pg'

// Timestamps come back as ISO-8601 strings so the rest of the app never has to guess a timezone.
const parseTimestamptz = (value: string): string => new Date(value).toISOString()
types.setTypeParser(1184, parseTimestamptz)
types.setTypeParser(1114, (value) => new Date(`${value.replace(' ', 'T')}Z`).toISOString())

declare global {
  // eslint-disable-next-line no-var
  var __sidequestPool: Pool | undefined
}

const SCHEMA_PATTERN = /^[a-z_][a-z0-9_]*$/

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('DATABASE_URL is not configured')
    this.name = 'DatabaseNotConfiguredError'
  }
}

export function hasDatabaseConfig(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim())
}

function buildPoolConfig() {
  const raw = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim()
  if (!raw) throw new DatabaseNotConfiguredError()

  const url = new URL(raw)
  const sslMode = url.searchParams.get('sslmode')
  // Drop the legacy sslmode flag (pg deprecates it) and verify TLS certificates explicitly instead.
  url.searchParams.delete('sslmode')
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)
  const usesTls = !isLocal && sslMode !== 'disable'

  // Only used by the test suite to isolate runs in a throwaway schema.
  const schema = process.env.SIDEQUEST_DATABASE_SCHEMA?.trim()

  return {
    connectionString: url.toString(),
    ssl: usesTls ? { rejectUnauthorized: true } : undefined,
    options: schema && SCHEMA_PATTERN.test(schema) ? `-c search_path=${schema}` : undefined,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
    statement_timeout: 15_000,
    application_name: 'sidequest',
  }
}

export function getPool(): Pool {
  if (globalThis.__sidequestPool) return globalThis.__sidequestPool
  const pool = new Pool(buildPoolConfig())
  // Idle-client errors must never crash the serverless instance; the next query reconnects.
  pool.on('error', (error) => {
    console.error('[v0] postgres pool error:', error.message)
  })
  globalThis.__sidequestPool = pool
  return pool
}

export type Queryable = Pick<Pool, 'query'>

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const result = await getPool().query<T>(text, params)
  return result.rows
}

export async function dbGet<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await dbQuery<T>(text, params)
  return rows[0] ?? null
}

/** Runs a statement and returns the number of affected rows. */
export async function dbRun(text: string, params: unknown[] = []): Promise<number> {
  const result = await getPool().query(text, params)
  return result.rowCount ?? 0
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

/** Test helper: close the cached pool so a fresh configuration is picked up. */
export async function closeDb(): Promise<void> {
  const pool = globalThis.__sidequestPool
  globalThis.__sidequestPool = undefined
  if (pool) await pool.end().catch(() => undefined)
}
