// The rehearsal clock: what each button does, that it never rewrites student work, and that production cannot have it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { rehearsalClock, moveRehearsalClock, schoolInstant } from '../src/lib/rehearsal/clock.ts'
import { freshDb } from './helpers.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const ok = { DEMO_MODE: 'true', LOCAL_PGLITE_DIR: '/tmp/x', FAKE_NOW: '2027-01-05T14:00:00Z' }
const g = globalThis as { __d404RehearsalClock?: unknown }
function install(at: number) {
  let now = at, paused = false, epoch = 1
  g.__d404RehearsalClock = { read: () => ({ now, paused, epoch }), set: (ms: number) => { now = ms; epoch++ }, pause: () => { paused = true; epoch++ }, resume: () => { paused = false; epoch++ } }
}

test('the clock control cannot exist in production, even if the object were present', () => {
  try {
    delete g.__d404RehearsalClock
    assert.equal(rehearsalClock(ok), null, 'nothing installed')
    install(0)
    assert.ok(rehearsalClock(ok))
    for (const bad of [{ DATABASE_URL: 'postgres://x' }, { VERCEL: '1' }, { VERCEL_ENV: 'preview' }, { VERCEL_URL: 'x.vercel.app' }, { DEMO_MODE: undefined }, { DEMO_MODE: 'false' }, { LOCAL_PGLITE_DIR: undefined }, { FAKE_NOW: undefined }])
      assert.equal(rehearsalClock({ ...ok, ...bad }), null, JSON.stringify(bad))
  } finally { delete g.__d404RehearsalClock }
  // Nothing in the application installs it: only the preload script does, and no application file imports that script.
  const walk = (d: string): string[] => readdirSync(d).flatMap(f => statSync(d + '/' + f).isDirectory() ? walk(d + '/' + f) : /\.(ts|tsx|js|mjs)$/.test(f) ? [d + '/' + f] : [])
  for (const f of [...walk('src'), 'next.config.ts'].filter(f => { try { return statSync(f) } catch { return false } })) {
    const s = readFileSync(f, 'utf8')
    assert.ok(!/__d404RehearsalClock\s*=[^=>]/.test(s), f + ' must not install the clock')
    assert.ok(!/(import|require)[^\n]*clock-shift/.test(s), f + ' must not import the preload')
  }
  for (const env of [{ DATABASE_URL: 'postgres://x', DEMO_MODE: 'true' }, { VERCEL: '1', DEMO_MODE: 'true' }, { DEMO_MODE: 'false' }]) {
    const r = spawnSync(process.execPath, ['--import', './scripts/qa/clock-shift.mjs', '-e', '1'], { env: { PATH: process.env.PATH!, FAKE_NOW: ok.FAKE_NOW, ...env } as never })
    assert.notEqual(r.status, 0, 'the preload refuses ' + JSON.stringify(env))
  }
})

test('the preload moves, pauses and resumes the server clock', () => {
  const code = `const c=globalThis.__d404RehearsalClock,o=[Date.now()],e0=c.read().epoch;c.set(Date.parse('2027-01-05T16:29:00Z'));o.push(Date.now(),new Date().getTime());c.pause();const f=Date.now();const t=performance.now();while(performance.now()-t<40);o.push(f,Date.now());c.set(5000);o.push(Date.now());c.resume();const u=performance.now();while(performance.now()-u<40);o.push(Date.now());console.log(JSON.stringify([o,c.read().epoch-e0,new Date(7).getTime()]))`
  const r = spawnSync(process.execPath, ['--import', './scripts/qa/clock-shift.mjs', '-e', code], { env: { PATH: process.env.PATH!, FAKE_NOW: ok.FAKE_NOW, DEMO_MODE: 'true' } as never, encoding: 'utf8' })
  const [o, epoch, seven] = JSON.parse(r.stdout), at = Date.parse('2027-01-05T16:29:00Z')
  assert.ok(Math.abs(o[0] - Date.parse(ok.FAKE_NOW)) < 5000); assert.ok(o[1] - at < 2000 && o[2] >= o[1])
  assert.equal(o[3], o[4], 'paused time stands still'); assert.equal(o[5], 5000, 'and can still be set'); assert.ok(o[6] >= 5035 && o[6] < 7000, 'and runs on from there')
  assert.equal(epoch, 4); assert.equal(seven, 7)
})

test('school times convert correctly in winter and summer', () => {
  assert.equal(new Date(schoolInstant('2027-01-05', '11:30')).toISOString(), '2027-01-05T16:30:00.000Z')
  assert.equal(new Date(schoolInstant('2027-05-05', '11:30')).toISOString(), '2027-05-05T15:30:00.000Z')
  for (const [d, t] of [['2027-02-30', '10:00'], ['2027-01-05', '25:00'], ['x', '10:00']]) assert.throws(() => schoolInstant(d, t))
})

test('each button lands on the right moment, keeps sign-ins, and is staff-only', async () => {
  const db = await freshDb()
  try {
    install(Date.now())
    const [t] = await db.query<{ id: string }>("select id from app_users where username='demo.teacher'"), teacher = { id: t.id, role: 'teacher' } as SessionUser
    const [c7] = await db.query<{ id: string; period: number }>("select id,period from classrooms where campaign_grade='7th' and teacher_id=$1 order by period limit 1", [t.id])
    if (db.kind !== 'pglite') { await assert.rejects(moveRehearsalClock(db, teacher, { op: 'pause' }, ok), /only in the local/); return }
    const { bellPreview, classSchedule } = await import('../src/lib/bell-work/school-day.ts')
    const w = bellPreview(await classSchedule(db, { id: c7.id, campaign_grade: '7th', period: c7.period } as never), '2027-01-05')
    assert.ok(w.ok); if (!w.ok) return
    const go = async (moment: string) => (await moveRehearsalClock(db, teacher, { op: 'moment', classroomId: c7.id, date: '2027-01-05', moment } as never, ok)).now
    const [st] = await db.query<{ user_id: string }>('select user_id from students limit 1')
    await db.query("insert into sessions(user_id,token_hash,expires_at) values ($1,'live',now()+interval '1 hour'),($1,'ended',now()-interval '1 hour')", [st.user_id])
    const min = 60_000
    assert.equal(await go('before-open'), Date.parse(w.opensAt) - 5 * min)
    assert.equal(await go('before-class'), Date.parse(w.bell) - 10 * min)
    assert.equal(await go('class-start'), Date.parse(w.bell))
    assert.equal(await go('after-cutoff'), Date.parse(w.deadline) + min)
    assert.equal(await go('class-end'), Date.parse(w.closesAt))
    assert.equal((await moveRehearsalClock(db, teacher, { op: 'advance', minutes: 5 }, ok)).now, Date.parse(w.closesAt) + 5 * min)
    const s = await db.query<{ token_hash: string; live: boolean }>("select token_hash, expires_at >= $1::timestamptz as live from sessions where token_hash in ('live','ended') order by 1", [new Date(Date.parse(w.closesAt)).toISOString()])
    assert.deepEqual(s, [{ token_hash: 'ended', live: false }, { token_hash: 'live', live: true }], 'an ended sign-in is never revived')
    for (const bad of [{ op: 'advance', minutes: -5 }, { op: 'advance', minutes: 0.5 }, { op: 'moment', classroomId: c7.id, date: '2027-01-09', moment: 'class-start' }, { op: 'moment', classroomId: c7.id, date: '2027-01-05', moment: 'toString' }, { op: 'time', date: '2031-01-01', time: '10:00' }, { op: 'nope' }])
      await assert.rejects(moveRehearsalClock(db, teacher, bad as never, ok), (e: Error) => e instanceof Error, JSON.stringify(bad))
    await assert.rejects(moveRehearsalClock(db, { id: st.user_id, role: 'student' } as SessionUser, { op: 'advance', minutes: 5 }, ok), /Staff/)
    await assert.rejects(moveRehearsalClock(db, teacher, { op: 'pause' }, { ...ok, VERCEL: '1' }), /only in the local/)
  } finally { delete g.__d404RehearsalClock; await db.close() }
})

test('every clock the projector and students see counts from the server, not from the device', () => {
  const src = (p: string) => readFileSync('src/' + p, 'utf8')
  const controls = src('app/display/lesson/controls.tsx')
  assert.ok(!/new Date\(\)|Date\.now\(\)/.test(controls)); assert.match(controls, /schoolClock\(serverNow\)/)
  assert.match(src('app/display/lesson/page.tsx'), /<ProjectorClock serverNow=/)
  for (const f of ['app/display/lesson/mission-clock.tsx', 'components/bell-countdown.tsx', 'app/teacher/cfu/countdown.tsx']) assert.ok(!/Date\.now\(\)|new Date\(\)/.test(src(f)), f)
  assert.match(src('app/api/rehearsal/clock/route.ts'), /status: 404/)
})

test('the fixed projector layout outranks the older compact rules in any stylesheet order', () => {
  const css = readFileSync('src/app/display/lesson/classic.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const weak = [...css.matchAll(/([^{}]+)\{/g)].flatMap(m => m[1].split(',')).map(s => s.trim()).filter(s => s.includes('.fixed-layout') && !s.startsWith('.mission-fit-board.fixed-layout'))
  assert.deepEqual(weak, [], 'a rule that ties with mission.css can lose to it, which hid the crawler roster')
  assert.match(css, /\.mission-fit-board \*\{transition:none!important\}/)
})
