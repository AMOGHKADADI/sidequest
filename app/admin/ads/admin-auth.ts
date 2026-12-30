import { createHmac, timingSafeEqual } from 'node:crypto'

export const ADMIN_COOKIE = 'sq_ads_admin'

export function adminToken(): string | null {
  const token = process.env.ADS_ADMIN_TOKEN
  if (!token || token.length < 16) return null
  return token
}

export function expectedSessionValue(token: string): string {
  return createHmac('sha256', token).update('sidequest-ads-admin-v1').digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a)
  const bufferB = Buffer.from(b)
  if (bufferA.length !== bufferB.length) return false
  return timingSafeEqual(bufferA, bufferB)
}
