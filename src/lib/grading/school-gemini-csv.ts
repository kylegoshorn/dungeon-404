// School Gemini flat export. Pure formatting; no network, database or external AI access.
import type { StudentWeek } from './ledger.ts'

export const SCHOOL_GEMINI_HEADER = 'Date,Timestamp,First_Name,Last_Initial,Grade,Period,Status,Prompt,Response'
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

// Temporary adapter for the existing FICTIONAL roster only. Replace with explicit structured
// first_name / last_initial columns after the approved minimization migration. Never guess compound
// first names for production and never return a full legacy name.
export function demoNameParts(name: string) {
  const parts = name.trim().split(/\s+/u)
  const first = parts[0] ?? ''
  const initial = [...(parts.at(-1) ?? '')][0]?.toUpperCase() ?? ''
  if (parts.length < 2 || !/^[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*$/u.test(first) || !/^\p{Lu}$/u.test(initial)) {
    throw new Error('A fictional roster name needs teacher review')
  }
  return { firstName: first[0].toUpperCase() + first.slice(1), lastInitial: initial }
}

type ExportWeek = Pick<StudentWeek, 'studentId' | 'name' | 'grade' | 'period'> & {
  days: Pick<StudentWeek['days'][number], 'date' | 'question' | 'status' | 'responseId' | 'response' | 'revision' | 'submittedAt' | 'revisedAt' | 'revisions'>[]
}
type Candidate = { key: string; time: number; values: string[] }
function quote(value: string) {
  // RFC-style CSV quoting. Quoting is NOT spreadsheet formula neutralization. Raw text is
  // intentionally unchanged; this file is for the approved Gemini upload, not a spreadsheet.
  return '"' + value.replace(/"/g, '""') + '"'
}
export function schoolGeminiCsv(weeks: ExportWeek[]) {
  const chosen = new Map<string, Candidate>()
  for (const g of weeks) {
    for (const d of g.days) {
      if (!['on time', 'late', 'makeup submitted'].includes(d.status) || !d.responseId || d.response === null) continue
      const latest = d.revisions.find(v => v.revision === d.revision)
      if (d.revision > 1 && !latest) throw new Error('Latest revision is missing; review the submission before exporting')
      const response = latest ? latest.response : d.response
      const timestamp = latest?.submitted_at ?? (d.revision > 1 ? d.revisedAt : d.submittedAt)
      const timing = latest?.status ?? d.status
      if (!timestamp || !['on time', 'late', 'makeup submitted'].includes(timing)) throw new Error('Invalid latest submission status')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('Invalid instructional date')
      const grade = /^(6|7|8)(?:th)?$/.exec(g.grade)?.[1]
      if (!grade || !/^\d+$/.test(g.period) || !Number.isSafeInteger(Number(g.period))) {
        throw new Error('Grade or period requires review; periods must be configured as integers for this CSV')
      }
      const { firstName, lastInitial } = demoNameParts(g.name)
      const key = g.studentId + '|' + d.date
      const values = [d.date, schoolTimestamp(timestamp), firstName, lastInitial, grade,
        String(Number(g.period)), timing === 'on time' ? 'On Time' : 'Late', d.question, response]
      const candidate = { key, time: Date.parse(timestamp), values }
      const previous = chosen.get(key)
      if (previous?.time === candidate.time && JSON.stringify(previous.values) !== JSON.stringify(values)) {
        throw new Error('Multiple conflicting submissions at the same time; teacher review required')
      }
      if (!previous || candidate.time > previous.time) chosen.set(key, candidate)
    }
  }
  const rows = [...chosen.values()].sort((a, b) => a.values[0].localeCompare(b.values[0]) ||
    a.time - b.time || a.values[2].localeCompare(b.values[2]) || a.key.localeCompare(b.key))
  return SCHOOL_GEMINI_HEADER + '\r\n' + rows.map(({ values }) =>
    values.map((value, i) => i === 7 || i === 8 ? quote(value) : /[",\r\n]/.test(value) ? quote(value) : value).join(',')
  ).join('\r\n') + (rows.length ? '\r\n' : '')
}
