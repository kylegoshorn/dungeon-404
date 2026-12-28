import {calendarReady,reconcile} from '@/lib/season/server'
import { requireStaff } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { mustChangePassword } from '@/lib/security/accounts'
import { getDb } from '@/lib/db'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { catchUpAfterVisit } from '@/lib/achievements/catch-up'
import { staffClassrooms } from '@/lib/teacher-data'
import { SCOPE_COOKIES } from '@/lib/scope'
import {currentPeriod} from '@/lib/classroom/current-period'
import { logout } from '@/app/actions/auth'
import { PrefsMenu } from '@/components/prefs'
import { WorkspaceShell } from '@/components/navigation/shell'
import { RehearsalBanner } from '@/components/rehearsal-banner'
import './workspace.css'
import './premium.css'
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
  const classroomRows=await staffClassrooms(db,user)
  const current=await currentPeriod(db,classroomRows)
  const classes = classroomRows.map((c) => ({
    id: String(c.id),
    name: String(c.name),
    grade: String(c.campaign_grade),
    period: String(c.period ?? ''),
  }))
  after(() => catchUpAfterVisit(db)) // automatic achievements; does nothing while they are off
  const jar = await cookies()
  const saved = { cls: jar.get(SCOPE_COOKIES.cls)?.value ?? (current?String(current.id):null), grade: jar.get(SCOPE_COOKIES.grade)?.value ?? (current?String(current.campaign_grade):null), scope: jar.get(SCOPE_COOKIES.scope)?.value ?? (current?'class':null) }
  return (
    <WorkspaceShell
      teacher
      projectorKey={'d404.projector.v1:'+user.id}
      admin={user.role === 'admin'}
      classes={classes}
      currentClassId={current?String(current.id):null}
      initialSaved={saved}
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
        <p className="demo-banner" role="note">
          Demonstration environment · every student here is fictional · Canvas remains the official gradebook
        </p>
      )}
      {children}
      <RehearsalBanner controls />
    </WorkspaceShell>
  )
}
