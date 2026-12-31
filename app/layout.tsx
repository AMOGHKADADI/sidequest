import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Archivo_Black, DM_Sans } from 'next/font/google'
import './globals.css'

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
})

const archivoBlack = Archivo_Black({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-archivo-black',
})

export const metadata: Metadata = {
  title: 'SideQuest — make 2027 a year worth remembering',
  description:
    'Plan. Do. Crash. Recover. Repeat. SideQuest turns your 2027 bucket list into goals, milestones and tiny daily quests, keeps your progress on your account, and turns your week into shareable lore.',
  generator: 'v0.app',
  applicationName: 'SideQuest',
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#e4d9fa',
  colorScheme: 'light',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${archivoBlack.variable} bg-backdrop`}>
      <head>
        {/* Ads slot: Google AdSense loader (async, non-blocking). */}
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5099095840765882"
          crossOrigin="anonymous"
        />
      </head>
      <body className="min-h-dvh bg-backdrop font-sans text-foreground antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
