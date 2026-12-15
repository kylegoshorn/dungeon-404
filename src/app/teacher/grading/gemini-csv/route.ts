import { getSessionUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { gradingReady } from '@/lib/grading/policy'
import { weeklyLedger, type LedgerFilter } from '@/lib/grading/ledger'
import { schoolGeminiCsv } from '@/lib/grading/school-gemini-csv'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (message: string, status: number) => new Response(message, { status, headers })
const validId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

export async function GET(request: Request) {
  const user = await getSessionUser()
  if (!user || !['teacher', 'admin'].includes(user.role)) return fail('Staff authorization required', 403)
  // This first implementation is deliberately limited to fictional demo accounts.
  // Do not remove until the structured-name migration and district privacy review are complete.
  if (!user.isDemo) return fail('School Gemini CSV is awaiting the approved student-data minimization release.', 403)
  const p = new URL(request.url).searchParams
  const season = p.get('season') ?? '', c = p.get('c') ?? '', student = p.get('student') ?? ''
  const week = p.get('week') ?? '', world = p.get('world') ?? '', grade = p.get('grade') ?? '', period = p.get('period') ?? ''
  const from = p.get('from') ?? '', to = p.get('to') ?? ''
  if (!validId(season) || (c && !validId(c)) || (student && !validId(student)) ||
      (week && !/^[1-9]$/.test(week)) || (world && !/^[1-3]$/.test(world)) || (grade && !/^[678]th$/.test(grade)) ||
      (period && !/^\d+$/.test(period)) || Boolean(from) !== Boolean(to) ||
      (from && (!validDate(from) || !validDate(to) || from > to || Date.parse(to) - Date.parse(from) > 31 * 86400000)) ||
      (!week && !from)) return fail('Select a season and week or a bounded date range; review grade and period filters.', 400)
  const f: LedgerFilter = { seasonId: season, classroomIds: c ? [c] : undefined, studentId: student || undefined,
    week: week ? Number(week) : undefined, world: world ? Number(world) : undefined, grade: grade || undefined, period: period || undefined,
    from: from || undefined, to: to || undefined }
  try {
    const db = await getDb()
    if (!(await gradingReady(db))) return fail('Bell Work grading migrations require approval.', 409)
    const weeks = await weeklyLedger(db, user, f)
    // Fail closed if a demo account can see any non-demo account in the selected ledger.
    const ids = [...new Set(weeks.map(w => w.studentId))]
    if (ids.length) {
      const [row] = await db.query<{ count: number }>(
        'select count(*)::int as count from app_users where id = any($1::uuid[]) and is_demo = true', [ids])
      if (row?.count !== ids.length) return fail('Fictional demo records only until privacy approval.', 403)
    }
    const csv = schoolGeminiCsv(weeks)
    const name = 'Grade_' + (grade ? grade[0] : 'All') + '_Bell_Work_' + (week ? 'Week_' + week : from) + '.csv'
    return new Response(csv, { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + name + '"' } })
  } catch {
    // Do not include names, responses, SQL errors or other private data in error output.
    return fail('Export unavailable. Check classroom access, configured numeric periods and submission records.', 400)
  }
}
