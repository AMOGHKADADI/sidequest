import { NextResponse, type NextRequest } from 'next/server'

import {
  buildGoogleAuthUrl,
  createOAuthState,
  getGoogleConfig,
  getRequestOrigin,
  OAUTH_STATE_COOKIE,
  resolveGoogleRedirectUri,
} from '@/lib/auth/google.server'
import { getViewer } from '@/lib/auth/session.server'
import { safeNextPath } from '@/lib/auth/validation'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const config = getGoogleConfig()
  const origin = getRequestOrigin(request.headers)
  const nextPath = safeNextPath(new URL(request.url).searchParams.get('next'))

  if (!config.configured) {
    return NextResponse.redirect(new URL('/?auth=google_unconfigured', origin))
  }

  const viewer = await getViewer()
  const guestUserId = viewer.status === 'active' && viewer.user.provider === 'guest' ? viewer.user.id : null

  const { state, nonce, codeChallenge } = await createOAuthState({ nextPath, guestUserId })
  const redirectUri = resolveGoogleRedirectUri(origin, config)
  const authUrl = buildGoogleAuthUrl({ config, redirectUri, state, nonce, codeChallenge })

  const response = NextResponse.redirect(authUrl)
  const secure = origin.startsWith('https://')
  // Binds the callback to this browser so a tricked link cannot sign someone into another account.
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/api/auth/google',
    maxAge: 600,
  })
  return response
}
