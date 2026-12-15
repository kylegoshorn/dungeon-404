import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, pickClass } from '@/lib/teacher-data'
import { TodayClassroom } from '../today-classroom'
export const metadata = { title: 'Today’s Classroom' }
export const dynamic = 'force-dynamic'
export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireStaff(), db = await getDb(), classes = await staffClassrooms(db, user)
  const cls = await pickClass(classes, (await searchParams).c)
  if (!cls) return <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p>
  return <TodayClassroom db={db} user={user} classes={classes as never} cls={cls as never} base="/teacher/today" />
}
