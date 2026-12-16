import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb } from './helpers.ts'
import type { SessionUser } from '../src/lib/auth.ts'
import { pacingSetup } from '../src/lib/curriculum/setup.ts'

test('pacing onboarding: a teacher with no pacing guide is asked to upload one; nothing is written', async () => {
  const db = await freshDb()
  const [t] = await db.query<{ id: string }>("select id from app_users where role = 'teacher' and is_demo order by username limit 1")
  const user = { id: t.id, role: 'teacher', username: 'x', displayName: 'T', isDemo: true } as SessionUser
  const classes = (await db.query<{ id: string }>('select id from classrooms where teacher_id = $1', [t.id])).map(c => c.id)
  const before = await db.query('select count(*)::int as n from curriculum_imports')
  const s = await pacingSetup(db, user, classes)
  assert.deepEqual(s, { available: true, uploaded: false, applied: false, planned: 0, classes: classes.length, complete: false })
  assert.deepEqual(await db.query('select count(*)::int as n from curriculum_imports'), before, 'read-only')
  await db.close()
})
