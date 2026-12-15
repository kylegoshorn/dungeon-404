// Convergence Milestone E: Canvas gradebook export from the teacher's own template.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { legacyIdentity } from './helpers.ts'
import { bellWeek, openWindow, closeWindow, submit } from './helpers-bell.ts'
import { savePolicy } from '../src/lib/grading/policy.ts'
import { approveWeek } from '../src/lib/grading/ledger.ts'
import { canvasPreview, canvasExport, parseCanvas } from '../src/lib/grading/canvas.ts'
import { csvRows } from '../src/lib/intake/roster.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const config = { dailyPoints: 2, weeklyMax: null, late: { mode: 'full credit', value: 0 }, makeup: { mode: 'full credit', value: 0 }, excused: 'exclude from denominator', rubric: 'Fictional.', levels: [] }

test('Canvas export: verified IDs only, one column changed, unrelated grades preserved, preview required', async () => {
  const { db, cls, season, teacher, sessions, students } = await bellWeek()
  await legacyIdentity(db) // legacy server-side Canvas export (school IDs + Canvas IDs)
  try {
    const [a, b, c, d] = students
    for (const s of sessions) { await openWindow(db, s); await submit(db, s, a, 'fictional'); await closeWindow(db, s) }
    const p = await savePolicy(db, teacher, { name: 'P', config })
    for (const id of [a, b, d]) await db.tx(q => approveWeek(q, teacher, { classroomId: cls.id, seasonId: season, week: 5, studentId: id, policyId: p.id, points: id === a ? 5.5 : 0 }))
    await db.query(`insert into student_contacts(student_id, canvas_user_id) values ($1,'1001'),($2,'1002'),($3,'1004') on conflict (student_id) do update set canvas_user_id=excluded.canvas_user_id`, [a, b, d])
    await db.query("update students set student_code='NEMS-4242' where user_id=$1", [c])

    const header = 'Student,ID,SIS User ID,SIS Login ID,Section,Other Quiz (111),Bell Work Week 5 (222)'
    const template = [header,
      '    Points Possible,,,,,10,6',
      '"Same Name, Fictional",1001,,,P1,-1,',           // a: update to 5.5, keep -1 in the other column
      'Same Name Fictional,1002,NEMS-4242,,P1,9.5,4',        // b by Canvas ID but SIS points to c → ambiguous, unchanged
      'Someone,1003,,,P1,"=HYPERLINK(""x"")",',          // unmatched; formula-like text neutralized on output
      'Test Student,9999,,,P1,,',                        // unmatched
      'Delta,1004,,,P1,7,6',                             // d: approved 0 → update 6 → 0
    ].join('\r\n')
    assert.deepEqual(parseCanvas(template).assignments.map(x => x.id), ['111', '222'])
    await assert.rejects(() => canvasPreview(db, teacher, { csv: template, assignment: 'Student', seasonId: season, week: 5 }))

    const input = { csv: template, assignment: 'Bell Work Week 5 (222)', seasonId: season, week: 5 }
    const pv = await canvasPreview(db, teacher, input)
    const st = Object.fromEntries(pv.rows.map(r => [r.canvasId || r.line, r.status]))
    assert.equal(st['1001'], 'update'); assert.equal(st['1002'], 'ambiguous'); assert.equal(st['1003'], 'unmatched'); assert.equal(st['9999'], 'unmatched'); assert.equal(st['1004'], 'update')
    assert.equal(pv.pointsPossible, 6)

    await assert.rejects(() => db.tx(q => canvasExport(q, teacher, { ...input, hash: 'stale' })))
    const out = await db.tx(q => canvasExport(q, teacher, { ...input, hash: pv.hash }))
    const rows = csvRows(out.csv)
    assert.deepEqual(rows[0], header.split(','))
    assert.deepEqual(rows[2], ['Same Name, Fictional', '1001', '', '', 'P1', '-1', '5.5'])
    assert.deepEqual(rows[3], ['Same Name Fictional', '1002', 'NEMS-4242', '', 'P1', '9.5', '4'])
    assert.equal(rows[4][5], `'=HYPERLINK("x")`)
    assert.deepEqual(rows[6].slice(5), ['7', '0'])
    const [log] = await db.query('select matched, unmatched, ambiguous from canvas_exports')
    assert.deepEqual(log, { matched: 2, unmatched: 2, ambiguous: 1 })

    // Points mismatch: Canvas worth 10 but approved out of 6 → unchanged, never rescaled.
    const mismatch = template.replace('Points Possible,,,,,10,6', 'Points Possible,,,,,10,10')
    const pm = await canvasPreview(db, teacher, { ...input, csv: mismatch })
    assert.equal(pm.rows.find(r => r.canvasId === '1001')!.status, 'points mismatch')

    // Another teacher sees no grades for these students.
    const [other] = await db.query("insert into app_users(role, username, display_name, password_hash, is_demo) values ('teacher','fictional_other_t3','Other','x',true) returning id")
    const po = await canvasPreview(db, { id: other.id, role: 'teacher' } as SessionUser, input)
    assert.equal(po.rows.find(r => r.canvasId === '1001')!.status, 'outside your classes')
    await assert.rejects(() => canvasPreview(db, { id: a, role: 'student' } as SessionUser, input))
  } finally { await db.close() }
})
