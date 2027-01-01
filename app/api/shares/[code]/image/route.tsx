import { ImageResponse } from 'next/og'
import { NextResponse, type NextRequest } from 'next/server'

import { ShareOgImage } from '@/components/share/og-image'
import { getPublicShare } from '@/lib/share/share.server'

export const dynamic = 'force-dynamic'

type LoadedFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: 'normal' }

declare global {
  // eslint-disable-next-line no-var
  var __sidequestOgFonts: LoadedFont[] | undefined
}

async function fetchFont(name: string, weight: 400 | 700, queryFamily: string): Promise<LoadedFont | null> {
  try {
    const css = await fetch(`https://fonts.googleapis.com/css2?family=${queryFamily}:wght@${weight}&display=swap`, {
      // A plain UA makes Google Fonts serve TrueType, which is what Satori can rasterise.
      headers: { 'user-agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5000),
      cache: 'force-cache',
    }).then((res) => (res.ok ? res.text() : ''))
    const match = css.match(/src: url\(([^)]+)\) format\('(opentype|truetype)'\)/)
    if (!match) return null
    const data = await fetch(match[1], { signal: AbortSignal.timeout(6000) }).then((res) => (res.ok ? res.arrayBuffer() : null))
    if (!data) return null
    return { name, data, weight, style: 'normal' }
  } catch {
    return null
  }
}

async function loadFonts(): Promise<LoadedFont[]> {
  if (globalThis.__sidequestOgFonts) return globalThis.__sidequestOgFonts
  const loaded = (
    await Promise.all([fetchFont('Archivo Black', 400, 'Archivo+Black'), fetchFont('DM Sans', 400, 'DM+Sans'), fetchFont('DM Sans', 700, 'DM+Sans')])
  ).filter((font): font is LoadedFont => font !== null)
  if (loaded.length > 0) globalThis.__sidequestOgFonts = loaded
  return loaded
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const share = await getPublicShare(code).catch(() => null)
  if (!share) {
    return new NextResponse('This SideQuest link is no longer available.', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    })
  }

  const requestUrl = new URL(request.url)
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? requestUrl.host).split(',')[0].trim()
  const siteUrl = `${host}/s/${code}`
  const fonts = await loadFonts()

  return new ImageResponse(<ShareOgImage snapshot={share.snapshot} siteUrl={siteUrl} />, {
    width: 1200,
    height: 630,
    fonts: fonts.length > 0 ? fonts : undefined,
    headers: { 'cache-control': 'public, max-age=60, s-maxage=300' },
  })
}
