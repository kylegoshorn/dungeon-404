/**
 * Classroom Acceptance Regression Suite — Student iPad Core & Safety (IPAD-01..IPAD-14, IPAD-18)
 * Base commit: f627162 (branch: feature/classroom-acceptance-tests)
 *
 * Scope: Automated tests verifiable against current f627162 code (sign-in lockouts, P1-E demo
 * passcode accounting, draft persistence/sign-out cleanup, H.A.L.L. typing/CFU holds,
 * rankings opt-out, and cross-student isolation).
 *
 * Pending upcoming Prompt A / physical iPad tests (IPAD-03, IPAD-04, IPAD-10..IPAD-13 hardware
 * layout checks, IPAD-15 48x48px + VoiceOver + Reduce Motion, IPAD-16 check-in crash guard,
 * IPAD-17 post-close draft visibility) live in `tests/classroom-acceptance-upcoming.test.ts`.
 */
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { emptyDb, freshDb } from './helpers.ts'
import { studentSignInName, attemptStudentPin } from '../src/lib/security/student-sign-in.ts'
import { studentBucket } from '../src/lib/security/accounts.ts'
import { hashSecret } from '../src/lib/seed.ts'
import { submitWithDraft, clearBellDrafts, clearSubmittedDraft } from '../src/lib/bell-work/draft.ts'
import { submitBell } from '../src/lib/bell-work/server.ts'
import { studentBoard } from '../src/lib/recognition/leaderboards.ts'
import { setRecognitionPrefs } from '../src/lib/recognition/hall.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('IPAD-01 / IPAD-18: Sign-in normalization, P1-E demo passcode lockout, same-name isolation & network limits', async () => {
  assert.deepEqual(studentSignInName('  Jordan ', 'k.'), { first: 'jordan', initial: 'k' })
  assert.throws(() => studentSignInName('Jordan', 'Keller'))

  const db = await emptyDb()
  try {
    await db.exec('create table login_attempts(bucket text not null, attempted_at timestamptz not null default now())')
    const demo = { id: 'demo-1', crawler_name: 'FictionalDemo1', password_hash: hashSecret('482915'), is_demo: true }
    const sameName = { id: 'demo-2', crawler_name: 'FictionalDemo2', password_hash: hashSecret('673824'), is_demo: true }
    const net = 'student:fictional-school-net'
    const count = async (b: string) => (await db.query<{ n: number }>('select count(*)::int as n from login_attempts where bucket=$1', [b]))[0].n

    // 8 wrong demo passcodes lock matched demo account & network, never charging other same-name student
    for (let i = 0; i < 8; i++) {
      const res = await attemptStudentPin(db, [demo, sameName], '482915', net, undefined, () => false)
      assert.deepEqual(res, { status: 'invalid', reason: 'confirm' })
    }
    assert.equal(await count(studentBucket(demo.crawler_name)), 8)
    assert.equal(await count(net), 8)
    assert.equal(await count(studentBucket(sameName.crawler_name)), 0)

    // Correct credentials cannot bypass lockout
    assert.equal((await attemptStudentPin(db, [demo, sameName], '482915', net, undefined, () => true)).status, 'locked')

    // Oversized collision group (>12 -> empty candidates) still increments network bucket
    assert.equal((await attemptStudentPin(db, [], '111111', 'student:oversized-net')).status, 'invalid')
    assert.equal(await count('student:oversized-net'), 1)
  } finally {
    await db.close()
  }
})

test('IPAD-02 / IPAD-09: Today places Bell Work then Live Checkpoint above character stage and holds H.A.L.L.', () => {
  const crawlerPage = readFileSync(new URL('../src/app/crawler/page.tsx', import.meta.url), 'utf8')
  const bwIdx = crawlerPage.indexOf('<BellWork')
  const cfuIdx = crawlerPage.indexOf('<LiveCheckpoint')
  const stageIdx = crawlerPage.indexOf('className="cx-stage"')
  assert.ok(bwIdx > 0 && cfuIdx > bwIdx && stageIdx > cfuIdx)

  const bellWorkSrc = readFileSync(new URL('../src/components/bell-work.tsx', import.meta.url), 'utf8')
  assert.match(bellWorkSrc, /hall\.hold\('bell-work-typing',true\)/)
  assert.match(bellWorkSrc, /hall\.hold\('bell-work-typing',false\)/)

  const cfuSrc = readFileSync(new URL('../src/components/live-checkpoint.tsx', import.meta.url), 'utf8')
  assert.match(cfuSrc, /hall\.hold\('cfu-answering'/)
})

test('IPAD-05 / IPAD-06 / IPAD-07: Draft autosave, offline retry preservation, concurrent edit retention & sign-out wipe', async () => {
  // Offline/network drop preserves draft; retry succeeds and clears draft
  let draft: string | null = 'Fictional student draft answer'
  const clear = () => { draft = null }
  const offline = await submitWithDraft(async () => { throw new Error('Network offline') }, clear)
  assert.equal(offline, null)
  assert.equal(draft, 'Fictional student draft answer')

  const retry = await submitWithDraft(async () => ({ ok: true }), clear)
  assert.equal(retry?.ok, true)
  assert.equal(draft, null)

  // Newer edits typed during in-flight submit are NOT erased by stale confirmation
  let liveStorage: string | null = 'Updated sentence typed during submit'
  const storageStub = { getItem: () => liveStorage, removeItem: () => { liveStorage = null } }
  clearSubmittedDraft(storageStub, 'd404:bell-draft:s1:sess1', 'Older submitted text')
  assert.equal(liveStorage, 'Updated sentence typed during submit')
  clearSubmittedDraft(storageStub, 'd404:bell-draft:s1:sess1', 'Updated sentence typed during submit')
  assert.equal(liveStorage, null)

  // Sign-out wipes all Bell Work drafts without touching unrelated storage keys
  const map = new Map([
    ['d404:bell-draft:s1:sess1', 'draft A'],
    ['d404:bell-draft:s2:sess2', 'draft B'],
    ['d404:other-pref', 'keep'],
  ])
  clearBellDrafts({
    get length() { return map.size },
    key(i: number) { return [...map.keys()][i] ?? null },
    removeItem(k: string) { map.delete(k) },
  })
  assert.deepEqual([...map], [['d404:other-pref', 'keep']])
})

test('IPAD-08 / IPAD-14 / IPAD-18: Cross-student Bell Work isolation and rankings privacy opt-out', async () => {
  const db = await freshDb()
  try {
    const [cls] = await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
    const [otherCls] = await db.query("select * from classrooms where id<>$1 limit 1", [cls.id])
    const [season] = await db.query("select id from seasons where status='active'")
    const [session] = await db.query(
      `insert into bell_sessions(classroom_id,season_id,instructional_date,snapshot,opens_at,deadline,closes_at,created_by)
       values($1,$2,'2026-12-14','{"body":{"bellWork":"Fictional prompt"}}',now()-interval '10 minutes',now()+interval '5 minutes',now()+interval '30 minutes',$3) returning *`,
      [cls.id, season.id, cls.teacher_id],
    )
    await db.query(
      `insert into bell_roster(session_id,student_id,classroom_id,deadline,closes_at)
       select $1,user_id,classroom_id,now()+interval '5 minutes',now()+interval '30 minutes' from students where classroom_id=$2`,
      [session.id, cls.id],
    )

    // Cross-classroom student cannot submit into another class's Bell Work session
    const [outsider] = await db.query<{ user_id: string }>('select user_id from students where classroom_id=$1 limit 1', [otherCls.id])
    await assert.rejects(() => db.tx(q => submitBell(q, { id: outsider.user_id, role: 'student' } as SessionUser, session.id, 'Unauthorized', 0)))

    // Rankings opt-out hides opted-out student from studentBoard
    const [optOut, shown] = await db.query<{ user_id: string; crawler_name: string }>('select user_id, crawler_name from students where classroom_id=$1 limit 2', [cls.id])
    await db.query('update students set xp=750 where user_id=$1', [optOut.user_id])
    await db.query('update students set xp=700 where user_id=$1', [shown.user_id])
    await db.tx(q => setRecognitionPrefs(q, { id: optOut.user_id, role: 'student' } as SessionUser, optOut.user_id, { hide_from_boards: true }))

    const board = await studentBoard(db, cls.id, { limit: 10 })
    assert.ok(board.some(r => r.tag === shown.crawler_name))
    assert.ok(board.every(r => r.tag !== optOut.crawler_name))
  } finally {
    await db.close()
  }
})
