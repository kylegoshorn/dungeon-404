// School Gemini flat export: Date,Timestamp,First_Name,Last_Initial,Grade,Period,Status,Prompt,Response.
// Pure formatting; no network, database or external AI access. Seventh and eighth grade written Bell Work
// only: sixth grade uses Typing.com and is graded outside Dungeon 404, so its rows are never exported.
import type { StudentWeek } from './ledger.ts'
import { exportName } from '../identity.ts'
import { decidingRevision } from '../bell-work/punctuality.ts'

export { demoNameParts } from '../identity.ts'
export const SCHOOL_GEMINI_HEADER = 'Date,Timestamp,First_Name,Last_Initial,Grade,Period,Status,Prompt,Response'
/** Grades graded through Dungeon 404's written Bell Work workflow. */
export const WRITTEN_BELL_WORK_GRADES = ['7th', '8th'] as const

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Indiana/Indianapolis', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})
export function schoolTimestamp(value: string) {
  const d = new Date(value)
  if (!Number.isFinite(d.getTime())) throw new Error('Invalid submission timestamp')
  const parts = Object.fromEntries(clock.formatToParts(d).map(p => [p.type, p.value]))
  return parts.year + '-' + parts.month + '-' + parts.day + ' ' + parts.hour + ':' + parts.minute + ':' + parts.second
}

type ExportWeek = Pick<StudentWeek, 'studentId' | 'name' | 'grade' | 'period'> & {
  firstName?: string | null; lastInitial?: string | null; isDemo?: boolean
  days: (Pick<StudentWeek['days'][number], 'date' | 'question' | 'status' | 'responseId' | 'response' | 'revision' | 'submittedAt' | 'revisedAt' | 'revisions'>
    & { deadline?: string })[]
}
type Candidate = { key: string; time: number; values: string[] }
const SUBMITTED = ['on time', 'late', 'makeup submitted']

/**
 * On Time / Late for the exported day. A make-up is judged against the make-up deadline the teacher
 * set (stored on each revision), not the original class deadline: a make-up turned in by its own deadline is
 * On Time. Ordinary submissions keep the punctuality of the FIRST submission; a revision never changes it.
 */
export function timingStatus(status: string, submittedAt: string, deadline: string | null | undefined): 'On Time' | 'Late' {
  if (status === 'on time') return 'On Time'
  if (status === 'late') return 'Late'
  if (status === 'makeup submitted') {
    if (!deadline || !Number.isFinite(Date.parse(deadline))) throw new Error('A make-up submission has no deadline; review it before exporting')
    return Date.parse(submittedAt) <= Date.parse(deadline) ? 'On Time' : 'Late'
  }
  throw new Error('Invalid latest submission status')
}

function quote(value: string) {
  // RFC 4180 quoting. Quoting is NOT spreadsheet formula neutralization: raw text is intentionally
  // unchanged because this file is for the approved Gemini upload, not for opening in a spreadsheet.
  return '"' + value.replace(/"/g, '""') + '"'
}

export function schoolGeminiCsv(weeks: ExportWeek[]) {
  const chosen = new Map<string, Candidate>()
  for (const g of weeks) {
    const grade = /^(6|7|8)(?:th)?$/.exec(g.grade)?.[1]
    if (grade === '6') continue // Typing.com: not part of Dungeon 404's written Bell Work grading
    if (!grade || !/^\d+$/.test(g.period) || !Number.isSafeInteger(Number(g.period))) {
      throw new Error('Grade or period requires review; periods must be configured as whole numbers for this CSV')
    }
    for (const d of g.days) {
      if (!SUBMITTED.includes(d.status) || !d.responseId || d.response === null) continue
      const latest = d.revisions.find(v => v.revision === d.revision)
      if (d.revision > 1 && !latest) throw new Error('Latest revision is missing; review the submission before exporting')
      const response = latest ? latest.response : d.response
      const latestAt = latest?.submitted_at ?? (d.revision > 1 ? d.revisedAt : d.submittedAt)
      // Response = the latest answer (what gets graded). Status and Timestamp = the submission that decided
      // punctuality, so the two columns always agree. The weekly workbook carries both timestamps.
      const first = decidingRevision(d.status, d.revisions)
      const timestamp = first?.submitted_at ?? d.submittedAt
      if (!timestamp || !latestAt) throw new Error('Invalid latest submission status')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('Invalid instructional date')
      const status = timingStatus(d.status, timestamp, first?.deadline ?? d.deadline)
      const { firstName, lastInitial } = exportName({ firstName: g.firstName, lastInitial: g.lastInitial, realName: g.name, isDemo: g.isDemo ?? false })
      const key = g.studentId + '|' + d.date
      const values = [d.date, schoolTimestamp(timestamp), firstName, lastInitial, grade,
        String(Number(g.period)), status, d.question, response]
      const candidate = { key, time: Date.parse(latestAt), values }
      const previous = chosen.get(key)
      if (previous?.time === candidate.time && JSON.stringify(previous.values) !== JSON.stringify(values)) {
        throw new Error('Multiple conflicting submissions at the same time; teacher review required')
      }
      if (!previous || candidate.time > previous.time) chosen.set(key, candidate)
    }
  }
  const rows = [...chosen.values()].sort((a, b) => a.values[0].localeCompare(b.values[0]) ||
    Number(a.values[5]) - Number(b.values[5]) || a.time - b.time || a.values[2].localeCompare(b.values[2]) || a.key.localeCompare(b.key))
  return SCHOOL_GEMINI_HEADER + '\r\n' + rows.map(({ values }) =>
    values.map((value, i) => i === 7 || i === 8 ? quote(value) : /[",\r\n]/.test(value) ? quote(value) : value).join(',')
  ).join('\r\n') + (rows.length ? '\r\n' : '')
}

/**
 * Exact-collision check for one export: two different internal students with the same first name, last
 * initial, grade and period are indistinguishable in the nine-column CSV. The teacher must grade them
 * manually or with the pseudonymous workbook; the export refuses rather than merging them.
 */
export function nameCollisions(weeks: ExportWeek[]) {
  const seen = new Map<string, Set<string>>()
  for (const g of weeks) {
    const grade = /^(6|7|8)/.exec(g.grade)?.[1]
    if (!grade || grade === '6' || !g.days.some(d => SUBMITTED.includes(d.status))) continue
    let n: { firstName: string; lastInitial: string }
    try { n = exportName({ firstName: g.firstName, lastInitial: g.lastInitial, realName: g.name, isDemo: g.isDemo ?? false }) } catch { continue }
    const k = `${n.firstName.toLocaleLowerCase()}|${n.lastInitial}|${grade}|${Number(g.period)}`
    seen.set(k, (seen.get(k) ?? new Set()).add(g.studentId))
  }
  return [...seen.entries()].filter(([, ids]) => ids.size > 1).map(([k]) => {
    const [first, initial, grade, period] = k.split('|')
    return { firstName: first, lastInitial: initial, grade, period }
  })
}
