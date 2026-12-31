/** Public origin of the incoming request, honouring the proxy headers Vercel sets. */
export function getRequestOrigin(headerStore: Headers): string {
  const host = headerStore.get('x-forwarded-host')?.split(',')[0]?.trim() || headerStore.get('host')
  const proto = headerStore.get('x-forwarded-proto')?.split(',')[0]?.trim() || (host?.startsWith('localhost') ? 'http' : 'https')
  return host ? `${proto}://${host}` : 'http://localhost:3000'
}
