// Student-record deletion (district retention requests): preview, confirmation, verified backup, admin-only,
// unrelated records untouched, history redacted, tombstones block re-import and survive restores.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, legacyIdentity } from './helpers.ts'
import type { Db } from '../src/lib/db.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { previewStudentDeletion, deleteStudentRecords, reapplyDeletions, ledgerMatches, tombstonedCodes, tombstoneHash, DELETED_LABEL, type BackupProof } from '../src/lib/retention.ts'
import { buildPlan } from '../src/lib/intake/roster.ts'
import { awardXp } from '../src/lib/game/engine.ts'

const TARGET = 'local-test'
const proof = (hoursAgo = 1, target = TARGET): BackupProof => ({ sha256: 'a'.repeat(64), verifiedAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(), target })

async function users(db: Db) {
  const [a] = await db.query<{ id: string }>(`select id from app_users where role = 'admin' limit 1`)
  const [t] = await db.query<{ id: string }>(`select id from app_users where role = 'teacher' limit 1`)
  return { admin: { id: a.id, role: 'admin' } as SessionUser, teacher: { id: t.id, role: 'teacher' } as SessionUser }
}

/** Content fingerprint of every public table, excluding rows that belong to the given students. */
async function fingerprintExcept(db: Db, ids: string[]) {
  const tables = (await db.query<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' order by 1`)).map(r => r.t)
  const out: Record<string, string> = {}
  for (const t of tables) {
    const cols = (await db.query<{ c: string }>(`select column_name as c from information_schema.columns where table_schema='public' and table_name=$1`, [t])).map(r => r.c)
    const key = cols.includes('student_id') ? 'student_id' : t === 'students' ? 'user_id' : t === 'app_users' ? 'id' : t === 'sessions' ? 'user_id' : null
    const where = key ? `where ${key}::text <> all($1::text[])` : ''
    const [r] = await db.query<{ h: string }>(`select md5(coalesce(string_agg(x::text, chr(10) order by x::text), '')) as h from public."${t}" x ${where}`, key ? [ids] : [])
    out[t] = r.h
  }
  return out
}

async function pickTwo(db: Db) {
  return db.query<{ user_id: string; student_code: string; real_name: string; crawler_name: string; classroom_id: string }>(
    `select user_id, student_code, real_name, crawler_name, classroom_id from students where xp > 0 order by student_code limit 2`)
}

test('deletion: preview lists what would change and changes nothing', async () => {
  const db = await freshDb()
  try {
    const { admin } = await users(db)
    const [s] = await pickTwo(db)
    const before = await fingerprintExcept(db, [])
    const p = await previewStudentDeletion(db, admin, [s.student_code.toLowerCase(), 'NEMS-99999999'])
    assert.equal(p.targets.length, 1); assert.equal(p.targets[0].studentCode, s.student_code)
    assert.deepEqual(p.notFound, ['NEMS-99999999'])
    assert.equal(p.deleteCounts.students, 1); assert.ok(p.deleteCounts.xp_events > 0)
    assert.match(p.confirmation, /^DELETE 1 STUDENT [0-9a-f]{8}$/)
    assert.deepEqual(await fingerprintExcept(db, []), before)
  } finally { await db.close() }
})

test('deletion: administrator only; confirmation, verified recent backup of this database and complete ID list required', async () => {
  const db = await freshDb()
  try {
    const { admin, teacher } = await users(db)
    const [s] = await pickTwo(db)
    const student = { id: s.user_id, role: 'student' } as SessionUser
    for (const u of [teacher, student, null]) {
      await assert.rejects(() => previewStudentDeletion(db, u as never, [s.student_code]), /administrator/)
      await assert.rejects(() => db.tx(q => deleteStudentRecords(q, u as never, { codes: [s.student_code], confirm: 'x', backup: proof(), target: TARGET })), /administrator/)
    }
    const p = await previewStudentDeletion(db, admin, [s.student_code])
    const del = (o: Partial<Parameters<typeof deleteStudentRecords>[2]>) => db.tx(q => deleteStudentRecords(q, admin, { codes: [s.student_code], confirm: p.confirmation, backup: proof(), target: TARGET, ...o }))
    await assert.rejects(() => del({ backup: null }), /verified backup is required/)
    await assert.rejects(() => del({ backup: proof(30) }), /less than 24 hours/)
    await assert.rejects(() => del({ backup: proof(-2) }), /less than 24 hours/)
    await assert.rejects(() => del({ backup: proof(1, 'other-project') }), /different database/)
    await assert.rejects(() => del({ confirm: 'DELETE 1 STUDENT' }), /Type exactly/)
    await assert.rejects(() => del({ codes: [s.student_code, 'NEMS-99999999'] }), /Not found: NEMS-99999999/)
    const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from students where user_id = $1', [s.user_id])
    assert.equal(n, 1, 'every refusal left the student in place')
  } finally { await db.close() }
})

test('deletion: removes the student and dependents, keeps unrelated records identical, redacts history, leaves a name-free receipt', async () => {
  const db = await freshDb()
  try {
    const { admin, teacher } = await users(db)
    const [s, other] = await pickTwo(db)
    // History kept for other people that mentions the student.
    await db.query(`insert into audit_log(actor_id, action, entity_type, entity_id, metadata) values ($1, 'note', 'student', $2, $3::jsonb)`,
      [teacher.id, other.user_id, JSON.stringify({ text: `${s.real_name} helped ${other.crawler_name}`, list: [{ id: s.user_id, xp: 5 }, { id: other.user_id, xp: 7 }] })])
    await db.tx(q => awardXp(q, { studentIds: [other.user_id], amount: 3, reason: 'Unrelated award', category: 'other', actorId: teacher.id } as never)).catch(() => {})
    const before = await fingerprintExcept(db, [s.user_id])
    const seatsBefore = await db.query<{ classroom_id: string; cells: (string | null)[] }>('select classroom_id, cells from seating_charts order by 1')
    const p = await previewStudentDeletion(db, admin, [s.student_code])
    assert.ok(p.redactCounts['audit_log.metadata'] >= 1)
    const receipt = await db.tx(q => deleteStudentRecords(q, admin, { codes: [s.student_code], confirm: p.confirmation, backup: proof(), target: TARGET }))
    assert.equal(receipt.students, 1)
    assert.deepEqual(receipt.codeHashes, [tombstoneHash(s.student_code)])
    assert.doesNotMatch(JSON.stringify(receipt), new RegExp(`${s.real_name}|${s.crawler_name}|${s.student_code}`), 'receipt has no names or IDs')
    // Gone everywhere.
    for (const t of (await db.query<{ t: string }>(`select table_name as t from information_schema.columns where table_schema='public' and column_name='student_id'`)).map(r => r.t)) {
      const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from public."${t}" where student_id = $1`, [s.user_id])
      assert.equal(n, 0, t)
    }
    assert.equal((await db.query('select 1 from app_users where id = $1', [s.user_id])).length, 0)
    // Nothing anywhere still names them.
    const dump = (await db.query<{ d: string }>(`select string_agg(x::text, ' ') as d from (select metadata::text as x from audit_log union all select rows::text from roster_imports union all select coalesce(snapshot::text,'') from grading_batches union all select headline || ' ' || coalesce(body,'') from announcements) z`))[0].d ?? ''
    for (const m of [s.user_id, s.crawler_name, s.real_name]) assert.ok(!dump.includes(m), `history still mentions ${m}`)
    const [note] = await db.query<{ metadata: { text: string; list: { id: string }[] } }>(`select metadata from audit_log where action = 'note'`)
    assert.equal(note.metadata.text, `${DELETED_LABEL} helped ${other.crawler_name}`)
    assert.deepEqual(note.metadata.list.map(x => x.id), [other.user_id], 'the other student\'s entry is kept')
    // Every unrelated record is byte-identical, apart from the redacted note and the new audit/tombstone rows.
    const after = await fingerprintExcept(db, [s.user_id])
    const changed = Object.keys(before).filter(t => before[t] !== after[t]).sort()
    assert.deepEqual(changed.filter(t => t !== 'seating_charts'), ['app_secrets', 'audit_log'])
    // Their seat (if any) is now empty; every other seat is unchanged.
    for (const c of await db.query<{ cells: (string | null)[] }>('select cells from seating_charts')) assert.ok(!c.cells.includes(s.user_id))
    const seatsAfter = await db.query<{ classroom_id: string; cells: (string | null)[] }>('select classroom_id, cells from seating_charts order by 1')
    assert.deepEqual(seatsAfter, seatsBefore.map(r => ({ ...r, cells: r.cells.map(x => x === s.user_id ? null : x) })))
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from students where user_id = $1`, [other.user_id])
    assert.equal(n, 1)
  } finally { await db.close() }
})

test('deletion: a deleted school ID cannot be re-imported, and restoring an older backup is caught and undone', async () => {
  const db = await freshDb()
  await legacyIdentity(db) // school-ID tombstones apply to legacy rosters
  try {
    const { admin } = await users(db)
    const [s] = await pickTwo(db)
    const [cls] = await db.query<{ grade: string; period: string }>('select grade, period from classrooms where id = $1', [s.classroom_id])
    // "Backup" taken before the deletion: the rows we would get back from an old restore.
    const oldStudent = (await db.query<Record<string, unknown>>('select * from students where user_id = $1', [s.user_id]))[0]
    const oldUser = (await db.query<Record<string, unknown>>('select * from app_users where id = $1', [s.user_id]))[0]
    const p = await previewStudentDeletion(db, admin, [s.student_code])
    const receipt = await db.tx(q => deleteStudentRecords(q, admin, { codes: [s.student_code], confirm: p.confirmation, backup: proof(), target: TARGET }))
    assert.deepEqual([...await tombstonedCodes(db, [s.student_code, 'NEMS-1'])], [s.student_code])
    // Roster import refuses the ID (and the commit path rebuilds this same plan).
    const plan = await buildPlan(db, admin, [{ line: 2, student_id: s.student_code, first_name: 'Re', last_name: 'Added', grade: String(cls.grade).replace(/\D/g, ''), period: String(cls.period), email: '', canvas_id: '' }])
    assert.equal(plan.rows[0].status, 'error'); assert.match(plan.rows[0].message, /deleted at the district's request/)
    // Simulate restoring an older backup (the student comes back, and older app_secrets without the tombstone).
    await db.query(`delete from app_secrets where name like 'tombstone:%'`)
    await db.query(`insert into app_users select * from jsonb_populate_record(null::app_users, $1::jsonb)`, [JSON.stringify(oldUser)])
    await db.query(`insert into students select * from jsonb_populate_record(null::students, $1::jsonb)`, [JSON.stringify(oldStudent)])
    assert.equal((await ledgerMatches(db, [receipt])).length, 1, 'the ledger check finds the reintroduced student')
    await assert.rejects(() => db.tx(q => reapplyDeletions(q, admin, [receipt], null, TARGET)), /verified backup/)
    assert.equal(await db.tx(q => reapplyDeletions(q, admin, [receipt], proof(), TARGET)), 1)
    assert.equal((await ledgerMatches(db, [receipt])).length, 0)
    assert.equal((await tombstonedCodes(db, [s.student_code])).size, 1, 'tombstone restored')
  } finally { await db.close() }
})

test('deletion: conversion secret rotation never touches tombstones', async () => {
  const { readFileSync } = await import('node:fs')
  assert.match(readFileSync('src/lib/production.ts', 'utf8'), /where name not like 'tombstone:%'/)
})
