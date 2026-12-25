// One press of Project Help can reach the site twice (a lost reply, a double tap). It must count once and never look like
// a failure. With TEST_DATABASE_URL the two copies really run at the same moment on separate connections.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { freshDb } from './helpers.ts'
import { recordHelp } from '../src/lib/game/help.ts'

test('the same Project Help press arriving several times at once is saved once and every copy succeeds', async () => {
  const db = await freshDb()
  try {
    const [t] = await db.query<{ id: string }>("select id from app_users where role='teacher' limit 1")
    const [s] = await db.query<{ id: string }>('select user_id as id from students order by user_id limit 1')
    const [o] = await db.query<{ id: string }>("select id from objectives where category='Project' limit 1")
    const used = async () => (await db.query<{ n: number }>('select count(*)::int as n from project_help where student_id=$1', [s.id]))[0].n
    const audits = async () => (await db.query<{ n: number }>("select count(*)::int as n from audit_log where action='help.record'"))[0].n
    const [before, auditBefore] = [await used(), await audits()]
    for (let round = 1; round <= 5; round++) {
      const request = randomUUID()
      const got = await Promise.all(Array.from({ length: 4 }, () => db.tx(q => recordHelp(q, s.id, o.id, t.id, request))))
      assert.equal(got.filter(r => !r.duplicate).length, 1, 'one copy is the real one')
      assert.equal(new Set(got.map(r => r.id)).size, 1, 'every copy names the saved entry, so Undo works from any of them')
      assert.equal(await used(), before + round)
    }
    assert.equal(await audits(), auditBefore + 5, 'the record of changes shows each press once')
    await Promise.all([1, 2].map(() => db.tx(q => recordHelp(q, s.id, o.id, t.id, null))))
    assert.equal(await used(), before + 7, 'separate presses still count separately')
  } finally { await db.close() }
})
