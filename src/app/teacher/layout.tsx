import {calendarReady,reconcile} from '@/lib/season/server'
import { requireStaff } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { mustChangePassword } from '@/lib/security/accounts'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { logout } from '@/app/actions/auth'
import { PrefsMenu } from '@/components/prefs'
import { WorkspaceShell } from '@/components/navigation/shell'
import './workspace.css'
export const maxDuration=60
export const dynamic = 'force-dynamic'
export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireStaff()
  const db=await getDb()
  if(await mustChangePassword(db,user.id))redirect('/account')
  if(await calendarReady(db)){
    const [season]=await db.query("select id from seasons where status='active'")
    const scopes=await staffClassrooms(db,user)
    if(season)for(const grade of new Set(scopes.map(c=>String(c.campaign_grade))))await db.tx(q=>reconcile(q,season.id,grade))
  }
  const classes = (await staffClassrooms(db, user)).map((c) => ({
    id: String(c.id),
    name: String(c.name),
  }))
  const selected = await pickClass(classes)
  return (
    <WorkspaceShell
      teacher
      admin={user.role === 'admin'}
      classes={classes}
      initialClass={selected?.id}
      identity={user.displayName}
      controls={
        <>
          <PrefsMenu />
          <form action={logout}>
            <button className="btn sm ghost">Sign out</button>
          </form>
        </>
      }
    >
      {user.isDemo && (
        <p className="notice warn">
          Demonstration environment: every student here is fictional. Canvas
          remains the official gradebook.
        </p>
      )}
      {children}
    </WorkspaceShell>
  )
}
