import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms } from '@/lib/teacher-data'
import { studentDirectory } from '@/lib/intake/students'
import { StudentTable } from './client'

export const metadata = { title: 'Student Management' }

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; c?: string; status?: string; onboarding?: string }> }) {
  const user = await requireStaff()
  const sp = await searchParams
  const db = await getDb()
  const classes = await staffClassrooms(db, user)
  const status = sp.status === 'inactive' || sp.status === 'all' ? sp.status : 'active'
  const rows = await studentDirectory(db, user, { search: sp.q, classroomId: sp.c, status, onboarding: sp.onboarding === 'pending' ? 'pending' : 'any' })
  return (
    <div className="stack">
      <div className="page-head"><div><div className="kicker">Classroom · Accounts and enrollment</div><h1>Student Management</h1></div>
        <p className="muted" style={{ maxWidth: 600 }}>Search, transfer, deactivate and restore students in your classes. Deactivating turns sign-in off and keeps every record (XP, collections, awards, history). Accounts are never deleted here. New students arrive through <Link href="/teacher/roster-import">Roster Import</Link>.</p></div>
      <form className="row panel" role="search" style={{ flexWrap: 'wrap', gap: '.5rem', padding: '.6rem' }}>
        <input name="q" defaultValue={sp.q ?? ''} placeholder="Name, crawler name or student ID" aria-label="Search students" style={{ minWidth: 240 }} />
        <select name="c" defaultValue={sp.c ?? ''} aria-label="Filter by class"><option value="">All my classes</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select name="status" defaultValue={status} aria-label="Account status"><option value="active">Active</option><option value="inactive">Deactivated / returning review</option><option value="all">All</option></select>
        <label className="row"><input type="checkbox" name="onboarding" value="pending" defaultChecked={sp.onboarding === 'pending'} style={{ minHeight: 0 }} /> Orientation not finished</label>
        <button className="btn primary" type="submit">Filter</button>
      </form>
      {status === 'inactive' && <p className="notice">Deactivated students keep everything they earned. Restore a returning student here, or re-import them with their school ID in Roster Import.</p>}
      <StudentTable rows={rows.map(r => ({ id: r.user_id, code: r.student_code, name: r.real_name, crawler: r.crawler_name, classroomId: r.classroom_id, classroom: r.classroom, active: r.active, xp: r.xp, level: r.level, lifetime: r.lifetime_xp, onboarding: r.onboarding, lastSession: r.last_session }))}
        classes={classes.map(c => ({ id: c.id as string, name: c.name as string }))} />
    </div>
  )
}
