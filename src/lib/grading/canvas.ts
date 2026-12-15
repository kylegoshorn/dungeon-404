// Canvas gradebook export: start from the teacher's own Canvas gradebook CSV, write approved weekly Bell Work grades
// into ONE chosen assignment column, keep every other row, column and grade exactly as it was.
// Students are matched by Canvas user ID (student_contacts.canvas_user_id) and, as a cross-check, SIS User ID
// (students.student_code). Never by name. Unmatched, ambiguous and out-of-scope rows are left unchanged.
import { identityMinimized } from '../identity.ts'
import { createHash } from 'node:crypto'
import type { Queryable } from '../db.ts'
import type { SessionUser } from '../auth.ts'
import { staffClassrooms } from '../access.ts'
import { weeklyLedger } from './ledger.ts'
import { audit, GameError } from '../game/engine.ts'
import { csvRows } from '../intake/roster.ts'

const MAX_BYTES = 2_000_000, MAX_ROWS = 2000
const ASSIGNMENT = /\((\d{1,20})\)\s*$/

export type CanvasRowStatus = 'update' | 'unchanged' | 'no approved grade' | 'unmatched' | 'ambiguous' | 'outside your classes' | 'points mismatch' | 'excused' | 'needs re-approval' | 'not a student row'
export type CanvasPreviewRow = { line: number; canvasId: string; sis: string; section: string; status: CanvasRowStatus; current: string; next: string; note: string }

export function parseCanvas(text: string) {
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new GameError('The Canvas CSV is larger than 2 MB')
  const rows = csvRows(text.replace(/^﻿/, ''), MAX_ROWS)
  if (rows.length < 2) throw new GameError('The Canvas CSV has no student rows')
  const header = rows[0]
  const idx = (name: string) => header.findIndex(h => h.trim().toLowerCase() === name)
  const col = { student: idx('student'), id: idx('id'), sis: idx('sis user id'), login: idx('sis login id'), section: idx('section') }
  if (col.student < 0 || col.id < 0) throw new GameError('This does not look like a Canvas gradebook export: the "Student" and "ID" columns are required')
  const assignments = header.map((h, i) => ({ header: h, index: i, id: ASSIGNMENT.exec(h)?.[1] ?? null })).filter(a => a.id && ![col.student, col.id, col.sis, col.login, col.section].includes(a.index))
  return { rows, header, col, assignments }
}

/** Neutralize only formula-like prefixes; keep negative numbers and ordinary text byte-for-byte. */
function cell(v: string) {
  const s = /^[=+@\t\r]/.test(v) || /^-[^\d.]/.test(v) ? `'${v}` : v
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const fmt = (n: number) => String(Math.round(n * 100) / 100)

export async function canvasPreview(q: Queryable, user: SessionUser, input: { csv: string; assignment: string; seasonId: string; week: number; excusedAsEX?: boolean }) {
  if (!['teacher', 'admin'].includes(user.role)) throw new GameError('Staff authorization required', 403)
  // Minimized identity (migration 013): Canvas IDs are not stored, so the gradebook is matched locally in the
  // teacher's browser instead (Weekly Grading Center ▸ Canvas mapping). The gradebook never reaches the server.
  if (await identityMinimized(q)) throw new GameError('Use Canvas mapping (local only) in the Weekly Grading Center: Canvas IDs are no longer stored in Dungeon 404.', 409)
  const week = Number(input.week)
  if (!Number.isInteger(week) || week < 1 || week > 9) throw new GameError('Choose an instructional week 1–9')
  const { rows, header, col, assignments } = parseCanvas(String(input.csv ?? ''))
  const target = assignments.find(a => a.header === input.assignment)
  if (!target) throw new GameError('Choose an assignment column from this gradebook (its header ends with the Canvas assignment ID in parentheses)')

  const pointsRow = rows.findIndex((r, i) => i > 0 && (r[col.student] ?? '').trim().toLowerCase() === 'points possible')
  const possible = pointsRow > 0 ? Number((rows[pointsRow][target.index] ?? '').trim()) : NaN

  const mine = new Set((await staffClassrooms(q, user)).map(c => c.id as string))
  const ids = await q.query<{ user_id: string; classroom_id: string; student_code: string | null; canvas_user_id: string | null }>(
    `select s.user_id, s.classroom_id, s.student_code, c.canvas_user_id from students s left join student_contacts c on c.student_id = s.user_id`)
  const byCanvas = new Map<string, string[]>(), bySis = new Map<string, string[]>(), classOf = new Map<string, string>()
  for (const s of ids) {
    classOf.set(s.user_id, s.classroom_id)
    if (s.canvas_user_id) byCanvas.set(s.canvas_user_id, [...(byCanvas.get(s.canvas_user_id) ?? []), s.user_id])
    if (s.student_code) bySis.set(s.student_code.trim().toLowerCase(), [...(bySis.get(s.student_code.trim().toLowerCase()) ?? []), s.user_id])
  }
  // Approved weekly grades in the teacher's classrooms (a student who moved mid-quarter may have one per class).
  const grades = await q.query<{ student_id: string; classroom_id: string; points: string; max_points: string; completion: string }>(
    `select student_id, classroom_id, points, max_points, completion from bell_week_grades where season_id = $1 and week = $2 and classroom_id = any($3::uuid[])`,
    [input.seasonId, week, [...mine]])
  // A grade approved before later changes (revision, makeup, attendance, re-evaluation) is never exported silently.
  const stale = new Map((await weeklyLedger(q, user, { classroomIds: [...mine], seasonId: input.seasonId, week }))
    .filter(g => g.weekGrade?.stale).map(g => [`${g.studentId}|${g.classroomId}`, g.weekGrade!.staleReason]))
  const gradeOf = new Map<string, typeof grades>()
  for (const g of grades) gradeOf.set(g.student_id, [...(gradeOf.get(g.student_id) ?? []), g])
  const fullyExcused = input.excusedAsEX ? new Set((await q.query<{ student_id: string }>(
    `select r.student_id from bell_roster r join bell_sessions s on s.id = r.session_id
      where s.season_id = $1 and (s.snapshot->>'week')::int = $2 and r.classroom_id = any($3::uuid[])
      group by r.student_id having bool_and(r.disposition <> 'required')`, [input.seasonId, week, [...mine]])).map(r => r.student_id)) : new Set<string>()

  const seenStudent = new Map<string, number>(), sidAt = new Map<number, string>()
  const out: CanvasPreviewRow[] = []
  const decided: (string | null)[] = rows.map(() => null)
  rows.forEach((r, i) => {
    if (i === 0) return
    const canvasId = (r[col.id] ?? '').trim(), sis = col.sis >= 0 ? (r[col.sis] ?? '').trim() : '', current = r[target.index] ?? ''
    const base = { line: i + 1, canvasId, sis, section: col.section >= 0 ? r[col.section] ?? '' : '', current }
    if (i === pointsRow || !/^\d{1,20}$/.test(canvasId)) { out.push({ ...base, status: 'not a student row', next: current, note: '' }); return }
    const a = byCanvas.get(canvasId) ?? [], b = sis ? bySis.get(sis.toLowerCase()) ?? [] : []
    const candidates = [...new Set([...a, ...b])]
    if (!candidates.length) { out.push({ ...base, status: 'unmatched', next: current, note: 'No student with this Canvas ID or SIS ID. Add the Canvas user ID in Student Management.' }); return }
    if (candidates.length > 1 || (a.length && b.length && a[0] !== b[0])) { out.push({ ...base, status: 'ambiguous', next: current, note: 'Canvas ID and SIS ID point to different students, or an ID is shared. Fix the records; nothing was guessed.' }); return }
    const sid = candidates[0]
    seenStudent.set(sid, (seenStudent.get(sid) ?? 0) + 1); sidAt.set(i + 1, sid)
    const gs = gradeOf.get(sid) ?? []
    if (!gs.length && !mine.has(classOf.get(sid) ?? '')) { out.push({ ...base, status: 'outside your classes', next: current, note: '' }); return }
    if (!gs.length) {
      if (fullyExcused.has(sid)) { out.push({ ...base, status: 'excused', next: 'EX', note: 'Every activity this week was excused; exporting EX as you chose.' }); decided[i] = 'EX'; return }
      out.push({ ...base, status: 'no approved grade', next: current, note: 'Approve the weekly grade in the Grading Center first.' }); return
    }
    if (gs.length > 1) { out.push({ ...base, status: 'ambiguous', next: current, note: 'Approved grades exist in more than one class this week. Combine them by hand.' }); return }
    const g = gs[0], max = Number(g.max_points), pts = Number(g.points)
    const why = stale.get(`${sid}|${g.classroom_id}`)
    if (why) { out.push({ ...base, status: 'needs re-approval', next: current, note: `The approved grade is out of date: ${why}. Re-approve it in the Grading Center; this row is left unchanged.` }); return }
    if (!Number.isFinite(possible)) { out.push({ ...base, status: 'points mismatch', next: current, note: 'The gradebook has no Points Possible for this assignment.' }); return }
    if (Math.abs(possible - max) > 0.001) { out.push({ ...base, status: 'points mismatch', next: current, note: `Approved out of ${fmt(max)}, but the Canvas assignment is worth ${fmt(possible)}. Set a weekly maximum in the policy or adjust Canvas; nothing is rescaled.` }); return }
    const next = fmt(pts)
    decided[i] = next
    out.push({ ...base, status: current.trim() === next ? 'unchanged' : 'update', next, note: `Completion ${g.completion}` })
  })
  // The same student twice in the gradebook is ambiguous: leave both rows unchanged.
  out.forEach((o, k) => {
    const sid = sidAt.get(o.line)
    if (sid && (seenStudent.get(sid) ?? 0) > 1 && ['update', 'unchanged', 'excused'].includes(o.status)) {
      out[k] = { ...o, status: 'ambiguous', next: o.current, note: 'This student appears more than once in the gradebook.' }
      decided[o.line - 1] = null
    }
  })
  const hash = createHash('sha256').update(JSON.stringify([input.assignment, input.seasonId, week, Boolean(input.excusedAsEX), String(input.csv).length, out.map(o => [o.line, o.status, o.next])])).digest('hex')
  const counts = out.reduce((m, o) => ({ ...m, [o.status]: (m[o.status] ?? 0) + 1 }), {} as Record<string, number>)
  return { assignment: target.header, pointsPossible: Number.isFinite(possible) ? possible : null, rows: out, counts, hash, decided, header }
}

/** Build the Canvas CSV after a matching preview. Only the chosen column changes, only for matched rows. */
export async function canvasExport(q: Queryable, user: SessionUser, input: Parameters<typeof canvasPreview>[2] & { hash: string }) {
  const p = await canvasPreview(q, user, input)
  if (p.hash !== input.hash) throw new GameError('Grades or the gradebook changed since preview. Preview again.')
  const { rows, assignments } = parseCanvas(input.csv)
  const target = assignments.find(a => a.header === input.assignment)!
  const lines = rows.map((r, i) => r.map((v, c) => cell(c === target.index && p.decided[i] != null ? p.decided[i]! : v)).join(','))
  const counts = p.counts
  await q.query(`insert into canvas_exports(created_by, assignment_header, season_id, week, matched, unmatched, ambiguous) values ($1,$2,$3,$4,$5,$6,$7)`,
    [user.id, target.header.slice(0, 300), input.seasonId, Number(input.week), (counts.update ?? 0) + (counts.unchanged ?? 0) + (counts.excused ?? 0), counts.unmatched ?? 0, counts.ambiguous ?? 0])
  await audit(q, user.id, 'grading.canvas-export', 'canvas-assignment', target.id ?? '', { week: Number(input.week), counts })
  return { csv: lines.join('\r\n') + '\r\n', fileName: `Canvas_Bell_Work_Week_${Number(input.week)}.csv`, counts }
}
