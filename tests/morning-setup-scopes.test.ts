// Phase E · Morning Setup save scopes on lock (today only / current quarter / permanent) and private notes.
// Fictional data; clock pinned to the first instructional day (2027-01-05).
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { freshDb } from './helpers.ts'
import { buildFixtureWorkbook, QUARTER } from './fixtures/pacing-workbook.ts'
import { previewImport, applyImport } from '../src/lib/curriculum/import.ts'
import { createPlan } from '../src/lib/curriculum/pacing.ts'
import { gradeItems, lockGradeDay } from '../src/lib/curriculum/grade-display.ts'
import { fieldsOf, type EditableContent } from '../src/lib/curriculum/lesson-edit-model.ts'
import { saveLessonScoped, saveNotes } from '../src/lib/cookbook/server.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')

async function setup() {
  mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-05T13:00:00Z') })
  const db = await freshDb()
  const [tr] = await db.query("select id from app_users where username='demo.teacher'")
  const teacher = { id: tr.id, role: 'teacher' } as SessionUser
  const { id } = await db.tx(q => previewImport(q, teacher, 'Fixture.xlsx', buildFixtureWorkbook()))
  const r = await db.tx(q => applyImport(q, teacher, { importId: id, quarter: { name: 'Fixture Quarter', ...QUARTER }, grades: ['6th', '7th', '8th'], rows: {}, retire: [] }))
  const classes = await db.query<{ id: string; campaign_grade: string }>('select id::text, campaign_grade from classrooms where teacher_id=$1', [teacher.id])
  for (const c of classes) await db.tx(q => createPlan(q, teacher, c.id, r.quarterId))
  await db.query("update seasons set starts_on='2027-01-04', ends_on='2027-03-12' where status='active'")
  const eighth = classes.find(c => c.campaign_grade === '8th')!.id
  const items = await gradeItems(db, teacher.id, '8th')
  return { db, teacher, eighth, items }
}
const lock = (db: Awaited<ReturnType<typeof setup>>['db'], teacher: SessionUser, itemId: string, version: number, custom: unknown = null, openingMode?: string) =>
  db.tx(q => lockGradeDay(q, teacher, { grade: '8th', date: '2027-01-05', itemId, version, custom, ...(openingMode ? { openingMode } : {}) }))
const published = async (db: Awaited<ReturnType<typeof setup>>['db'], id: string) => (await db.query('select published from classroom_lessons where classroom_id=$1', [id]))[0].published

test('today only: lock with edited fields on the same lesson; curriculum, quarter and template unchanged', async () => {
  const { db, teacher, eighth, items } = await setup()
  try {
    const it = items[0], before = await db.query('select content, version from curriculum_items where id=$1', [it.id])
    const f = { ...fieldsOf(it.content as unknown as EditableContent), objective: 'Fictional today-only objective' }
    await lock(db, teacher, it.id, it.version, { ...f, announcements: '' }, String(it.content.openingMode))
    const p = await published(db, eighth)
    assert.equal(p.objectives, 'Fictional today-only objective')
    assert.deepEqual(await db.query('select content, version from curriculum_items where id=$1', [it.id]), before)
    const [e] = await db.query("select published_at from pacing_entries where classroom_id=$1 and item_id=$2", [eighth, it.id])
    assert.ok(e.published_at, 'the pacing entry is recorded as published (same lesson identity)')
  } finally { await db.close(); mock.timers.reset() }
})

test('current quarter: save then lock publishes this quarter’s version; master unchanged', async () => {
  const { db, teacher, eighth, items } = await setup()
  try {
    const it = items[0]
    await db.tx(q => saveLessonScoped(q, teacher, { itemId: it.id, scope: 'quarter', fields: { ...fieldsOf(it.content as unknown as EditableContent), objective: 'Fictional quarter objective' }, version: 0 }))
    await lock(db, teacher, it.id, it.version)
    assert.equal((await published(db, eighth)).objectives, 'Fictional quarter objective')
    const [m] = await db.query('select version from curriculum_items where id=$1', [it.id])
    assert.equal(m.version, it.version)
  } finally { await db.close(); mock.timers.reset() }
})

test('permanent: save then lock with the new version; a stale version is refused; notes never published', async () => {
  const { db, teacher, eighth, items } = await setup()
  try {
    const it = items[0]
    await db.tx(q => saveNotes(q, teacher, { key: it.key, notes: { reminders: 'FICTIONAL-MORNING-NOTE' }, version: 0 }))
    const s = await db.tx(q => saveLessonScoped(q, teacher, { itemId: it.id, scope: 'permanent', fields: { ...fieldsOf(it.content as unknown as EditableContent), objective: 'Fictional permanent objective' }, version: it.version }))
    await assert.rejects(lock(db, teacher, it.id, it.version), /Lesson changed/)
    await lock(db, teacher, it.id, (s as { version: number }).version)
    const p = await published(db, eighth)
    assert.equal(p.objectives, 'Fictional permanent objective')
    assert.ok(!JSON.stringify(p).includes('FICTIONAL-MORNING-NOTE'))
    const [bs] = await db.query("select snapshot from bell_sessions where classroom_id=$1 and instructional_date='2027-01-05'", [eighth])
    assert.ok(bs && !JSON.stringify(bs.snapshot).includes('FICTIONAL-MORNING-NOTE'), 'Bell Work snapshot has no private notes')
  } finally { await db.close(); mock.timers.reset() }
})

test('Morning Setup UI: notes at the top of the grade card, explicit scope choice, quarter choice', () => {
  const c = src('src/app/teacher/display/center.tsx')
  assert.ok(c.indexOf('<MorningNotes') < c.indexOf('Instructional day<select'), 'notes render above the lesson selector')
  assert.match(c, /Save these edits as/)
  assert.match(c, /Choose whether this quarter’s version should follow the permanent change/)
  assert.match(src('src/app/teacher/display/morning-notes.tsx'), /never shown on the projector/)
})
