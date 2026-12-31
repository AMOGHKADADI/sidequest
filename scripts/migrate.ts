import { existsSync } from 'node:fs'

import { closeDb, hasDatabaseConfig } from '../lib/auth/db.server'
import { runMigrations } from '../lib/auth/migrate.server'

// Convenience for local runs: Next.js loads .env.development.local automatically, plain node does not.
if (!process.env.DATABASE_URL) {
  for (const file of ['.env.local', '.env.development.local']) {
    if (existsSync(file)) {
      process.loadEnvFile(file)
      if (process.env.DATABASE_URL) break
    }
  }
}

async function main(): Promise<void> {
  if (!hasDatabaseConfig()) {
    console.error('DATABASE_URL (or POSTGRES_URL) is not set. Nothing to migrate.')
    process.exitCode = 1
    return
  }
  // Prefer the direct connection for schema work; the pooled one is for runtime queries.
  if (process.env.DATABASE_URL_UNPOOLED) process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED

  const applied = await runMigrations()
  console.log(applied.length > 0 ? `applied migrations: ${applied.join(', ')}` : 'database is up to date')
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => closeDb())
