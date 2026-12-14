// Bell Work history and family-facing reports. Facts and teacher-approved results only:
// no AI suggestions or flags, no private check-in reasons, no exception/accommodation notes, no attendance detail,
// and nothing about other students. Scoped to classrooms the staff member is authorized for.
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { assertStudents } from '../access.ts'
import { audit, GameError } from '../game/engine.ts'
import { WORLDS } from '../worlds.ts'
import { weeklyLedger, type LedgerFilter } from './ledger.ts'
import type { Block } from '../sheets/pdf-write.ts'
import type { Cell } from '../sheets/xlsx-write.ts'

export type ReportType = 'weekly' | 'detailed' | 'quarter' | 'combined'
export type Range =
  | { kind: 'week'; seasonId: string; week: number }
  | { kind: 'world'; seasonId: string; world: number }
  | { kind: 'quarter'; seasonId: string }
  | { kind: 'custom'; from: string; to: string; seasonId?: string }

export type ReportDay = { date: string; lesson: string; question: string; original: string | null; revised: string | null; submittedAt: string | null; revisedAt: string | null; deadline: string; status: string; points: number | null; maxPoints: number | null; comment: string }
export type ReportWeek = { seasonId: string; week: number; world: string; classroom: string; required: number; submitted: number; onTime: number; late: number; missing: number; excused: number; open: number; completionPct: number | null; summary: string; grade: { points: number; maxPoints: number; comment: string; stale?: boolean } | null; days: ReportDay[] }
export type StudentReport = { studentId: string; name: string; grade: string; rangeLabel: string; generatedAt: string; weeks: ReportWeek[]; totals: { required: number; submitted: number; onTime: number; late: number; missing: number; excused: number; points: number; maxPoints: number; completionPct: number | null } }

const TZ = 'America/Indiana/Indianapolis'
export const schoolTime = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-'

export function parseRange(p: Record<string, string | undefined>): Range {
  const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined), date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined)
  const season = uuid(p.season), n = Number(p.n)
  if (p.range === 'custom') { const from = date(p.from), to = date(p.to); if (!from || !to || from > to) throw new GameError('Choose a valid date range'); return { kind: 'custom', from, to, seasonId: season } }
  if (!season) throw new GameError('Choose a season')
  if (p.range === 'week') { if (!(n >= 1 && n <= 9)) throw new GameError('Choose week 1–9'); return { kind: 'week', seasonId: season, week: n } }
  if (p.range === 'world') { if (!(n >= 1 && n <= 3)) throw new GameError('Choose world 1–3'); return { kind: 'world', seasonId: season, world: n } }
  return { kind: 'quarter', seasonId: season }
}

function rangeLabel(r: Range, seasonName: string) {
  if (r.kind === 'week') return `${seasonName} · Week ${r.week} (${WORLDS[Math.ceil(r.week / 3) - 1].name})`
  if (r.kind === 'world') return `${seasonName} · World ${r.world}: ${WORLDS[r.world - 1].name} (weeks ${3 * r.world - 2}–${3 * r.world})`
  if (r.kind === 'quarter') return `${seasonName} · Full quarter`
  return `${r.from} to ${r.to}`
}

export async function studentReport(q: Queryable, user: SessionUser, studentId: string, range: Range): Promise<StudentReport> {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403)
  await assertStudents(q, user, [studentId])
  const [s] = await q.query<{ real_name: string; grade: string }>('select s.real_name, c.campaign_grade as grade from students s join classrooms c on c.id = s.classroom_id where s.user_id = $1', [studentId])
  const f: LedgerFilter = { studentId, seasonId: range.seasonId }
  if (range.kind === 'week') f.week = range.week
  if (range.kind === 'world') f.world = range.world
  if (range.kind === 'custom') { f.from = range.from; f.to = range.to }
  const [season] = range.seasonId ? await q.query<{ name: string }>('select name from seasons where id = $1', [range.seasonId]) : []
  const groups = (await weeklyLedger(q, user, f)).sort((a, b) => a.week - b.week || a.classroom.localeCompare(b.classroom))
  const weeks: ReportWeek[] = groups.map(g => ({
    seasonId: g.seasonId, week: g.week, world: WORLDS[g.world - 1].name, classroom: `${g.grade} · Period ${g.period}`,
    required: g.required, submitted: g.submitted, onTime: g.onTime, late: g.late, missing: g.missing, excused: g.excused, open: g.open, completionPct: g.completionPct, summary: g.summary,
    grade: g.weekGrade ? { points: g.weekGrade.points, maxPoints: g.weekGrade.maxPoints, comment: g.weekGrade.comment, stale: g.weekGrade.stale } : null,
    days: [...g.days].sort((a, b) => a.date.localeCompare(b.date)).map(d => ({
      date: d.date, lesson: d.lesson, question: d.question, original: d.original, revised: d.revision > 1 ? d.response : null, submittedAt: d.submittedAt, revisedAt: d.revision > 1 ? d.revisedAt : null,
      deadline: d.deadline, status: d.status === 'not required' ? 'excused' : d.status, points: d.evaluation?.points ?? null, maxPoints: d.evaluation?.maxPoints ?? null, comment: d.evaluation?.comment ?? '',
    })),
  }))
  const t = weeks.reduce((a, w) => ({ required: a.required + w.required, submitted: a.submitted + w.submitted, onTime: a.onTime + w.onTime, late: a.late + w.late, missing: a.missing + w.missing, excused: a.excused + w.excused, points: a.points + (w.grade?.points ?? 0), maxPoints: a.maxPoints + (w.grade?.maxPoints ?? 0) }), { required: 0, submitted: 0, onTime: 0, late: 0, missing: 0, excused: 0, points: 0, maxPoints: 0 })
  return { studentId, name: s.real_name, grade: s.grade, rangeLabel: rangeLabel(range, season?.name ?? ''), generatedAt: new Date().toISOString(), weeks, totals: { ...t, completionPct: t.required ? Math.round((t.submitted / t.required) * 1000) / 10 : null } }
}

export async function logReportExport(q: Queryable, user: SessionUser, studentIds: string[], type: ReportType, format: string, range: Range) {
  await audit(q, user.id, 'report.export', 'students', String(studentIds.length), { type, format, range: range.kind, students: studentIds })
}

const pct = (v: number | null) => (v == null ? '-' : `${v}%`)
const gradeText = (g: ReportWeek['grade']) => (!g ? 'Not yet approved' : g.stale ? 'Being re-reviewed by the teacher' : `${g.points}/${g.maxPoints}`)

/** PDF blocks for one student. */
export function reportBlocks(r: StudentReport, type: ReportType): Block[] {
  const b: Block[] = [
    { kind: 'title', text: `Bell Work ${type === 'detailed' ? 'Detailed Record' : type === 'quarter' ? 'Quarterly Overview' : type === 'combined' ? 'Summary and Detailed Record' : 'Weekly Summary'}` },
    { kind: 'text', text: `${r.name} · Grade ${r.grade.replace(/\D/g, '')} · ${r.rangeLabel}`, bold: true },
    { kind: 'text', text: `Prepared ${schoolTime(r.generatedAt)} (school time). Completion counts on-time and late submissions; quality is graded separately by the teacher.`, size: 8.5, muted: true },
    { kind: 'rule' },
  ]
  if (!r.weeks.length) { b.push({ kind: 'text', text: 'No Bell Work activities were assigned in this period.' }); return b }
  if (type === 'weekly' || type === 'combined') {
    for (const w of r.weeks) {
      b.push({ kind: 'heading', text: `Week ${w.week} · ${w.world} · ${w.classroom}` })
      b.push({ kind: 'table', columns: [{ label: 'Required', width: 1 }, { label: 'Submitted', width: 1 }, { label: 'On time', width: 1 }, { label: 'Late', width: 1 }, { label: 'Missing', width: 1 }, { label: 'Excused', width: 1 }, { label: 'Completion', width: 1.3 }, { label: 'Approved grade', width: 1.6 }],
        rows: [[String(w.required), String(w.submitted), String(w.onTime), String(w.late), String(w.missing), String(w.excused), `${w.summary} (${pct(w.completionPct)})`, gradeText(w.grade)]] })
      b.push({ kind: 'table', columns: [{ label: 'Date', width: 1 }, { label: 'Status', width: 1.2 }, { label: 'Submitted (school time)', width: 1.6 }],
        rows: w.days.map(d => [d.date, d.status, d.submittedAt ? schoolTime(d.submittedAt) : '-']) })
      if (w.grade?.comment) b.push({ kind: 'text', text: `Teacher comment: ${w.grade.comment}` })
    }
  }
  if (type === 'detailed' || type === 'combined') {
    if (type === 'combined') b.push({ kind: 'pagebreak' }, { kind: 'heading', text: 'Detailed record' })
    for (const w of r.weeks) for (const d of w.days) {
      b.push({ kind: 'heading', text: `${d.date} · ${d.lesson}` })
      b.push({ kind: 'text', text: `Question: ${d.question}`, bold: true })
      b.push({ kind: 'text', text: `Original response${d.submittedAt ? ` (${schoolTime(d.submittedAt)})` : ''}: ${d.original ?? 'No response'}` })
      if (d.revised != null) b.push({ kind: 'text', text: `Revised response (${schoolTime(d.revisedAt)}): ${d.revised}` })
      b.push({ kind: 'text', text: `On-time deadline: ${schoolTime(d.deadline)} · Status: ${d.status} · Evaluation: ${d.points != null ? `${d.points}/${d.maxPoints}` : 'not yet approved'}`, size: 9, muted: true })
      if (d.comment) b.push({ kind: 'text', text: `Teacher comment: ${d.comment}`, size: 9 })
      b.push({ kind: 'rule' })
    }
  }
  if (type === 'quarter') {
    b.push({ kind: 'table', columns: [{ label: 'Week', width: 0.8 }, { label: 'World', width: 1.5 }, { label: 'Completion', width: 1.3 }, { label: 'Late', width: 0.7 }, { label: 'Missing', width: 0.8 }, { label: 'Approved grade', width: 1.4 }],
      rows: r.weeks.map(w => [String(w.week), w.world, `${w.summary} (${pct(w.completionPct)})`, String(w.late), String(w.missing), gradeText(w.grade)]) })
    b.push({ kind: 'heading', text: 'Quarter progress' })
    b.push({ kind: 'bar', label: `Completion ${r.totals.submitted}/${r.totals.required} (${pct(r.totals.completionPct)})`, fraction: r.totals.required ? r.totals.submitted / r.totals.required : 0 })
    for (const w of r.weeks) b.push({ kind: 'bar', label: `Week ${w.week}: ${w.summary}`, fraction: w.required ? w.submitted / w.required : 0 })
    b.push({ kind: 'text', text: `Approved Bell Work points this period: ${r.totals.points}/${r.totals.maxPoints || '-'} · Late submissions: ${r.totals.late} · Missing: ${r.totals.missing} · Excused: ${r.totals.excused}` })
  }
  return b
}

export function reportCsvRows(reports: StudentReport[]): Cell[][] {
  const rows: Cell[][] = [['student', 'week', 'world', 'date', 'lesson', 'question', 'original_response', 'original_submitted', 'revised_response', 'revised_at', 'on_time_deadline', 'status', 'approved_points', 'max_points', 'teacher_comment', 'week_completion', 'week_approved_grade']]
  for (const r of reports) for (const w of r.weeks) for (const d of w.days)
    rows.push([r.name, w.week, w.world, d.date, d.lesson, d.question, d.original ?? '', d.submittedAt ? schoolTime(d.submittedAt) : '', d.revised ?? '', d.revisedAt ? schoolTime(d.revisedAt) : '', schoolTime(d.deadline), d.status, d.points ?? '', d.maxPoints ?? '', d.comment, w.summary, gradeText(w.grade)])
  return rows
}

export const reportFileBase = (r: StudentReport, type: ReportType) => `Bell_Work_${type}_${r.name.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'student'}`
