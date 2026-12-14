import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Db, Queryable } from '../src/lib/db.ts'
import { freshDb, uuid } from './helpers.ts'
import { parseXpCsv, receiptCsv, csvValue, canonical, MAX_CSV_BYTES } from '../src/lib/xp-import/model.ts'
import {
  importReady, previewImport, applyImport, signPreview, verifyPreview, importHistory, receiptFor, importRoster, setIncluded, setStudentCode, type Staff,
} from '../src/lib/xp-import/server.ts'

// ------------------------------------------------------------------ CSV model (ported from OASIS tests/weekly-xp-model.test.ts)
const header = 'oasis_id,xp,week_start,week_end,keys_to_award'
const row = 'NEMS-001,48,2026-11-09,2026-11-12,copper;jade'
test('imports BOM, CRLF, optional keys, reordered columns, and leading zero IDs', () => {
  const parsed = parseXpCsv('﻿' + header + '\r\n' + row + '\r\n\r\n')
  assert.deepEqual(parsed, [{ oasis_id: 'NEMS-001', xp: 48, week_start: '2026-11-09', week_end: '2026-11-12', keys_to_award: ['copper', 'jade'] }])
  assert.equal(parseXpCsv('xp,week_end,oasis_id,week_start\n0,2026-11-12,NEMS-010,2026-11-09')[0].xp, 0)
  assert.equal(parseXpCsv(header + '\n"NEMS-001",48,2026-11-09,2026-11-12,"Copper; crystal"')[0].keys_to_award.length, 2)
  assert.equal(parseXpCsv('student_code,xp,week_start,week_end\nNEMS-9001,5,2026-11-09,2026-11-13')[0].oasis_id, 'NEMS-9001', 'student_code is accepted as the ID column')
})
test('rejects repeated IDs, hidden name columns, malformed records, and unexpected headers', () => {
  for (const csv of [header + '\n' + row + '\n' + row, header + ',student_name\n' + row + ',Private Name', header + '\n' + row + ',extra', header + '\n"NEMS-001,48,2026-11-09,2026-11-12,', 'oasis_id,xp,week_start,week_start\n' + row,
    'oasis_id,student_code,xp,week_start,week_end\nNEMS-001,NEMS-002,4,2026-11-09,2026-11-12']) assert.throws(() => parseXpCsv(csv))
})
test('rejects formulas, fractional/negative/oversized XP, invalid IDs, and invalid calendar dates', () => {
  for (const xp of ['-1', '1.5', '501', '1e2', '=50', '', 'Infinity', '001']) assert.throws(() => parseXpCsv(header + '\n' + row.replace(',48,', `,${xp},`)))
  for (const date of ['2026-02-30', '2026-13-01', '11/09/2026']) assert.throws(() => parseXpCsv(header + '\n' + row.replace('2026-11-09', date)))
  assert.throws(() => parseXpCsv(header + '\n' + row.replace('NEMS-001', 'student-name')))
  assert.throws(() => parseXpCsv(header + '\n' + row.replace('2026-11-12', '2026-11-08')))
  assert.throws(() => parseXpCsv(header + '\n' + row.replace('2026-11-12', '2026-11-16')))
})
test('rejects unknown/repeated keys, mixed weeks, excessive rows and files', () => {
  for (const keys of ['gold', 'copper;copper', 'copper;', 'TRUE']) assert.throws(() => parseXpCsv(header + '\n' + row.replace('copper;jade', keys)))
  assert.throws(() => parseXpCsv(header + '\n' + row + '\n' + row.replace('NEMS-001', 'NEMS-002').replace('2026-11-12', '2026-11-13')))
  assert.throws(() => parseXpCsv('a'.repeat(MAX_CSV_BYTES + 1)))
  assert.throws(() => parseXpCsv(header + '\n' + Array.from({ length: 501 }, (_, i) => row.replace('NEMS-001', `NEMS-${String(i + 1).padStart(3, '0')}`)).join('\n')))
})
test('receipt export quotes names and protects spreadsheet formula cells', () => {
  assert.equal(csvValue('=HYPERLINK("bad")'), '"\'=HYPERLINK(""bad"")"')
  const receipt = receiptCsv({ season: 'test', week_start: '2026-11-09', week_end: '2026-11-12', regular_xp: 48, key_bonus: 100, new_keys: 1, total_xp: 148, ready: 1, skipped: 0, conflicts: 0, rows: [{ oasis_id: 'NEMS-001', name: 'Student, Example', grade: '6th', period: '5', requested_xp: 48, xp_to_add: 48, key_bonus: 100, new_keys: ['copper'], owned_keys: [], before_xp: 10, after_xp: 158, status: 'posted', message: 'Verified.' }] })
  assert.ok(receipt.startsWith('﻿oasis_id,student_name')); assert.ok(receipt.includes('"Student, Example"')); assert.ok(receipt.includes('48,copper,100,10,158,posted'))
  assert.equal(canonical({ b: 1, a: [2, { d: null, c: 'x' }] }), '{"a":[2,{"c":"x","d":null}],"b":1}')
})

// ------------------------------------------------------------------ database
let db: Db
let teacher: Staff
const tx = <T,>(fn: (q: Queryable) => Promise<T>) => db.tx(fn)
const fails = async (p: Promise<unknown>, re: RegExp) => assert.rejects(p, (e: Error) => re.test(e.message))
type Kid = { user_id: string; student_code: string; xp: number; copper_key: boolean }
const kids = (n: number, offset = 0) => db.query<Kid>(`select s.user_id, s.student_code, s.xp, s.copper_key from students s join app_users u on u.id = s.user_id and u.active
  where s.include_in_weekly_xp order by s.student_code limit $1 offset $2`, [n, offset])
const csv = (week: [string, string], lines: [string, number, string?][]) => parseXpCsv([header, ...lines.map(([id, xp, keys]) => `${id},${xp},${week[0]},${week[1]},${keys ?? ''}`)].join('\n'))
const xpOf = async (id: string) => (await db.query<{ xp: number }>('select xp from students where user_id = $1', [id]))[0].xp
const W1: [string, string] = ['2026-11-09', '2026-11-13']

before(async () => {
  db = await freshDb()
  teacher = { id: (await db.query<{ id: string }>(`select id from app_users where username = 'demo.teacher'`))[0].id, role: 'teacher' }
})
after(async () => { await db.close() })

test('migration 004: every student has a unique stable ID; demo IDs are fictional (NEMS-9001+)', async () => {
  assert.equal(await tx(q => importReady(q)), true)
  const [r] = await db.query<{ n: number; d: number; lo: string }>(`select count(*)::int n, count(distinct student_code)::int d, min(student_code) lo from students`)
  assert.equal(r.n, r.d); assert.equal(r.lo, 'NEMS-9001')
  assert.ok((await db.query(`select 1 from app_secrets where name = 'weekly_xp_preview' and char_length(value) >= 64`)).length === 1)
})

test('preview: ready, unmatched, inactive, excluded, no change, owned keys and the one-time key bonus', async () => {
  const [a, b, c, d, e] = await kids(5)
  await db.query('update app_users set active = false where id = $1', [c.user_id])
  await tx(q => setIncluded(q, teacher, [d.user_id], false))
  await db.query('update students set copper_key = true where user_id = $1', [e.user_id])
  const p = await tx(q => previewImport(q, teacher, csv(W1, [[a.student_code, 40, 'jade'], [b.student_code, 0], [c.student_code, 30], [d.student_code, 30], [e.student_code, 0, 'copper'], ['NEMS-000123', 10]])))
  const by = Object.fromEntries(p.rows.map(r => [r.oasis_id, r]))
  assert.equal(by[a.student_code].status, 'ready'); assert.equal(by[a.student_code].xp_to_add, 40); assert.equal(by[a.student_code].key_bonus, 100)
  assert.equal(by[a.student_code].after_xp, a.xp + 140)
  assert.equal(by[b.student_code].status, 'no_change')
  assert.equal(by[c.student_code].status, 'inactive')
  assert.equal(by[d.student_code].status, 'excluded')
  assert.equal(by[e.student_code].status, 'no_change'); assert.deepEqual(by[e.student_code].owned_keys, ['copper'])
  assert.equal(by['NEMS-000123'].status, 'review'); assert.equal(by['NEMS-000123'].name, ''); assert.equal(by['NEMS-000123'].before_xp, null)
  assert.deepEqual([p.ready, p.skipped, p.conflicts, p.total_xp], [1, 4, 1, 140])
  // a teacher with no classes sees nothing: every row is unmatched and no names are revealed
  const stranger = await tx(q => previewImport(q, { id: uuid(), role: 'teacher' }, csv(W1, [[a.student_code, 40]])))
  assert.equal(stranger.rows[0].status, 'review'); assert.equal(stranger.rows[0].name, '')
  await db.query('update app_users set active = true where id = $1', [c.user_id])
  await tx(q => setIncluded(q, teacher, [d.user_id], true))
  await db.query('update students set copper_key = false where user_id = $1', [e.user_id])
})

test('posting is atomic and verified; replay returns the receipt; the same week cannot be added twice', async () => {
  const [a, b] = await kids(2, 10)
  const rows = csv(W1, [[a.student_code, 25, 'crystal'], [b.student_code, 30]])
  const preview = await tx(q => previewImport(q, teacher, rows))
  const rid = uuid()
  const receipt = await tx(q => applyImport(q, teacher, rows, preview, rid))
  assert.equal(receipt.rows.filter(r => r.status === 'posted').length, 2)
  assert.equal(await xpOf(a.user_id), a.xp + 125); assert.equal(await xpOf(b.user_id), b.xp + 30)
  const [ev] = await db.query<{ reason: string; category: string }>(`select reason, category from xp_events where student_id = $1 and category = 'weekly_import'`, [a.user_id])
  assert.equal(ev.reason, `Weekly XP ${W1[0]} to ${W1[1]} | CSV import`)
  assert.equal((await db.query(`select 1 from audit_log where action = 'xp.weekly_import' and entity_id = $1`, [rid])).length, 1)
  assert.equal((await db.query('select 1 from weekly_xp_import_awards where request_id = $1', [rid])).length, 2)
  assert.equal((await db.query<{ crystal_key: boolean }>('select crystal_key from students where user_id = $1', [a.user_id]))[0].crystal_key, true)
  // replay: same request id → original receipt, nothing added again
  const again = await tx(q => applyImport(q, teacher, rows, preview, rid))
  assert.equal(again.replayed, true); assert.equal(await xpOf(a.user_id), a.xp + 125)
  await fails(tx(q => applyImport(q, teacher, csv(W1, [[a.student_code, 1]]), preview, rid)), /used for another import/)
  // a new request for the same week: already posted, nothing to post
  const p2 = await tx(q => previewImport(q, teacher, rows))
  assert.deepEqual(p2.rows.map(r => r.status), ['already_posted', 'already_posted'])
  assert.deepEqual(p2.rows.find(r => r.oasis_id === a.student_code)!.owned_keys, ['crystal'])
  assert.equal(p2.ready, 0)
  await fails(tx(q => applyImport(q, teacher, rows, p2, uuid())), /Nothing new to post/)
  // a different amount, or an overlapping week, needs review and blocks posting
  const overlap = await tx(q => previewImport(q, teacher, csv(['2026-11-11', '2026-11-15'], [[a.student_code, 25]])))
  assert.equal(overlap.rows[0].status, 'review'); assert.equal(overlap.conflicts, 1)
  await fails(tx(q => applyImport(q, teacher, csv(['2026-11-11', '2026-11-15'], [[a.student_code, 25]]), overlap, uuid())), /Resolve every review row/)
  const changed = await tx(q => previewImport(q, teacher, csv(W1, [[a.student_code, 26]])))
  assert.equal(changed.rows[0].status, 'review')
  // history and receipts
  const h = await tx(q => importHistory(q, teacher))
  assert.ok(h.rows.some(r => r.request_id === rid))
  assert.equal((await tx(q => receiptFor(q, teacher, rid)))!.request_id, rid)
  assert.equal(await tx(q => receiptFor(q, { id: uuid(), role: 'teacher' }, rid)), null, 'other teachers cannot read the receipt')
})

test('a changed balance after the preview blocks posting and writes nothing', async () => {
  const [a] = await kids(1, 20)
  const rows = csv(['2026-11-16', '2026-11-20'], [[a.student_code, 15]])
  const preview = await tx(q => previewImport(q, teacher, rows))
  await db.query('update students set xp = xp + 1 where user_id = $1', [a.user_id])
  const before = (await db.query<{ n: number }>('select count(*)::int n from weekly_xp_import_batches'))[0].n
  await fails(tx(q => applyImport(q, teacher, rows, preview, uuid())), /Preview changed/)
  assert.equal((await db.query<{ n: number }>('select count(*)::int n from weekly_xp_import_batches'))[0].n, before)
  await db.query('update students set xp = xp - 1 where user_id = $1', [a.user_id])
})

test('hand-entered "Weekly XP <start> to <end>" awards are recognized (legacy OASIS rule)', async () => {
  const [a] = await kids(1, 30)
  const { awardXp } = await import('../src/lib/game/engine.ts')
  await tx(q => awardXp(q, { studentId: a.user_id, delta: 12, reason: 'Weekly XP 2026-11-23 to 2026-11-27', actorId: teacher.id }))
  const same = await tx(q => previewImport(q, teacher, csv(['2026-11-23', '2026-11-27'], [[a.student_code, 12]])))
  assert.equal(same.rows[0].status, 'already_posted')
  const overlap = await tx(q => previewImport(q, teacher, csv(['2026-11-25', '2026-11-29'], [[a.student_code, 12]])))
  assert.equal(overlap.rows[0].status, 'review')
})

test('signed previews: tampering, another teacher and expiry are refused', async () => {
  const [a] = await kids(1, 40)
  const rows = csv(['2026-11-30', '2026-12-04'], [[a.student_code, 5]])
  const preview = await tx(q => previewImport(q, teacher, rows))
  const exp = Date.now() + 60_000
  const token = await tx(q => signPreview(q, teacher.id, rows, preview, exp))
  await tx(q => verifyPreview(q, teacher.id, rows, preview, exp, token))
  await fails(tx(q => verifyPreview(q, teacher.id, rows, { ...preview, total_xp: 999 }, exp, token)), /does not match/)
  await fails(tx(q => verifyPreview(q, uuid(), rows, preview, exp, token)), /does not match/)
  await fails(tx(q => verifyPreview(q, teacher.id, rows, preview, exp, token, exp + 1)), /expired/)
  await fails(tx(q => verifyPreview(q, teacher.id, rows, preview, Date.now() + 3_600_000, token)), /expired/)
})

test('student IDs and exclusion controls are scoped, validated and audited', async () => {
  const [a, b] = await kids(2, 50)
  const roster = await tx(q => importRoster(q, teacher))
  assert.ok(roster.some(r => r.user_id === a.user_id))
  assert.equal(await tx(q => setStudentCode(q, teacher, a.user_id, 'nems-000777')), 'NEMS-000777')
  await fails(tx(q => setStudentCode(q, teacher, b.user_id, 'NEMS-000777')), /already has that ID/)
  await fails(tx(q => setStudentCode(q, teacher, b.user_id, 'Bob')), /format/)
  await fails(tx(q => setStudentCode(q, { id: uuid(), role: 'teacher' }, b.user_id, 'NEMS-000778')), /do not have access/)
  await fails(tx(q => setIncluded(q, { id: uuid(), role: 'teacher' }, [b.user_id], false)), /do not have access/)
  assert.equal((await db.query(`select 1 from audit_log where action = 'student.code' and entity_id = $1`, [a.user_id])).length, 1)
  const p = await tx(q => previewImport(q, teacher, csv(['2026-12-07', '2026-12-11'], [['NEMS-000777', 3]])))
  assert.equal(p.rows[0].status, 'ready')
})

test('concurrent postings of the same week: exactly one adds XP', async () => {
  const url = (db as Db & { url?: string }).url
  const [a] = await kids(1, 60)
  const rows = csv(['2026-12-14', '2026-12-18'], [[a.student_code, 20]])
  const preview = await tx(q => previewImport(q, teacher, rows))
  const { openDb } = await import('../src/lib/db.ts')
  const peers = url ? [db, await openDb({ url }), await openDb({ url })] : [db, db, db]
  const results = await Promise.allSettled(peers.map(d => d.tx(q => applyImport(q, teacher, rows, preview, uuid()))))
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(await xpOf(a.user_id), a.xp + 20)
  for (const d of peers.slice(1)) if (d !== db) await d.close()
})
