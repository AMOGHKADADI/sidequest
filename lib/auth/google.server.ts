import { createHash, createPublicKey, randomBytes, verify as verifySignature, type JsonWebKey } from 'node:crypto'

import { getDb } from './db.server'

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_JWKS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs'
const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com'])
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000
const JWKS_TTL_MS = 60 * 60 * 1000

/** Short-lived cookie that ties an OAuth callback to the browser that started it. */
export const OAUTH_STATE_COOKIE = 'sq_oauth_state'

export interface GoogleConfig {
  configured: boolean
  clientId: string | null
  clientSecret: string | null
  redirectUri: string | null
  missing: string[]
}

export function getGoogleConfig(): GoogleConfig {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || null
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || null
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || null
  const missing: string[] = []
  if (!clientId) missing.push('GOOGLE_CLIENT_ID')
  if (!clientSecret) missing.push('GOOGLE_CLIENT_SECRET')
  return { configured: missing.length === 0, clientId, clientSecret, redirectUri, missing }
}

export function resolveGoogleRedirectUri(origin: string, config: GoogleConfig = getGoogleConfig()): string {
  return config.redirectUri ?? `${origin}/api/auth/google/callback`
}

export function getRequestOrigin(headerStore: Headers): string {
  const host = headerStore.get('x-forwarded-host')?.split(',')[0]?.trim() || headerStore.get('host')
  const proto = headerStore.get('x-forwarded-proto')?.split(',')[0]?.trim() || (host?.startsWith('localhost') ? 'http' : 'https')
  return host ? `${proto}://${host}` : 'http://localhost:3000'
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function createOAuthState(input: { nextPath: string; guestUserId: string | null }): {
  state: string
  nonce: string
  codeVerifier: string
  codeChallenge: string
} {
  const state = randomBytes(24).toString('base64url')
  const nonce = randomBytes(16).toString('base64url')
  const codeVerifier = randomBytes(48).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  const now = Date.now()
  const db = getDb()

  // Opportunistic cleanup keeps the table tiny without a scheduler.
  db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').run(new Date(now - OAUTH_STATE_TTL_MS).toISOString())
  db.prepare(
    `INSERT INTO oauth_states (state_hash, nonce, code_verifier, next_path, guest_user_id, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sha256(state),
    nonce,
    codeVerifier,
    input.nextPath,
    input.guestUserId,
    new Date(now).toISOString(),
    new Date(now + OAUTH_STATE_TTL_MS).toISOString(),
  )

  return { state, nonce, codeVerifier, codeChallenge }
}

export interface ConsumedOAuthState {
  nonce: string
  codeVerifier: string
  nextPath: string
  guestUserId: string | null
}

/** Single-use: a state can be redeemed exactly once, even under concurrent callbacks. */
export function consumeOAuthState(state: string): ConsumedOAuthState | null {
  const db = getDb()
  const hash = sha256(state)
  const now = new Date().toISOString()
  const result = db
    .prepare('UPDATE oauth_states SET consumed_at = ? WHERE state_hash = ? AND consumed_at IS NULL AND expires_at > ?')
    .run(now, hash, now)
  if (Number(result.changes) !== 1) return null
  const row = db.prepare('SELECT nonce, code_verifier, next_path, guest_user_id FROM oauth_states WHERE state_hash = ?').get(hash) as
    | { nonce: string; code_verifier: string; next_path: string; guest_user_id: string | null }
    | undefined
  if (!row) return null
  return { nonce: row.nonce, codeVerifier: row.code_verifier, nextPath: row.next_path, guestUserId: row.guest_user_id }
}

export function buildGoogleAuthUrl(input: {
  config: GoogleConfig
  redirectUri: string
  state: string
  nonce: string
  codeChallenge: string
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT)
  url.searchParams.set('client_id', input.config.clientId ?? '')
  url.searchParams.set('redirect_uri', input.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', input.state)
  url.searchParams.set('nonce', input.nonce)
  url.searchParams.set('code_challenge', input.codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  // Always let the person pick which Google account to use.
  url.searchParams.set('prompt', 'select_account')
  return url.toString()
}

export class GoogleAuthError extends Error {
  code: 'token_exchange_failed' | 'invalid_id_token' | 'unverified_email'
  constructor(code: GoogleAuthError['code'], message: string) {
    super(message)
    this.name = 'GoogleAuthError'
    this.code = code
  }
}

export async function exchangeCodeForTokens(input: {
  code: string
  config: GoogleConfig
  redirectUri: string
  codeVerifier: string
}): Promise<string> {
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      code: input.code,
      client_id: input.config.clientId ?? '',
      client_secret: input.config.clientSecret ?? '',
      redirect_uri: input.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: input.codeVerifier,
    }),
    cache: 'no-store',
  }).catch(() => null)

  if (!response || !response.ok) throw new GoogleAuthError('token_exchange_failed', 'Google token exchange failed')
  const payload = (await response.json().catch(() => null)) as { id_token?: unknown } | null
  if (!payload || typeof payload.id_token !== 'string') {
    throw new GoogleAuthError('token_exchange_failed', 'Google did not return an ID token')
  }
  return payload.id_token
}

export interface GoogleIdentity {
  subject: string
  email: string
  emailVerified: boolean
  name: string | null
  picture: string | null
}

interface Jwk {
  kid?: string
  kty?: string
  alg?: string
  n?: string
  e?: string
}

interface JwksCache {
  keys: Jwk[]
  expiresAt: number
}

declare global {
  // eslint-disable-next-line no-var
  var __googleJwksCache: JwksCache | undefined
}

async function fetchJwks(): Promise<Jwk[]> {
  const cached = globalThis.__googleJwksCache
  if (cached && cached.expiresAt > Date.now()) return cached.keys
  const response = await fetch(GOOGLE_JWKS_ENDPOINT, { cache: 'no-store' }).catch(() => null)
  if (!response || !response.ok) throw new GoogleAuthError('invalid_id_token', 'Could not load Google signing keys')
  const body = (await response.json().catch(() => null)) as { keys?: unknown } | null
  const keys = Array.isArray(body?.keys) ? (body!.keys as Jwk[]) : []
  if (keys.length === 0) throw new GoogleAuthError('invalid_id_token', 'Google returned no signing keys')
  const cacheControl = response.headers.get('cache-control') ?? ''
  const maxAgeMatch = /max-age=(\d+)/.exec(cacheControl)
  const ttl = Math.min(JWKS_TTL_MS, maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : JWKS_TTL_MS)
  globalThis.__googleJwksCache = { keys, expiresAt: Date.now() + Math.max(ttl, 60_000) }
  return keys
}

function decodeJsonSegment(segment: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as Record<string, unknown>
  } catch {
    throw new GoogleAuthError('invalid_id_token', 'Malformed ID token segment')
  }
}

/**
 * Verifies Google's ID token locally: RS256 signature against Google's JWKS, then issuer,
 * audience, expiry and nonce. No client secret or token is ever trusted without this check.
 */
export async function verifyGoogleIdToken(
  idToken: string,
  options: { clientId: string; nonce: string; now?: number },
): Promise<GoogleIdentity> {
  const segments = idToken.split('.')
  if (segments.length !== 3) throw new GoogleAuthError('invalid_id_token', 'Malformed ID token')
  const [headerSegment, payloadSegment, signatureSegment] = segments as [string, string, string]

  const header = decodeJsonSegment(headerSegment)
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new GoogleAuthError('invalid_id_token', 'Unexpected signing algorithm')
  }

  let keys = await fetchJwks()
  let jwk = keys.find((key) => key.kid === header.kid)
  if (!jwk) {
    // Key rotation: drop the cache and try once more.
    globalThis.__googleJwksCache = undefined
    keys = await fetchJwks()
    jwk = keys.find((key) => key.kid === header.kid)
  }
  if (!jwk) throw new GoogleAuthError('invalid_id_token', 'Unknown signing key')

  let signatureOk = false
  try {
    const publicKey = createPublicKey({ key: jwk as unknown as JsonWebKey, format: 'jwk' })
    signatureOk = verifySignature(
      'RSA-SHA256',
      Buffer.from(`${headerSegment}.${payloadSegment}`),
      publicKey,
      Buffer.from(signatureSegment, 'base64url'),
    )
  } catch {
    signatureOk = false
  }
  if (!signatureOk) throw new GoogleAuthError('invalid_id_token', 'Bad signature')

  const claims = decodeJsonSegment(payloadSegment)
  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000)

  const issuer = typeof claims.iss === 'string' ? claims.iss : ''
  if (!GOOGLE_ISSUERS.has(issuer)) throw new GoogleAuthError('invalid_id_token', 'Wrong issuer')

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (!audiences.includes(options.clientId)) throw new GoogleAuthError('invalid_id_token', 'Wrong audience')

  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds - 60) {
    throw new GoogleAuthError('invalid_id_token', 'Token expired')
  }
  if (typeof claims.iat === 'number' && claims.iat > nowSeconds + 300) {
    throw new GoogleAuthError('invalid_id_token', 'Token issued in the future')
  }
  if (typeof claims.nonce !== 'string' || claims.nonce !== options.nonce) {
    throw new GoogleAuthError('invalid_id_token', 'Nonce mismatch')
  }
  if (typeof claims.sub !== 'string' || claims.sub.length === 0) {
    throw new GoogleAuthError('invalid_id_token', 'Missing subject')
  }

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : ''
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true'
  if (!email || !emailVerified) throw new GoogleAuthError('unverified_email', 'Google email is not verified')

  return {
    subject: claims.sub,
    email,
    emailVerified: true,
    name: typeof claims.name === 'string' ? claims.name : null,
    picture: typeof claims.picture === 'string' ? claims.picture : null,
  }
}

/** Public verifier exported for tests so the real signature path can be exercised offline. */
export async function verifyJwtWithJwks(input: {
  idToken: string
  keys: Jwk[]
  clientId: string
  nonce: string
  now?: number
}): Promise<GoogleIdentity> {
  globalThis.__googleJwksCache = { keys: input.keys, expiresAt: Date.now() + JWKS_TTL_MS }
  // fetchJwks serves from cache while fresh, so no network call is made here.
  return verifyGoogleIdToken(input.idToken, { clientId: input.clientId, nonce: input.nonce, now: input.now })
}
