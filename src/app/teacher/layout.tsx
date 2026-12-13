import Link from 'next/link'
import { Suspense } from 'react'
import { requireStaff } from '@/lib/auth'
import { logout } from '@/app/actions/auth'
import { Corp } from '@/components/art'
import { PrefsMenu } from '@/components/prefs'
import { TeacherNav } from '@/components/teacher/nav'

export const dynamic = 'force-dynamic'

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff()
  return (
    <div className="teacher-shell">
      <aside className="sidebar" aria-label="Teacher navigation">
        <div className="brand-block" style={{ padding: '.3rem .5rem .6rem' }}>
          <Link href="/teacher" className="brand"><Corp /><span>DUNGEON <b>404</b></span></Link>
          <div className="dim" style={{ marginTop: '.4rem' }}>Overseer Console · {user.displayName}</div>
        </div>
        <Suspense><TeacherNav isAdmin={user.role === 'admin'} /></Suspense>
        <div className="spacer" />
        <div className="row brand-block" style={{ padding: '.5rem' }}><PrefsMenu /><form action={logout}><button className="btn sm ghost">Sign out</button></form></div>
      </aside>
      <main id="main" className="main" style={{ maxWidth: 'none' }}>
        {user.isDemo && <p className="notice warn" style={{ marginTop: 0 }}>Demonstration environment: every student here is fictional. Canvas remains the official gradebook.</p>}
        {children}
      </main>
    </div>
  )
}
