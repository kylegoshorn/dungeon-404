import { getSessionUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { gradingReady } from '@/lib/grading/policy'
import { weeklyLedger, type LedgerFilter } from '@/lib/grading/ledger'
import { nameCollisions, schoolGeminiCsv } from '@/lib/grading/school-gemini-csv'
import { GameError } from '@/lib/game/engine'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const fail = (message: string, status: number) => new Response(message, { status, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } })
const validId = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

/**
 * Weekly Gemini CSV for 7th or 8th grade written Bell Work (sixth grade uses Typing.com and is graded
 * outside Dungeon 404). Staff only, scoped to the teacher's classrooms by the ledger. Demo staff can export
 * only fictional demo students; real students need the structured first name + last initial (migration 013).
 */
export async function GET(request: Request) {
  const user = await getSessionUser()
  if (!user || !['teacher', 'admin'].includes(user.role)) return fail('Staff authorization required', 403)
  const p = new URL(request.url).searchParams
  const season = p.get('season') ?? '', c = p.get('c') ?? '', grade = p.get('grade') ?? ''
  const week = p.get('week') ?? '', from = p.get('from') ?? '', to = p.get('to') ?? ''
  const periods = [...new Set(p.getAll('period').flatMap(v => v.split(',')).map(v => v.trim()).filter(Boolean))]
  if (!['7th', '8th'].includes(grade)) return fail('Choose 7th or 8th grade. Sixth grade Bell Work is graded from Typing.com reports, outside Dungeon 404.', 400)
  if (!validId(season) || (c && !validId(c)) || periods.some(v => !/^\d{1,3}$/.test(v)) ||
      (week && !/^[1-9]$/.test(week)) || Boolean(from) !== Boolean(to) ||
      (from && (!validDate(from) || !validDate(to) || from > to || Date.parse(to) - Date.parse(from) > 31 * 86400000)) ||
      (!week && !from) || (week && from)) return fail('Select a season and either a week or a date range of at most 31 days.', 400)
  const f: LedgerFilter = { seasonId: season, classroomIds: c ? [c] : undefined, grade,
    week: week ? Number(week) : undefined, from: from || undefined, to: to || undefined }
  try {
    const db = await getDb()
    if (!(await gradingReady(db))) return fail('Bell Work grading migrations require approval.', 409)
    const weeks = (await weeklyLedger(db, user, f)).filter(w => !periods.length || periods.includes(String(Number(w.period))))
    // Demo staff never export a real student's work (fail closed).
    if (user.isDemo && weeks.some(w => !w.isDemo)) return fail('Fictional demo records only for demo accounts.', 403)
    const collisions = nameCollisions(weeks)
    if (collisions.length) return fail('Two or more students share a first name, last initial, grade and period ('
      + collisions.map(x => `${x.firstName[0].toUpperCase()}${x.firstName.slice(1)} ${x.lastInitial}., period ${x.period}`).join('; ')
      + '). The nine-column CSV cannot tell them apart. Export the other periods, and grade these students manually or with the pseudonymous workbook.', 409)
    const csv = schoolGeminiCsv(weeks)
    const name = `Grade_${grade[0]}_Bell_Work_${week ? 'Week_' + week : from + '_to_' + to}${periods.length ? '_P' + periods.join('-') : ''}.csv`
    return new Response(csv, { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + name + '"' } })
  } catch (e) {
    // Never echo names, responses or SQL errors; GameError messages are written for teachers.
    return fail(e instanceof GameError ? e.message : 'Export unavailable. Check classroom access, configured numeric periods and submission records.', 400)
  }
}
