import type { Metadata, Viewport } from 'next'
import { Chakra_Petch, Atkinson_Hyperlegible, JetBrains_Mono } from 'next/font/google'
import { PrefsBoot } from '@/components/prefs'
import { databaseConfigured } from '@/lib/access-policy'
import './globals.css'
import './system.css'

const display = Chakra_Petch({ subsets: ['latin'], weight: ['600', '700'], variable: '--f-display', display: 'swap' })
const body = Atkinson_Hyperlegible({ subsets: ['latin'], weight: ['400', '700'], variable: '--f-body', display: 'swap' })
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['500', '700', '800'], variable: '--f-mono', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'Dungeon 404: The Classroom Crawl', template: '%s · Dungeon 404' },
  description: 'Education is mandatory. Escape not found. An experimental classroom crawl (fictional demonstration data only).',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
}
export const viewport: Viewport = { themeColor: '#10151b', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <PrefsBoot />
        {databaseConfigured() ? children : <NotConnected />}
      </body>
    </html>
  )
}

/** Preview/staging deployments deliberately have no database: say so plainly (never fall back to another database). */
function NotConnected() {
  return (
    <main id="main" className="stack" style={{ maxWidth: 640, margin: '12vh auto', padding: '0 1.25rem' }}>
      <div className="kicker">Dungeon 404 · preview deployment</div>
      <h1>Database not connected</h1>
      <p>This preview or staging deployment intentionally has no database, so no classroom or student data can be read from it.</p>
      <p className="muted">Use the production address for classroom use. Developers test on a local PostgreSQL database.</p>
    </main>
  )
}
