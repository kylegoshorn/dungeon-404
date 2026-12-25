import type { Metadata, Viewport } from 'next'
import './local-fonts.css'
import { PrefsBoot } from '@/components/prefs'
import { KeepEarlyInput } from '@/components/early-input'
import { databaseConfigured } from '@/lib/access-policy'
import './globals.css'
import './system.css'


export const metadata: Metadata = {
  title: { default: 'Dungeon 404: The Classroom Crawl', template: '%s · Dungeon 404' },
  description: 'Education is mandatory. Escape not found. An experimental classroom crawl (fictional demonstration data only).',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
}
export const viewport: Viewport = { themeColor: '#10151b', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <KeepEarlyInput />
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
