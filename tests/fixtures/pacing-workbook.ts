// A SYNTHETIC pacing-guide workbook for tests. It mirrors only the structure described in the Sprint 18 brief
// (quarter dates, days off, day counts, makeup/flex/project days, LGI podcast days, Boss days). Every lesson
// title, question and objective is fictional placeholder text — it is not the teacher's curriculum.
import { writeXlsx, type Cell, type Sheet } from '../../src/lib/sheets/xlsx-write.ts'

export const QUARTER = { start: '2027-01-05', end: '2027-03-10', daysOff: ['2027-01-18', '2027-02-03', '2027-02-15'] }
const add = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
export function quarterDates() {
  const out: string[] = []
  for (let d = QUARTER.start; d <= QUARTER.end; d = add(d, 1)) {
    const w = new Date(d + 'T12:00:00Z').getUTCDay()
    if (w !== 0 && w !== 6 && !QUARTER.daysOff.includes(d)) out.push(d)
  }
  return out
}
const serial = (d: string) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000)
const slash = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`
const HEAD = ['Done', 'Date', 'Day #', 'World', 'Lesson / Activity', 'Opening Routine', 'Bell Work', 'Success Looks Like', 'Learning Objective', 'Main Lesson', 'Assessment / Assignment', 'Standards — What This Means for Me', 'Teacher Notes']
type Row = { date: string; day: number | null; title: string; opening?: string; bell?: string; world?: string; notes?: string; done?: boolean }
const worldFor = (i: number) => (i < 15 ? 'World 1 · Boot Sector' : i < 30 ? 'World 2 · Code Caverns' : 'World 3 · Nexus Heights')
function sheet(name: string, rows: Row[], dateStyle: 'serial' | 'slash' | 'iso', extra: Cell[][] = []): Sheet {
  let lastWorld = ''
  const body: Cell[][] = rows.map((r, i) => {
    const w = r.world ?? worldFor(i)
    const worldCell = w === lastWorld ? '' : w // blank like a merged cell
    lastWorld = w
    const date: Cell = dateStyle === 'serial' ? serial(r.date) : dateStyle === 'slash' ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(r.date + 'T12:00Z').getUTCDay()]} ${slash(r.date)}` : r.date
    const fx = r.day != null ? `Fixture objective ${name} ${r.day}` : ''
    return [r.done ? 'x' : '', date, r.day, worldCell, r.title, r.opening ?? '', r.bell ?? '', r.day != null ? `Fixture success ${r.day}` : '', fx, r.day != null ? `Fixture agenda ${r.day}` : 'Flexible catch-up time', '', r.day != null ? `Fixture standard statement ${r.day}` : '', r.notes ?? '']
  })
  return { name, header: false, rows: [[`${name} — FICTIONAL TEST FIXTURE`], [], HEAD, ...body, ...extra] }
}

export function sixthRows(): Row[] {
  const dates = quarterDates(), rows: Row[] = []
  const special: Record<number, string> = {
    13: 'Boss Battle 1', 18: 'Makeup Day (after WebDev L10)', 24: 'Boss Battle 2', 25: 'Makeup Day (after L14)', 32: 'Makeup Day (after L20)', 33: 'Makeup Day 2 (after L20)',
    34: 'Design Process L14', 35: 'Design Process L16', 36: 'Intro to App Lab Day 1', 37: 'Intro to App Lab Day 2', 38: 'App Planning',
    39: 'App Creation Day 1', 40: 'App Creation Day 2', 41: 'App Creation Day 3', 42: 'App Creation Day 4 (if needed)', 43: 'Boss Battle 3 + Quarter Wrap-Up',
  }
  let day = 1
  for (const d of dates) {
    if (d === '2027-03-09') { rows.push({ date: d, day: null, title: 'Flex Day', opening: 'Typing.com — 3 minutes' }); continue }
    rows.push({ date: d, day, title: special[day] ?? `Fixture 6th lesson ${day}`, opening: 'Typing.com — 3 minutes', done: day <= 2 })
    day++
  }
  return rows
}
export function seventhRows(): Row[] {
  const dates = quarterDates(), rows: Row[] = []
  const flexAt = new Set([29, 32, 35, 38, 41, 42]) // date indexes (all after the Feb 16 podcast day)
  const special: Record<number, Partial<Row>> = {
    1: { title: 'Orientation & Course Launch', opening: 'Orientation — no written Bell Work', bell: '' },
    13: { title: 'Boss Battle 1' }, 20: { title: 'Midterm Exam', opening: 'Midterm — no written Bell Work', bell: '' },
    26: { title: 'Podcast Project Day 1 — Listen and Plan' },
    27: { title: 'Podcast Project Day 2 — Record and Edit', notes: 'Location: LGI Room (reserved)' },
    28: { title: 'Podcast Project Day 3 — Finish and Submit (LGI Room)' },
    29: { title: 'Boss Battle 2' }, 38: { title: 'Final Exam + Boss Battle 3', opening: 'Final exam — no written Bell Work', bell: '' },
  }
  let day = 1
  for (const [i, d] of dates.entries()) {
    if (flexAt.has(i)) { rows.push({ date: d, day: null, title: 'Flex Day', opening: 'Bell Work', bell: '' }); continue }
    const s = special[day] ?? {}
    rows.push({ date: d, day, title: s.title ?? `Fixture 7th lesson ${day}`, opening: s.opening ?? 'Bell Work', bell: 'bell' in s ? s.bell : `Fixture question 7-${day}: describe one fictional idea.`, notes: s.notes })
    day++
  }
  rows.push({ date: '2027-03-10', day: null, title: 'Quarter Wrap-Up (optional)', opening: 'Optional reflection', bell: 'Optional: what fictional skill will you keep practicing?' })
  return rows
}
export function eighthRows(): Row[] {
  const dates = quarterDates(), rows: Row[] = []
  const flexAt = new Set([20, 31, 40, 42])
  const special: Record<number, string> = { 8: 'Boss Battle 1', 23: 'Boss Battle 2', 40: 'Boss Battle 3' }
  let day = 1
  for (const [i, d] of dates.entries()) {
    if (flexAt.has(i)) { rows.push({ date: d, day: null, title: 'Flex Day', bell: '' }); continue }
    rows.push({ date: d, day, title: special[day] ?? `Fixture 8th lesson ${day}`, opening: 'Bell Work', bell: `Fixture question 8-${day}: explain a fictional concept.` })
    day++
  }
  return rows
}

export function buildFixtureWorkbook(edit?: (s: { sixth: Row[]; seventh: Row[]; eighth: Row[] }) => void): Buffer {
  const s = { sixth: sixthRows(), seventh: seventhRows(), eighth: eighthRows() }
  edit?.(s)
  const quarter: Sheet = { name: 'Quarter Setup', header: false, rows: [
    ['Quarter Setup — FICTIONAL TEST FIXTURE'], ['Quarter Start', serial(QUARTER.start)], ['Quarter End', '3/10/2027'],
    ['Days Off'], ['MLK Day', '1/18/2027'], ['Professional Development', 'Feb 3'], ['Presidents Day', '2027-02-15'],
    ['Instructional Days', 44], ['Notes', 'Fictional fixture for automated tests'],
  ] }
  const standards: Sheet = { name: 'Standards Key', rows: [['Code', 'Standard', 'Student-facing'], ['FX.1', 'Fictional standard one', 'I can do fictional thing one.'], ['FX.2', 'Fictional standard two', 'I can do fictional thing two.']] }
  // A holiday row inside the 8th-grade sheet, as many pacing guides include.
  const eighth = sheet('8th Grade', s.eighth, 'iso')
  eighth.rows.splice(3 + s.eighth.findIndex(r => r.date > '2027-01-18'), 0, ['', '2027-01-18', '', '', 'No School — MLK Day'])
  return writeXlsx([quarter, sheet('6th Grade', s.sixth, 'serial'), sheet('7th Grade', s.seventh, 'slash'), eighth, standards], { title: 'Fictional pacing fixture' })
}
