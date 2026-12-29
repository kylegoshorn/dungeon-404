/** Fictional local-only data for the Academic Calendar and Curriculum Pacing browser checks. Refuses any hosted or existing database.
 *  Start it (and the server) with the same FAKE_NOW through scripts/qa/clock-shift.mjs, for example 2027-01-21T11:20:00Z. */
import { existsSync } from 'node:fs'
import { openDb, migrate } from '../../src/lib/db.ts'
import { ensureSeeded } from '../../src/lib/seed.ts'
import { previewImport, applyImport } from '../../src/lib/curriculum/import.ts'
import { createPlan } from '../../src/lib/curriculum/pacing.ts'
import { buildFixtureWorkbook, QUARTER } from '../../tests/fixtures/pacing-workbook.ts'
import type { SessionUser } from '../../src/lib/auth.ts'
if (process.env.QA_FIXTURE_LOCAL !== '1' || process.env.DATABASE_URL || process.env.VERCEL || existsSync(process.env.LOCAL_PGLITE_DIR ?? '.data')) throw Error('Fresh local database required')
const db = await openDb()
try {
  await migrate(db); await ensureSeeded(db)
  const [u] = await db.query("select id from app_users where username='demo.teacher' and is_demo=true"), teacher = { id: u.id, role: 'teacher' } as SessionUser
  await db.query("update seasons set starts_on='2026-12-01', ends_on='2027-06-30' where status='active'")
  // Kyle's real shape: two classes in each grade.
  for (const [grade, period, name] of [['6th', '5', '6th Grade · Period 5'], ['8th', '2', '8th Grade · Period 2'], ['7th', '4', '7th Grade · Period 4']])
    await db.query('insert into classrooms(name,grade,period,campaign_grade,teacher_id) select $1,$2,$3,$2,$4 where (select count(*) from classrooms where campaign_grade=$2 and teacher_id=$4 and active) < 2', [name, grade, period, teacher.id])
  const i = await db.tx(q => previewImport(q, teacher, 'fictional.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: i.id, quarter: { name: 'Fictional Winter Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  for (const c of await db.query('select id from classrooms where teacher_id=$1 and active order by id', [teacher.id])) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  console.log('Prepared a fictional quarter with two classes in each grade.')
} finally { await db.close() }
