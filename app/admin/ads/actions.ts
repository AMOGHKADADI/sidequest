'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { ADMIN_COOKIE, adminToken, expectedSessionValue, safeEqual } from './admin-auth'

export async function isAdsAdminAuthenticated(): Promise<boolean> {
  const token = adminToken()
  if (!token) return false
  const store = await cookies()
  const session = store.get(ADMIN_COOKIE)?.value
  if (!session) return false
  return safeEqual(session, expectedSessionValue(token))
}

export async function signInToAdsAdmin(formData: FormData): Promise<void> {
  const token = adminToken()
  if (!token) redirect('/admin/ads?error=unconfigured')

  const submitted = formData.get('token')
  if (typeof submitted !== 'string' || !safeEqual(submitted, token)) {
    redirect('/admin/ads?error=invalid')
  }

  const store = await cookies()
  store.set(ADMIN_COOKIE, expectedSessionValue(token), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/admin/ads',
    maxAge: 60 * 60 * 8,
  })
  redirect('/admin/ads')
}

export async function signOutOfAdsAdmin(): Promise<void> {
  const store = await cookies()
  store.delete({ name: ADMIN_COOKIE, path: '/admin/ads' })
  redirect('/admin/ads')
}
