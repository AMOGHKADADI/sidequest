import { NextResponse, type NextRequest } from 'next/server'

import {
  consumeOAuthState,
  exchangeCodeForTokens,
  getGoogleConfig,
  getRequestOrigin,
  GoogleAuthError,
  OAUTH_STATE_COOKIE,
  resolveGoogleRedirectUri,
  verifyGoogleIdToken,
} from '@/lib/auth/google.server'
import { createSession } from '@/lib/auth/session.server'
import { adoptGuestData, createUser, refreshProviderEmail, touchLastSignIn } from '@/lib/auth/users.server'
import { safeNextPath } from '@/lib/auth/validation'

export const dynamic = 'force-dynamic'

function clearStateCookie(response: NextResponse, origin: string) {
  const secure = origin.startsWith('https://')
  response.cookies.set(OAUTH_STATE_COOKIE, '', {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/api/auth/google',
    maxAge: 0,
  })
  return response
}

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request.headers)
  const fail = (code: string) => clearStateCookie(NextResponse.redirect(new URL(`/?auth=${code}`, origin)), origin)

  const config = getGoogleConfig()
  if (!config.configured || !config.clientId) return fail('google_unconfigured')

  const url = new URL(request.url)
  const providerError = url.searchParams.get('error')
  const state = url.searchParams.get('state')
  const code = url.searchParams.get('code')

  if (providerError) return fail(providerError === 'access_denied' ? 'google_cancelled' : 'google_failed')

  const cookieState = request.cookies.get(OAUTH_STATE_COOKIE)?.value
  if (!state || !cookieState || state !== cookieState || !code) return fail('google_state')

  const consumed = consumeOAuthState(state)
  if (!consumed) return fail('google_state')

  try {
    const redirectUri = resolveGoogleRedirectUri(origin, config)
    const idToken = await exchangeCodeForTokens({ code, config, redirectUri, codeVerifier: consumed.codeVerifier })
    const identity = await verifyGoogleIdToken(idToken, { clientId: config.clientId, nonce: consumed.nonce })

    const { user, created } = createUser({
      provider: 'google',
      providerSubject: identity.subject,
      email: identity.email,
      emailVerified: identity.emailVerified,
    })
    if (!created) refreshProviderEmail(user.id, identity.email, identity.emailVerified)

    // Only for a brand-new account: a guest's saved progress and chosen name move over with them.
    if (created && consumed.guestUserId) adoptGuestData(consumed.guestUserId, user.id)

    touchLastSignIn(user.id)
    await createSession(user.id, { userAgent: request.headers.get('user-agent') })

    const target = new URL(safeNextPath(consumed.nextPath), origin)
    return clearStateCookie(NextResponse.redirect(target), origin)
  } catch (error) {
    if (error instanceof GoogleAuthError && error.code === 'unverified_email') return fail('google_unverified')
    console.log('[v0] Google sign-in failed:', error instanceof Error ? error.message : error)
    return fail('google_failed')
  }
}
