// Class-only tools (seating, attendance, pacing, Today's Classroom, timers): with a whole grade selected and more
// than one period in it, ask which period instead of guessing. Server component helper; no client state.
import { requireStaff } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { staffClassrooms, teacherScope } from '@/lib/teacher-data'
import { ChooseClass } from './workspace-ui'

export async function classGate(what: string, sp: { c?: string; grade?: string }, href: (id: string) => string) {
  const user = await requireStaff(), db = await getDb(), classes = await staffClassrooms(db, user)
  const scope = await teacherScope(classes, sp)
  if (!scope) return { el: <p className="notice">No authorized classrooms. Ask an administrator to assign your classes.</p> }
  if (!scope.cls) return { el: <div className="stack ws"><ChooseClass what={what} classes={scope.gradeClasses} href={href} /></div> }
  return { id: scope.cls.id, el: null }
}
