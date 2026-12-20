// Sprint 13 · bulk roster import: stable IDs, idempotency, transfers, returning students, ambiguous matches,
// authorization and history preservation. Fictional students only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { freshDb, uuid, legacyIdentity } from './helpers.ts'
import { parseRoster, previewRoster, commitRoster, prepareRosterPins, normalizeId, normalizeGrade, normalizePeriod, TEMPLATE_CSV } from '../src/lib/intake/roster.ts'
import { readXlsx } from '../src/lib/intake/xlsx.ts'
import { enrollmentHistory, transferStudent, setStudentActive } from '../src/lib/intake/enrollment.ts'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import type { SessionUser } from '../src/lib/auth.ts'
import type { Db } from '../src/lib/db.ts'

const verifySecret = (stored: string, given: string) => {
  const [, n, salt, hash] = stored.split('$')
  return timingSafeEqual(scryptSync(given, Buffer.from(salt, 'base64'), 32, { N: Number(n), r: 8, p: 1 }), Buffer.from(hash, 'base64'))
}

let k = 0
async function setup(db: Db) {
  const tag = `${Date.now() % 100000}${++k}`
  const mk = async (role: string, name: string) => (await db.query<{ id: string }>(`insert into app_users(role,username,display_name) values ($1,$2,$2) returning id`, [role, name]))[0].id
  const tId = await mk('teacher', `intake-t-${tag}`), oId = await mk('teacher', `intake-o-${tag}`)
  const cls = async (teacher: string, grade: string, period: string) => (await db.query<{ id: string }>(
    `insert into classrooms(name,grade,period,campaign_grade,teacher_id) values ($1,$2,$3,$2,$4) returning id`, [`Intake ${grade} P${period}`, grade, period, teacher]))[0].id
  const p1 = `Q${k}A`.slice(0, 4), p2 = `Q${k}B`.slice(0, 4), p3 = `Q${k}C`.slice(0, 4)
  return {
    teacher: { id: tId, role: 'teacher', username: 't', displayName: 'T', isDemo: false } as SessionUser,
    other: { id: oId, role: 'teacher', username: 'o', displayName: 'O', isDemo: false } as SessionUser,
    c1: await cls(tId, '6th', p1), c2: await cls(tId, '6th', p2), c3: await cls(oId, '6th', p3), p1, p2, p3,
  }
}
const csv = (rows: string[]) => Buffer.from(['student_id,first_name,last_name,grade,period,school_email,canvas_user_id', ...rows].join('\n'))
const preview = (db: Db, u: SessionUser, b: Buffer) => db.tx(q => previewRoster(q, u, { fileName: 'roster.csv', bytes: b }))
// P2-H: PINs are prepared (hashed) before the commit transaction, exactly as commitRosterAction does.
const commit = async (db: Db, u: SessionUser, importId: string, extra: Record<string, unknown> = {}) => {
  const pins = await prepareRosterPins(db, u, { importId, decisions: extra.decisions as never })
  return db.tx(q => commitRoster(q, u, { importId, requestId: uuid(), ...extra }, pins))
}
const byLine = (plan: { rows: { line: number }[] }, line: number) => plan.rows.find(r => r.line === line) as any

test('roster: parsing, normalization, template and header aliases', () => {
  assert.equal(normalizeId('12345'), 'NEMS-12345'); assert.equal(normalizeId('nems-0042'), 'NEMS-0042'); assert.equal(normalizeId('ABC'), null)
  assert.equal(normalizeGrade('Grade 7'), '7th'); assert.equal(normalizeGrade('8th'), '8th'); assert.equal(normalizeGrade('9'), null)
  assert.equal(normalizePeriod('P3'), '3'); assert.equal(normalizePeriod('Period 2'), '2'); assert.equal(normalizePeriod('3a'), '3A')
  const rows = parseRoster(Buffer.from(TEMPLATE_CSV))
  assert.equal(rows.length, 3); assert.equal(rows[0].first_name, 'Avery')
  const aliased = parseRoster(Buffer.from('﻿School ID,First Name,Last Name,Grade Level,Class Period\n50001,"Ada, Jr.",Example,6,1\n'))
  assert.equal(aliased[0].first_name, 'Ada, Jr.'); assert.equal(aliased[0].student_id, '50001')
  assert.throws(() => parseRoster(Buffer.from('student_id,first_name\n1,a\n')), /Missing columns/)
  assert.throws(() => parseRoster(Buffer.from('student_id,student_code,first_name,last_name,grade,period\n1,2,a,b,6,1\n')), /appears twice/)
  assert.throws(() => parseRoster(Buffer.from('student_id,first_name,last_name,grade,period\n' + 'x,a,b,6,1\n'.repeat(501))), /at most 500/)
})

test('roster: minimal XLSX reader handles shared and inline strings', () => {
  const files: Record<string, string> = {
    'xl/workbook.xml': '<workbook><sheets><sheet name="Roster" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="ws" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': '<sst><si><t>student_id</t></si><si><t>first_name</t></si><si><t>Ren &amp; Co</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>last_name</t></is></c><c r="D1" t="str"><v>grade</v></c><c r="E1" t="str"><v>period</v></c></row>'
      + '<row r="2"><c r="A2"><v>50077</v></c><c r="B2" t="s"><v>2</v></c><c r="C2" t="inlineStr"><is><t>Sample</t></is></c><c r="D2"><v>6</v></c><c r="E2"><v>1</v></c></row></sheetData></worksheet>',
  }
  // Build a tiny deflated zip.
  const locals: Buffer[] = [], central: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text)), n = Buffer.from(name)
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(text.length, 22); lh.writeUInt16LE(n.length, 26)
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(text.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42)
    locals.push(lh, n, data); central.push(ch, n); offset += 30 + n.length + data.length
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  const zip = Buffer.concat([...locals, cd, end])
  assert.deepEqual(readXlsx(zip)[1], ['50077', 'Ren & Co', 'Sample', '6', '1'])
  const rows = parseRoster(zip)
  assert.equal(rows[0].student_id, '50077'); assert.equal(rows[0].first_name, 'Ren & Co')
  assert.throws(() => parseRoster(Buffer.from('PK\u0003\u0004 not a zip')), /not a valid/)
})

test('roster: preview classifies new / errors / duplicates, commit creates once, re-import is a no-op', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, c1, p1 } = await setup(db)
    const file = csv([
      `61001,Avery,Fable,6,${p1},avery@example.edu,7001`,
      `NEMS-61002,Blake,Tumble,6th,P${p1},,`,
      `61003,,Nameless,6,${p1},,`,          // missing first name
      `61004,Casey,Grade,9,${p1},,`,         // invalid grade
      `61005,Dana,Nowhere,6,ZZ9,,`,          // no such class
      `61006,Eli,Twin,6,${p1},,`, `61006,Eli,Twin,6,${p1},,`, // duplicate ID in file
      `61007,Fin,Mail,6,${p1},dup@example.edu,`, `61008,Gus,Mail,6,${p1},DUP@example.edu,`, // duplicate e-mail in file
    ])
    const first = await preview(db, teacher, file)
    assert.equal(first.plan.counts.new, 2)
    assert.equal(first.plan.counts.error, 7)
    assert.match(byLine(first.plan, 4).message, /Missing first name/)
    assert.match(byLine(first.plan, 5).message, /Invalid grade/)
    assert.match(byLine(first.plan, 6).message, /No class/)
    assert.match(byLine(first.plan, 7).message, /Duplicate student ID/)
    assert.match(byLine(first.plan, 9).message, /Duplicate e-mail/)
    assert.equal(byLine(first.plan, 2).classroomId, c1)
    // Preview changes nothing.
    assert.equal((await db.query(`select 1 from students where student_code in ('NEMS-61001','NEMS-61002')`)).length, 0)

    const done = await commit(db, teacher, first.importId)
    assert.equal(done.receipt.created, 2); assert.equal(done.cards.length, 2)
    const card = done.cards.find(c => c.studentId === 'NEMS-61001')!
    assert.match(card.code, /^\d{6}$/); assert.match(card.crawlerName, /^Crawler\d{5}$/)
    const [acct] = await db.query<{ password_hash: string; prefs: any; classroom_id: string }>(`select u.password_hash, s.prefs, s.classroom_id from students s join app_users u on u.id=s.user_id where s.student_code='NEMS-61001'`)
    assert.equal(verifySecret(acct.password_hash, card.code), true)
    assert.equal(acct.prefs.onboarding, 'pending'); assert.equal(acct.classroom_id, c1)
    // Codes are never stored in the receipt.
    const [stored] = await db.query<{ receipt: unknown }>('select receipt from roster_imports where id=$1', [first.importId])
    assert.equal(JSON.stringify(stored.receipt).includes(card.code), false)
    const [contact] = await db.query<{ school_email: string; canvas_user_id: string }>(`select school_email, canvas_user_id from student_contacts sc join students s on s.user_id=sc.student_id where s.student_code='NEMS-61001'`)
    assert.deepEqual([contact.school_email, contact.canvas_user_id], ['avery@example.edu', '7001'])
    const [hist] = await db.query<{ reason: string; import_id: string }>(`select reason, import_id from enrollment_history e join students s on s.user_id=e.student_id where s.student_code='NEMS-61001'`)
    assert.deepEqual([hist.reason, hist.import_id], ['import', first.importId])

    // Same preview cannot be committed twice; same file again → everything "unchanged", nothing new.
    await assert.rejects(() => commit(db, teacher, first.importId), /already committed/)
    const again = await preview(db, teacher, file)
    assert.equal(again.plan.counts.new, 0); assert.equal(again.plan.counts.unchanged, 2)
    const before = (await db.query('select count(*)::int as n from students'))[0].n
    const r2 = await commit(db, teacher, again.importId)
    assert.equal(r2.receipt.created, 0); assert.equal(r2.cards.length, 0)
    assert.equal((await db.query('select count(*)::int as n from students'))[0].n, before)
  } finally { await db.close() }
})

test('roster: request replay returns the receipt without codes; stale previews are refused', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, other, p1 } = await setup(db)
    const { importId } = await preview(db, teacher, csv([`62001,Gale,Replay,6,${p1},,`]))
    const requestId = uuid()
    const pins = await prepareRosterPins(db, teacher, { importId })
    const a = await db.tx(q => commitRoster(q, teacher, { importId, requestId }, pins))
    const b = await db.tx(q => commitRoster(q, teacher, { importId, requestId }))
    assert.equal(b.replayed, true); assert.equal(b.cards.length, 0); assert.equal(b.receipt.created, a.receipt.created)
    await assert.rejects(() => db.tx(q => commitRoster(q, other, { importId, requestId })), /Invalid import/)
    // A preview made before someone else changed the records must be re-previewed.
    const stale = await preview(db, teacher, csv([`62002,Hal,Stale,6,${p1},,`]))
    await db.query(`insert into app_users(role,username,display_name) values('student','StaleRace1','x')`)
    await db.query(`insert into students(user_id,classroom_id,real_name,crawler_name,student_code) select id,(select id from classrooms where period=$1),'Hal Stale','StaleRace1','NEMS-62002' from app_users where username='StaleRace1'`, [p1])
    await assert.rejects(() => commit(db, teacher, stale.importId), /changed since this preview/)
    // Another teacher cannot commit someone else's preview.
    const mine = await preview(db, teacher, csv([`62003,Ivy,Owner,6,${p1},,`]))
    await assert.rejects(() => commit(db, other, mine.importId), /not found/)
  } finally { await db.close() }
})

test('roster: transfers and returning students keep their collection and record history', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, c1, c2, p1, p2 } = await setup(db)
    const { importId } = await preview(db, teacher, csv([`63001,Jo,Mover,6,${p1},,`, `63002,Kai,Return,6,${p1},,`]))
    await commit(db, teacher, importId)
    const id = async (code: string) => (await db.query<{ user_id: string }>('select user_id from students where student_code=$1', [code]))[0].user_id
    const mover = await id('NEMS-63001'), back = await id('NEMS-63002')
    await db.query(`update students set xp = 777, lifetime_xp = 777 where user_id = $1`, [mover])
    const inv = (sid: string) => db.query('select content_id from inventory where student_id=$1 order by content_id', [sid])
    const invBefore = await inv(back)
    await db.tx(q => setStudentActive(q, teacher.id, back, false))
    assert.equal((await db.query<{ active: boolean }>('select active from app_users where id=$1', [back]))[0].active, false)

    const next = await preview(db, teacher, csv([`63001,Jo,Mover,6,${p2},,`, `63002,Kai,Return,6,${p1},,`]))
    assert.equal(byLine(next.plan, 2).status, 'transfer')
    assert.equal(byLine(next.plan, 3).status, 'returning')
    const done = await commit(db, teacher, next.importId)
    assert.equal(done.receipt.transferred, 1); assert.equal(done.receipt.returned, 1)
    const [m] = await db.query<{ classroom_id: string; xp: number }>('select classroom_id, xp from students where user_id=$1', [mover])
    assert.equal(m.classroom_id, c2); assert.equal(m.xp, 777)
    assert.equal((await db.query<{ active: boolean }>('select active from app_users where id=$1', [back]))[0].active, true)
    assert.deepEqual(await inv(back), invBefore)
    const hist = await enrollmentHistory(db, mover)
    assert.equal(hist.length, 2); assert.equal(hist[0].reason, 'transfer'); assert.equal(hist[1].end_reason, 'transfer')
    const backHist = await enrollmentHistory(db, back)
    assert.deepEqual(backHist.map(h => h.reason), ['returning', 'import'])
    assert.equal(backHist[1].end_reason, 'deactivated')
    void c1
  } finally { await db.close() }
})

test('roster: never matches by name; ambiguous rows need an explicit decision', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, p1 } = await setup(db)
    await commit(db, teacher, (await preview(db, teacher, csv([`64001,Lee,Samename,6,${p1},,`, `64002,Max,Original,6,${p1},max@example.edu,`]))).importId)
    const count = async () => (await db.query('select count(*)::int as n from students'))[0].n
    const n0 = await count()
    const file = csv([
      `64999,Lee,Samename,6,${p1},,`,          // same name, different ID → ambiguous (never merged)
      `64002,Maxine,Different,6,${p1},,`,       // same ID, different name → ambiguous
      `64003,Ned,Conflict,6,${p1},max@example.edu,`, // e-mail owned by another student → ambiguous
    ])
    const p = await preview(db, teacher, file)
    assert.equal(p.plan.counts.ambiguous, 3)
    assert.deepEqual(byLine(p.plan, 2).options, ['skip', 'create'])
    assert.deepEqual(byLine(p.plan, 3).options, ['skip', 'accept'])
    // Default: everything ambiguous is skipped.
    const skipped = await commit(db, teacher, p.importId)
    assert.equal(skipped.receipt.skipped, 3); assert.equal(await count(), n0)
    // Explicit decisions: create a separate account, keep the record on file (name unchanged), create without the conflicting e-mail.
    const p2 = await preview(db, teacher, file)
    const r = await commit(db, teacher, p2.importId, { decisions: { 2: 'create', 3: 'accept', 4: 'create' } })
    assert.equal(r.receipt.created, 2); assert.equal(await count(), n0 + 2)
    assert.equal((await db.query<{ real_name: string }>(`select real_name from students where student_code='NEMS-64002'`))[0].real_name, 'Max Original')
    assert.equal((await db.query(`select 1 from students where student_code='NEMS-64001'`)).length, 1)
    const [ned] = await db.query<{ email: string | null }>(`select sc.school_email as email from students s left join student_contacts sc on sc.student_id=s.user_id where s.student_code='NEMS-64003'`)
    assert.equal(ned.email, null)
    // An invalid decision for a row is treated as skip.
    const p3 = await preview(db, teacher, csv([`64998,Lee,Samename,6,${p1},,`]))
    const r3 = await commit(db, teacher, p3.importId, { decisions: { 2: 'accept' } })
    assert.equal(r3.receipt.skipped, 1)
  } finally { await db.close() }
})

test('roster: teacher isolation — another teacher\'s students and classes are off limits', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, other, p1, p3 } = await setup(db)
    await commit(db, other, (await preview(db, other, csv([`65001,Oli,Elsewhere,6,${p3},,`]))).importId)
    // Teacher cannot import into another teacher's period and cannot pull their student across.
    const p = await preview(db, teacher, csv([`65002,Pat,Wrongclass,6,${p3},,`, `65001,Oli,Elsewhere,6,${p1},,`]))
    assert.match(byLine(p.plan, 2).message, /No class you manage/)
    assert.equal(byLine(p.plan, 3).status, 'outside')
    assert.equal(byLine(p.plan, 3).existingName, null) // no details leaked
    const r = await commit(db, teacher, p.importId)
    assert.equal(r.receipt.skipped, 2)
    const [oli] = await db.query<{ period: string }>(`select c.period from students s join classrooms c on c.id=s.classroom_id where s.student_code='NEMS-65001'`)
    assert.equal(oli.period, p3)
    // An administrator can transfer across teachers.
    const admin = { id: (await db.query<{ id: string }>(`select id from app_users where role='admin' limit 1`))[0].id, role: 'admin' } as SessionUser
    const a = await preview(db, admin, csv([`65001,Oli,Elsewhere,6,${p1},,`]))
    assert.equal(byLine(a.plan, 2).status, 'transfer')
    // Students cannot preview at all (no classes in scope → every row errors).
    const stu = { id: (await db.query<{ id: string }>(`select id from app_users where role='student' limit 1`))[0].id, role: 'student' } as SessionUser
    const s = await preview(db, stu, csv([`65003,Quinn,Student,6,${p1},,`]))
    assert.equal(s.plan.counts.error, 1)
  } finally { await db.close() }
})

test('roster: students missing from the file are only deactivated on explicit request, never deleted', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, p1 } = await setup(db)
    await commit(db, teacher, (await preview(db, teacher, csv([`66001,Rae,Stays,6,${p1},,`, `66002,Sol,Leaves,6,${p1},,`]))).importId)
    const p = await preview(db, teacher, csv([`66001,Rae,Stays,6,${p1},,`]))
    assert.equal(p.plan.notInFile.length, 1); assert.equal(p.plan.notInFile[0].studentId, 'NEMS-66002')
    await commit(db, teacher, p.importId)
    const active = async () => (await db.query<{ active: boolean }>(`select u.active from app_users u join students s on s.user_id=u.id where s.student_code='NEMS-66002'`))[0].active
    assert.equal(await active(), true)
    const p2 = await preview(db, teacher, csv([`66001,Rae,Stays,6,${p1},,`]))
    const r = await commit(db, teacher, p2.importId, { deactivateMissing: true })
    assert.equal(r.receipt.deactivated, 1); assert.equal(await active(), false)
    assert.equal((await db.query(`select 1 from students where student_code='NEMS-66002'`)).length, 1)
    const audit = await db.query(`select action from audit_log where action like 'roster.%' and actor_id=$1`, [teacher.id])
    assert.ok(audit.length >= 4)
  } finally { await db.close() }
})

test('enrollment: transfer frees the seat and is a no-op for the same class', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // legacy school-ID roster layout (pre-013 behaviour)
  try {
    const { teacher, c1, c2, p1 } = await setup(db)
    await commit(db, teacher, (await preview(db, teacher, csv([`67001,Tam,Seated,6,${p1},,`]))).importId)
    const [s] = await db.query<{ user_id: string }>(`select user_id from students where student_code='NEMS-67001'`)
    await db.query(`insert into seating_charts(classroom_id, row_count, col_count, cells) values ($1, 2, 2, $2::jsonb)`, [c1, JSON.stringify([s.user_id, null, null, null])])
    assert.equal(await db.tx(q => transferStudent(q, teacher.id, s.user_id, c1)), false)
    assert.equal(await db.tx(q => transferStudent(q, teacher.id, s.user_id, c2)), true)
    const charts = await db.query<{ cells: unknown }>('select cells from seating_charts where classroom_id=$1', [c1])
    assert.equal(charts.length, 1)
    for (const c of charts) assert.equal(JSON.stringify(c.cells).includes(s.user_id), false)
  } finally { await db.close() }
})
