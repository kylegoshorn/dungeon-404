import { headers } from 'next/headers'
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { SEAT_LAYOUT } from '@/lib/access'
import { enrollmentOverview, freeSeats, pendingRegistrations, qrSvg, registrationReady } from '@/lib/enrollment/registration'
import { EnrollmentWorkspace, type ClassCard } from './client'
import './enrollment.css'

export const metadata = { title: 'Student Enrollment' }
export const dynamic = 'force-dynamic'

async function origin() {
  const h = await headers()
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000').split(',')[0].trim()
  const proto = (h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')).split(',')[0].trim()
  return /^[a-z0-9.:-]+$/i.test(host) ? `${proto === 'http' ? 'http' : 'https'}://${host}` : ''
}

export default async function EnrollmentPage() {
  const user = await requireStaff()
  const db = await getDb()
  const head = (
    <div className="page-head"><div><div className="kicker">My Classes · New crawler intake</div><h1>Student Enrollment</h1></div>
      <p className="muted" style={{ maxWidth: 640 }}>Students create their own crawler with a class code. Registration is <strong>locked</strong> until you open it, every request waits for your approval, and you never see a student&apos;s PIN.</p></div>
  )
  if (!(await registrationReady(db))) return <div className="stack">{head}<p className="notice warn">Student enrollment needs database migration <code>100_student_registration.sql</code>. Existing sign-in is unaffected.</p></div>
  const data = await db.tx(async q => {
    const classes = await enrollmentOverview(q, user)
    const pending = await pendingRegistrations(q, user)
    const unseated = await q.query<{ user_id: string; classroom_id: string; name: string; crawler_name: string }>(
      `select s.user_id, s.classroom_id, coalesce(to_jsonb(s)->>'first_name' || ' ' || (to_jsonb(s)->>'last_initial') || '.', s.real_name) as name, s.crawler_name
       from students s join app_users u on u.id = s.user_id and u.active join classrooms c on c.id = s.classroom_id
       where c.active and ($1 = 'admin' or c.teacher_id = $2)
         and not exists (select 1 from seating_charts sc where sc.classroom_id = s.classroom_id and sc.cells ? s.user_id::text)
       order by name limit 300`, [user.role, user.id])
    const seats: Record<string, number[]> = {}
    for (const c of classes) seats[c.id] = await freeSeats(q, c.id)
    return { classes, pending, unseated, seats }
  })
  const base = await origin()
  const cards: ClassCard[] = []
  for (const c of data.classes) {
    const url = `${base}/join?code=${c.code}`
    cards.push({ ...c, url, qr: await qrSvg(url), freeSeats: data.seats[c.id] ?? [], pending: data.pending.filter(p => p.classroomId === c.id), unseated: data.unseated.filter(u => u.classroom_id === c.id).map(u => ({ id: u.user_id, name: u.name, crawler: u.crawler_name })) })
  }
  return <div className="stack">{head}<EnrollmentWorkspace classes={cards} seatOrder={SEAT_LAYOUT.seats} /></div>
}
