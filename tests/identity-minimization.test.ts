// Migration 013 · student identity minimization (fictional data). New students are stored with a first name and
// last initial only: no school ID, surname, student e-mail or Canvas ID is accepted or persisted.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, uuid } from './helpers.ts'
import { bellWeek, openWindow, submit } from './helpers-bell.ts'
import { previewRoster, commitRoster, prepareRosterPins } from '../src/lib/intake/roster.ts'
import { identityMinimized, cleanFirstName, cleanLastInitial } from '../src/lib/identity.ts'
import { weeklyLedger } from '../src/lib/grading/ledger.ts'
import { schoolGeminiCsv, nameCollisions } from '../src/lib/grading/school-gemini-csv.ts'
import { canvasPreview } from '../src/lib/grading/canvas.ts'
import type { SessionUser } from '../src/lib/auth.ts'

type Db = Awaited<ReturnType<typeof freshDb>>
const file = (header: string, rows: string[]) => Buffer.from([header, ...rows].join('\n'))
const preview = (db: Db, u: SessionUser, b: Buffer) => db.tx(q => previewRoster(q, u, { fileName: 'roster.csv', bytes: b }))
const commit = async (db: Db, u: SessionUser, importId: string, decisions?: Record<string, 'skip' | 'create' | 'accept'>) => {
  const pins = await prepareRosterPins(db, u, { importId, decisions })   // P2-H: hashed before the transaction
  return db.tx(q => commitRoster(q, u, { importId, requestId: uuid(), decisions }, pins))
}

async function setup(db: Db) {
  const [t] = await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ('teacher','min-t-${Date.now() % 1e6}','T') returning id`)
  const period = String(40 + Math.floor(Math.random() * 50))
  const [c] = await db.query<{ id: string }>(`insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ('Min 7 P${period}','7th',$1,'7th',$2) returning id`, [period, t.id])
  return { teacher: { id: t.id, role: 'teacher', username: 't', displayName: 'T', isDemo: false } as SessionUser, cls: c.id, period }
}

test('identity helpers: first name capitalization, one-letter initial, no surnames', () => {
  assert.equal(cleanFirstName('maría-josé'), 'María-José'); assert.equal(cleanFirstName('DeShawn'), 'DeShawn'); assert.equal(cleanFirstName("o'neil"), "O'Neil")
  assert.equal(cleanLastInitial('r.'), 'R'); assert.equal(cleanLastInitial('Ñ'), 'Ñ')
  for (const bad of ['Ruiz', 'R1', '', '1']) assert.throws(() => cleanLastInitial(bad))
  for (const bad of ['ana@example.edu', 'Ana2', '']) assert.throws(() => cleanFirstName(bad))
})

test('minimized roster: prohibited columns refused before anything is stored', async () => {
  const db = await freshDb()
  try {
    assert.equal(await identityMinimized(db), true)
    const { teacher, period } = await setup(db)
    for (const header of ['student_id,first_name,last_initial,grade,period', 'first_name,last_name,last_initial,grade,period', 'first_name,last_initial,grade,period,school_email', 'first_name,last_initial,grade,period,canvas_user_id']) {
      await assert.rejects(preview(db, teacher, file(header, [`Ana,R,7,${period},x`])), /stores only first name and last initial/)
    }
    const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from roster_imports')
    assert.equal(n, 0)
    await assert.rejects(preview(db, teacher, file('student_id,first_name,last_name,grade,period', [`61001,Ana,Ruiz,7,${period}`])), /refused|stores only|Missing column/)
  } finally { await db.close() }
})

test('minimized roster: creates first name + initial only, matches only by internal ID, flags same names', async () => {
  const db = await freshDb()
  try {
    const { teacher, cls, period } = await setup(db)
    const H = 'first_name,last_initial,grade,period,dungeon_id'
    await assert.rejects(preview(db, teacher, file(H, [`Cy,Tran,7,${period},`])), /one letter only, not a last name/)
    const p1 = await preview(db, teacher, file(H, [`ana,r.,7,${period},`, `Ben,T,7,${period},`, `Cy,7,7,${period},`, `Ana,R,7,${period},`]))
    const rows = p1.plan.rows
    assert.equal(rows[0].status, 'ambiguous'); assert.equal(rows[3].status, 'ambiguous') // same name twice in the file
    assert.equal(rows[1].status, 'new'); assert.equal(rows[2].status, 'error'); assert.match(rows[2].message, /exactly one letter/) // "7" is not a letter
    const r1 = await commit(db, teacher, p1.importId, { '2': 'create' })
    assert.equal(r1.receipt.created, 2); assert.equal(r1.cards.length, 2) // line 2 (Ana, decided) and line 3 (Ben, new); line 5 skipped
    const [ana] = await db.query<any>('select s.*, (select count(*)::int from student_contacts c where c.student_id = s.user_id) as contacts from students s where s.user_id = $1', [r1.cards[0].studentId])
    assert.deepEqual([ana.first_name, ana.last_initial, ana.real_name, ana.contacts, ana.classroom_id], ['Ana', 'R', 'Ana R.', 0, cls])
    const [stored] = await db.query<{ rows: string }>('select rows::text from roster_imports where id = $1', [p1.importId])
    assert.doesNotMatch(stored.rows, /"(email|canvas_id|last_name|student_id)": "[^"]/)
    // A second "Ana R." without an internal ID is never matched by name.
    const p2 = await preview(db, teacher, file(H, [`Ana,R,7,${period},`, `Ana,R,7,${period},${ana.user_id}`, `Zed,Q,7,${period},${uuid()}`]))
    assert.equal(p2.plan.rows[0].status, 'ambiguous'); assert.match(p2.plan.rows[0].message, /never matched/)
    assert.equal(p2.plan.rows[1].status, 'unchanged'); assert.equal(p2.plan.rows[1].existingId, ana.user_id)
    assert.equal(p2.plan.rows[2].status, 'error'); assert.match(p2.plan.rows[2].message, /No student has this Dungeon 404 ID/)
    const r2 = await commit(db, teacher, p2.importId)
    assert.equal(r2.receipt.created, 0); assert.equal(r2.receipt.unchanged, 1)
  } finally { await db.close() }
})

test('minimized: legacy server-side Canvas export is disabled (Canvas IDs are not stored)', async () => {
  const w = await bellWeek()
  try {
    await assert.rejects(w.db.tx(q => canvasPreview(q, w.teacher, { csv: 'Student,ID\n', assignment: 'x', seasonId: w.season, week: w.week })), /Canvas mapping \(local only\)/)
  } finally { await w.db.close() }
})

test('Gemini CSV from the real ledger: structured names, 8th grade, collisions detected', async () => {
  const w = await bellWeek()
  try {
    const [a, b] = w.students
    await w.db.query("update students set first_name = 'Kai', last_initial = 'L', real_name = 'Kai L.' where user_id = $1", [a])
    await w.db.query("update app_users set is_demo = false where id = $1", [a])
    await openWindow(w.db, w.sessions[0])
    await submit(w.db, w.sessions[0], a, 'Line one,\n"line two" ✓')
    await submit(w.db, w.sessions[0], b, 'Demo answer')
    const weeks = await weeklyLedger(w.db, w.teacher, { seasonId: w.season, week: w.week, grade: '8th' })
    const kai = weeks.find(x => x.studentId === a)!
    assert.deepEqual([kai.firstName, kai.lastInitial, kai.isDemo], ['Kai', 'L', false])
    const csv = schoolGeminiCsv(weeks)
    assert.match(csv, /^Date,Timestamp,First_Name,Last_Initial,Grade,Period,Status,Prompt,Response\r\n/)
    assert.match(csv, /,Kai,L,8,1,On Time,"[^"]*","Line one,\n""line two"" ✓"\r\n/)
    assert.equal(csv.trim().split('\r\n').length, 3)
    await w.db.query("update students set first_name = 'Kai', last_initial = 'L', real_name = 'Kai L.' where user_id = $1", [b])
    await w.db.query("update app_users set is_demo = false where id = $1", [b])
    const again = await weeklyLedger(w.db, w.teacher, { seasonId: w.season, week: w.week, grade: '8th' })
    assert.deepEqual(nameCollisions(again), [{ firstName: 'kai', lastInitial: 'L', grade: '8', period: '1' }])
  } finally { await w.db.close() }
})
