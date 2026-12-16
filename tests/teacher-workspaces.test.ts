import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { pacingSetup } from '../src/lib/curriculum/setup.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'

test('pacing onboarding stays open until EVERY class period has a plan, and lists the ones still missing', async () => {
  const db = await freshDb()
  const [t] = await db.query<{ id: string }>("select id from app_users where username = 'demo.teacher'")
  const user = { id: t.id, role: 'teacher', username: 'x', displayName: 'T', isDemo: true } as SessionUser
  const classes = await db.query<{ id: string; name: string }>('select id, name from classrooms where teacher_id = $1 order by name', [t.id])
  assert.ok(classes.length >= 3, 'fixture has several class periods')

  const before = await pacingSetup(db, user, classes)
  assert.deepEqual({ ...before, missing: before.missing.length }, { available: true, uploaded: false, applied: false, planned: 0, classes: classes.length, missing: classes.length, complete: false })
  assert.equal((await db.query('select count(*)::int as n from curriculum_imports'))[0].n, 0, 'checking status writes nothing')

  const { id } = await db.tx(q => previewImport(q, user, 'Fixture.xlsx', buildFixtureWorkbook()))
  assert.equal((await pacingSetup(db, user, classes)).uploaded, true)
  const r = await db.tx(q => applyImport(q, user, { importId: id, quarter: { name: 'Fixture Quarter', start: QUARTER.start, end: QUARTER.end, daysOff: QUARTER.daysOff }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))

  // One plan is NOT enough (the earlier bug): still incomplete, the others are listed by name.
  await db.tx(q => createPlan(q, user, classes[0].id, r.quarterId))
  const one = await pacingSetup(db, user, classes)
  assert.equal(one.applied, true); assert.equal(one.planned, 1); assert.equal(one.complete, false)
  assert.deepEqual(one.missing.map(m => m.name), classes.slice(1).map(c => c.name))

  for (const c of classes.slice(1)) await db.tx(q => createPlan(q, user, c.id, r.quarterId))
  const all = await pacingSetup(db, user, classes)
  assert.equal(all.planned, classes.length); assert.deepEqual(all.missing, []); assert.equal(all.complete, true)
  await db.close()
})

test('Today’s Classroom keeps a setup reminder on planned classes until every class period has a plan; Gemini CSV defaults to this week', async () => {
  const { readFileSync } = await import('node:fs')
  const today = readFileSync(new URL('../src/app/teacher/today-classroom.tsx', import.meta.url), 'utf8')
  assert.ok(today.includes('<PacingSetupReminder setup={setup} />') && today.includes('const setup = curriculum ? await pacingSetup(db, user, classes) : null'))
  const onboarding = readFileSync(new URL('../src/app/teacher/pacing-onboarding.tsx', import.meta.url), 'utf8')
  assert.match(onboarding, /if \(!setup\.applied \|\| setup\.complete \|\| !setup\.missing\.length\) return null/)
  const gemini = readFileSync(new URL('../src/app/teacher/grading/gemini/page.tsx', import.meta.url), 'utf8')
  assert.ok(gemini.includes('from={int(sp.week) ? undefined : thisWeek()[0]}'))
})
