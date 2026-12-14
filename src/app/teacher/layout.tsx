import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { logout } from '@/app/actions/auth'
import { PrefsMenu } from '@/components/prefs'
import { WorkspaceShell } from '@/components/navigation/shell'
export const dynamic = 'force-dynamic'
export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireStaff()
  const classes = (await staffClassrooms(await getDb(), user)).map((c) => ({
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
