import { NextResponse, type NextRequest } from 'next/server'

import { getRequestOrigin } from '@/lib/auth/request.server'
import {
  findReferrerByCode,
  isValidReferralCode,
  REFERRAL_COOKIE,
  REFERRAL_COOKIE_MAX_AGE_SECONDS,
} from '@/lib/referral/referral.server'

export const dynamic = 'force-dynamic'

/**
 * Invite links land here. The server checks the code really belongs to an account, then remembers
 * it in an http-only cookie for 30 days (first touch wins) and sends the visitor to the app.
 * Nothing about the visit is credited yet — attribution only happens when a new account is created.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params
  const origin = getRequestOrigin(request.headers)
  const response = NextResponse.redirect(new URL('/', origin))

  const alreadyAttributed = Boolean(request.cookies.get(REFERRAL_COOKIE)?.value)
  if (!alreadyAttributed && isValidReferralCode(code)) {
    try {
      const referrer = await findReferrerByCode(code)
      if (referrer) {
        response.cookies.set(REFERRAL_COOKIE, code, {
          httpOnly: true,
          secure: origin.startsWith('https://'),
          sameSite: 'lax',
          path: '/',
          maxAge: REFERRAL_COOKIE_MAX_AGE_SECONDS,
        })
      }
    } catch (error) {
      console.log('[v0] referral landing lookup failed:', error instanceof Error ? error.message : error)
    }
  }

  return response
}
