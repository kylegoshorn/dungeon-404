import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { classGate } from '../gate'
import { TodayClassroom } from '../today-classroom'
export const metadata = { title: 'Today’s Classroom' }
export const dynamic = 'force-dynamic'
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; grade?: string }> }) {
  const gate = await classGate('Today’s Classroom', await searchParams, id => `/teacher/today?c=${id}`)
  if (gate.el) return gate.el
  const user = await requireStaff(), db = await getDb(), classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, gate.id)
  if (!cls) return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
  return <TodayClassroom db={db} user={user} classes={classes as never} cls={cls as never} base="/teacher/today" />
}
