/** Fictional local-only data for the Curriculum Pacing Calendar browser check: the calendar fixtures plus readable invented lesson names and
 *  three weeks of teaching. 6th grade is one lesson ahead, 7th is two behind, 8th is on pace after a closed day, and one 8th
 *  grade class missed one lesson. Same rules as seed-calendar-fixtures.ts; FAKE_NOW must be on Thursday, January 21, 2027. */
import { mock } from 'node:test'
import './seed-calendar-fixtures.ts'
import { openDb } from '../../src/lib/db.ts'
import type { SessionUser } from '../../src/lib/auth.ts'
import { planAcademicCalendar, type CalendarInput } from '../../src/lib/calendar/academic.ts'
import { pacingOp, type PacingOpInput } from '../../src/lib/curriculum/pacing.ts'
import { changePacing, pacingCalendar, type PacingChange } from '../../src/lib/curriculum/pacing-calendar.ts'

const NAMES: Record<string, string[]> = {
  '6th': ['Keyboard Quest', 'Files and Folders', 'Safe Passwords', 'Digital Footprints', 'Searching Smarter', 'Trustworthy Sources', 'Slides That Speak', 'Picture Credits', 'Spreadsheet Basics', 'Sorting Data', 'First Charts', 'Chart Stories', 'Block Coding', 'Sequences', 'Simple Loops', 'Game Sprites'],
  '7th': ['Sound Waves', 'Microphone Skills', 'Interview Questions', 'Script Writing', 'Editing Audio', 'Music Rights', 'Cover Art', 'Audience and Tone', 'Storyboards', 'Camera Angles', 'Lighting', 'Title Cards', 'Peer Feedback', 'Publishing', 'Captions', 'Ad Analysis'],
  '8th': ['Pixels and Color', 'Image Layers', 'Variables', 'User Input', 'If and Else', 'While Loops', 'For Loops', 'Lists', 'Functions', 'Parameters', 'Debugging', 'Test Cases', 'Encryption', 'Networks', 'How AI Learns', 'Bias in Data'],
}
const db = await openDb()
try {
  const [u] = await db.query("select id::text from app_users where username='demo.teacher'"), t = { id: u.id, role: 'teacher' } as SessionUser
  for (const g of Object.keys(NAMES)) for (const i of await db.query('select id, day_number as n, title from curriculum_items where grade=$1 and day_number is not null', [g]))
    if (/^Fixture/.test(i.title)) { const list = NAMES[g], n = Number(i.n) - 1, round = Math.floor(n / list.length); await db.query('update curriculum_items set title=$2 where id=$1', [i.id, list[n % list.length] + (round ? ` ${['', 'Workshop', 'Challenge'][round] ?? round}` : '')]) }
  const [q0] = await db.query("select id::text from curriculum_quarters where name='Fictional Winter Quarter'"), quarterId = q0.id
  const eight = await db.query<{ id: string }>("select id::text from classrooms where campaign_grade='8th' and teacher_id=$1 and active order by period", [t.id])
  const at = async <T>(day: string, work: () => Promise<T>) => { mock.timers.enable({ apis: ['Date'], now: Date.parse(day + 'T11:20:00Z') }); try { return await work() } finally { mock.timers.reset() } }
  const close = (day: string, scope: object) => at('2027-01-08', async () => { const input = { changes: [{ day, kind: 'non-instructional', ...scope }] } as CalendarInput, p = await db.tx(q => planAcademicCalendar(q, t, input)); await db.tx(q => planAcademicCalendar(q, t, input, true, p.token)) })
  await close('2027-01-13', { grade: '8th' }); await close('2027-01-14', { classroomId: eight[1].id })
  const taught = async (grade: string, n: number, skip?: string) => { for (let k = 0; k < n; k++) {
    const { board } = await pacingCalendar(db, t, { grade, quarterId }), row = board!.rows.filter(r => r.number != null)[k], on = row.date! > '2027-01-20' ? '2027-01-20' : row.date!
    const change = { op: 'complete', grade, quarterId, id: row.id, classes: board!.classes.filter(c => row.date !== skip || c.id !== eight[1].id).map(c => c.id), on } as PacingChange, today = '2027-01-20', p = await db.tx(q => changePacing(q, t, change, false, undefined, today))
    await db.tx(q => changePacing(q, t, change, true, p.token, today))
  } }
  await taught('6th', 13); await taught('7th', 9); await taught('8th', 10, '2027-01-14'); await db.query('delete from pacing_calendar_changes')
  // For makeup-browser.mjs: one 7th grade class with a plan of its own (a review day of its own, so another lesson today, and one lesson turned into a flex day).
  if (process.env.SEED_APART) {
    // The second 8th grade class needs fictional students too, so its own Bell Work can be seen (day-off-browser.mjs, device checklist).
    await db.query('update students set classroom_id=$2 where user_id in (select user_id from students where classroom_id=$1 order by crawler_name limit 3)', [eight[0].id, eight[1].id])
    const [c] = await db.query<{ id: string }>("select id::text from classrooms where campaign_grade='7th' and teacher_id=$1 and active order by period desc limit 1", [t.id]), entry = async (day: string) => (await db.query<{ id: string }>('select id::text from pacing_entries where classroom_id=$1 and planned_date=$2 order by position limit 1', [c.id, day]))[0].id
    const op = async (input: PacingOpInput) => { const [{ version }] = await db.query<{ version: number }>('select version from pacing_plans where classroom_id=$1', [c.id]); await db.tx(q => pacingOp(q, t, c.id, input, { apply: true, version: Number(version), today: '2027-01-21' })) }
    await op({ op: 'insert', afterId: await entry('2027-01-15'), kind: 'review', label: 'Fictional review day' }); await op({ op: 'to-flex', id: await entry('2027-01-26') })
  }
  console.log('Prepared three weeks of fictional teaching.')
} finally { await db.close() }
