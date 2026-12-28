// Reproduces the four findings of the independent Sprint 1 acceptance. The same file runs against the rejected checkpoint and against
// the corrected one, so the two results can be compared line by line. It is a reconstruction from the written findings: the reviewer's
// own scripts were not available. Fictional students, a throwaway PostgreSQL 17, the real clock.
//
//   D404_ROOT=/path/to/a/checkout TEST_DATABASE_URL=postgres://… node --experimental-strip-types --no-warnings scripts/qa/sprint-1-diagnostics/diagnose.ts [bell|quarter|checks|typing …]
//
// Every line says what was expected and what was measured. DEFECT means the expectation was not met. Exit code 1 when there is any.
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = path.resolve(process.env.D404_ROOT ?? '.'), load = (f: string) => import(pathToFileURL(path.join(ROOT, f)).href)
if (!process.env.TEST_DATABASE_URL) throw Error('Set TEST_DATABASE_URL to a throwaway PostgreSQL 17.')
process.chdir(ROOT); process.env.DB_POOL_MAX ??= '30'
const { world, START, END, WEEKS } = await load('tests/helpers-achievements.ts'), { SWITCHES } = await load('src/lib/achievements/texts.ts')
const catchUpModule = await load('src/lib/achievements/catch-up.ts'), engine = await load('src/lib/achievements/engine.ts'), control = await load('src/lib/achievements/control.ts'), evidence = await load('src/lib/achievements/evidence.ts')
const { submitBell } = await load('src/lib/bell-work/server.ts'), { attendanceAction } = await load('src/lib/bell-work/attendance.ts'), { saveCalendarRecord } = await load('src/lib/season/calendar-write.ts')
const { schoolDate, generateWeeks } = await load('src/lib/season/calendar.ts'), { addDays } = await load('src/lib/calendar/academic-model.ts')
const { catchUp } = catchUpModule

type W = any // eslint-disable-line @typescript-eslint/no-explicit-any
let defects = 0
const line = (id: string, expected: string, measured: string, ok: boolean) => { if (!ok) defects++; console.log(`${ok ? 'ok    ' : 'DEFECT'} ${id.padEnd(3)} expected: ${expected} | measured: ${measured}`) }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`
const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString(), today = schoolDate(new Date())
const waitingForLock = async (w: W) => { for (let i = 0; i < 300; i++) { const [r] = await w.db.query("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"); if (r.n) return true; await sleep(10) } return false }

/** One grade 8 class whose students all earned a badge already. The quarter runs right now; no class has a period today. */
async function classroom(size = 3): Promise<W> {
  const w = await world('8th', size)
  await w.db.query('update classrooms set active = false where id <> $1', [w.room])
  await w.db.query('delete from season_calendars where season_id = $1', [w.season])
  await w.db.query('update seasons set created_at = $2, starts_on = $3, ends_on = $4 where id = $1', [w.season, minutes(-30 * 1440), addDays(today, -30), addDays(today, 30)])
  await w.db.query('insert into classroom_schedules(classroom_id, config, updated_by) values ($1,$2::jsonb,$3)', [w.room, JSON.stringify({ types: { standard: { start: '09:00', end: '09:45' }, wednesday: { start: '09:00', end: '09:45' } }, defaultType: 'standard', wednesdayType: 'wednesday', overrides: {}, holidays: [today] }), w.teacher.id])
  await w.db.query(`update students set prefs = prefs || '{"onboarding":"done"}'::jsonb where user_id = any($1::uuid[])`, [w.students])
  await w.on(SWITCHES)
  return w
}
/** Bell Work of the class, opened by hand. Times in minutes from now. */
async function bell(w: W, opens: number, deadline: number, closes: number, date = today) {
  const [s] = await w.db.query(`insert into bell_sessions(classroom_id, season_id, instructional_date, snapshot, opens_at, deadline, closes_at, created_by) values ($1,$2,$3,'{"body":{}}',$4,$5,$6,$7) returning id`, [w.room, w.season, date, minutes(opens), minutes(deadline), minutes(closes), w.teacher.id])
  for (const id of w.students) await w.db.query('insert into bell_roster(session_id, student_id, classroom_id, deadline, closes_at) values ($1,$2,$3,$4,$5)', [s.id, id, w.room, minutes(deadline), minutes(closes)])
  return s.id as string
}
/** The teacher opens the prepared Bell Work right now. */
const openNow = (w: W, id: string) => w.db.query('update bell_sessions set opens_at = clock_timestamp() where id = $1', [id])
const badges = async (w: W) => (await w.db.query("select count(*)::int as n from achievements_earned where student_id = any($1::uuid[]) and awarded_by is null and achievement_id = 'ach-tutorial-wasnt-optional'", [w.students]))[0].n as number
/** Keeps a row locked, like a teacher whose own change is still being saved. */
function hold(w: W, sql: string, params: unknown[] = []) { let free!: () => void, on!: () => void; const locked = new Promise<void>(r => { on = r }), released = new Promise<void>(r => { free = r }); const done = w.db.tx(async (q: W) => { await q.query(sql, params); on(); await released }); return { locked, free: () => { free(); return done } } }

const parts: Record<string, () => Promise<void>> = {
  async bell() {
    await Promise.all([
      (async () => { // B1
        const w = await classroom(), first = [...w.students].sort()[0], s = await bell(w, 60, 70, 100), lock = hold(w, 'select 1 from students where user_id = $1 for update', [first]); await lock.locked
        const run = catchUp(w.db); await Promise.race([waitingForLock(w), run]); await openNow(w, s); await sleep(1500); const before = await badges(w); await lock.free(); const r = await run
        line('B1', 'evaluation that began before Bell Work opened awards nobody after the opening', `${await badges(w) - before} students awarded while Bell Work was open (${JSON.stringify(r && { awarded: r.awarded, left: r.left })})`, await badges(w) === before); await w.close()
      })(),
      (async () => { // B2, B3
        const w = await classroom(1), [a] = w.students, s = await bell(w, 60, 70, 100), lock = hold(w, 'select 1 from settings where id = 1 for update'); await lock.locked
        const began = Date.now(), run = catchUp(w.db).then((r: W) => ({ r, took: Date.now() - began })); await Promise.race([waitingForLock(w), run]); await openNow(w, s)
        const sent = Date.now(), answer = w.db.tx((q: W) => submitBell(q, { id: a, role: 'student' }, s, 'Fictional answer', 0)).then(() => Date.now() - sent)
        await sleep(6700); await lock.free(); const waited = await answer, { took } = await run
        line('B2', 'a Bell Work answer waits less than 2 s for achievement automation', `the answer waited ${secs(waited)}`, waited < 2000)
        line('B3', 'an evaluation ends within its budget of 6 s, also while others hold locks', `the evaluation took ${secs(took)}`, took <= 6000); await w.close()
      })(),
      ...([
        ['B4', 'ordinary late window', async (w: W) => { await bell(w, -20, -10, 30) }],
        ['B5', 'individually approved longer window', async (w: W) => { const s = await bell(w, -40, -30, -10); await w.db.tx((q: W) => attendanceAction(q, w.teacher, { sessionId: s, ids: [w.students[0]], kind: 'timing', note: 'Fictional', deadline: minutes(1), closesAt: minutes(5) })) }],
        ['B6', 'makeup session of an earlier day', async (w: W) => { const s = await bell(w, -1480, -1470, -1440, addDays(today, -1)); await w.db.tx((q: W) => attendanceAction(q, w.teacher, { sessionId: s, ids: [w.students[0]], kind: 'makeup', note: 'Fictional', deadline: minutes(1), closesAt: minutes(5) })) }],
        ['B7', 'revision of an answer already sent in, after the deadline', async (w: W) => { const s = await bell(w, -20, 1, 30); await w.db.tx((q: W) => submitBell(q, { id: w.students[0], role: 'student' }, s, 'Fictional answer', 0)); await w.db.query("update bell_sessions set deadline = now() - interval '10 minutes' where id = $1", [s]); await w.db.query("update bell_roster set deadline = now() - interval '10 minutes' where session_id = $1", [s]) }],
      ] as const).map(async ([id, name, prepare]) => {
        const w = await classroom(); await prepare(w); const before = await badges(w), r = await catchUp(w.db), n = await badges(w) - before
        line(id, `no evaluation during the ${name}`, r ? `evaluation ran, ${n} students awarded` : 'no evaluation', !r && !n)
        await w.db.query("update bell_sessions set opens_at = opens_at - interval '2 days', deadline = deadline - interval '2 days', closes_at = closes_at - interval '2 days'"); await w.db.query("update bell_roster set deadline = deadline - interval '2 days', closes_at = closes_at - interval '2 days'")
        await catchUp(w.db); await catchUp(w.db); line(`${id}b`, 'after the window an ordinary visit finishes the work, once for each student', `${await badges(w)} of ${w.students.length} students have the badge`, await badges(w) === w.students.length); await w.close()
      }),
      (async () => { // B8
        const w = await classroom(4)
        for (let i = 0; i < 9; i++) await w.db.query("insert into classrooms(name, grade, period, campaign_grade, teacher_id) values ($1,'8th',$2,'8th',$3)", [`Fictional class ${i}`, String(i + 1), w.teacher.id])
        await w.db.query('insert into classroom_schedules(classroom_id, config, updated_by) select c.id, s.config, s.updated_by from classrooms c cross join classroom_schedules s where c.active and s.classroom_id = $1 and c.id <> $1', [w.room])
        const all = await Promise.all(Array.from({ length: 10 }, () => catchUp(w.db)))
        line('B8', 'ten visits at the same moment start one evaluation', `${all.filter(Boolean).length} evaluations ran at the same time`, all.filter(Boolean).length === 1); await w.close()
      })(),
    ])
  },
  async quarter() {
    const w = await classroom(1), opened = async () => { const [r] = await w.db.query("select (select count(*) from content where id like 'ach-ch-%')::int as badges, (select count(*) from content where id like 'title-ch-%')::int as titles, config->'achievements'->'opened' as opened from settings where id = 1"); return r }
    try {
      await w.db.tx((q: W) => control.approveNextQuarter(q, w.admin)); await catchUp(w.db)
      line('Q1', 'an ordinary visit after the approval starts nothing', `${(await opened()).badges} quarterly badges started`, (await opened()).badges === 0)
      // The teacher corrects the dates of the quarter that is already running.
      const [s] = await w.db.query('select name, starts_on::text as start, ends_on::text as end from seasons where id = $1', [w.season]), start = addDays(today, 7 - (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7), end = addDays(start, 80)
      const info = { name: s.name, start, end }, config = { holidays: [], weeks: generateWeeks(start, []), paused: false, override: null, floorOverrides: {}, bossOverrides: {} }
      await w.db.tx((q: W) => saveCalendarRecord(q, w.admin, '8th', config, info, { calendar: null, info: { name: s.name, start: s.start, end: s.end } }))
      const visit = await catchUp(w.db), now = await opened()
      line('Q2', 'editing the dates of the running quarter starts no quarterly badges', `${now.badges} quarterly badges and ${now.titles} titles started in the running quarter${visit ? '' : ' (no evaluation)'}`, now.badges === 0 && now.titles === 0)
      const next = await w.quarter('Quarter 4: Fictional', addDays(end, 3), addDays(end, 70)); await catchUp(w.db); const after = await opened()
      line('Q3', 'the approved next quarter gets its ten badges', JSON.stringify(after.opened?.map((o: W) => (o.id === next ? 'next quarter' : 'WRONG quarter'))), after.opened?.length === 1 && after.opened[0].id === next)
    } finally { await w.close() }
  },
  async checks() {
    const w = await world('8th', 4)
    try {
      await w.on(SWITCHES); const season = (await evidence.readSeasons(w.db)).find((s: W) => s.id === w.season)
      await w.db.tx(async (q: W) => { await engine.createQuarterRows(q, season); const a = await engine.lockedSettings(q, 'update'); await engine.writeSettings(q, { ...a, opened: [{ id: w.season, at: new Date().toISOString() }] }) })
      const [a, ...away] = w.students, day = WEEKS[0][0]; await w.check(day, { [a]: 3, ...Object.fromEntries(away.map((s: string) => [s, null])) }); await w.attend(day, Object.fromEntries(away.map((s: string) => [s, 'absent'])))
      const c = await w.context(day), e = (await evidence.readEvidence(w.db, c.quarter, c.room)).get(a), p = engine.progressOf(c, e), have = (k: string) => p.find((x: W) => x.id.endsWith(k)).have
      line('C1', 'three correct answers count although three classmates are absent', `${have('-good-answer')} of 3 correct answers and ${have('-systems-check')} of 1 lesson check counted`, have('-good-answer') === 3 && have('-systems-check') === 1)
      await w.run(day); line('C2', 'the student gets Systems Check', JSON.stringify(await w.earned(a)), (await w.earned(a)).includes('ch-systems-check'))
    } finally { await w.close() }
  },
  async typing() {
    const w = await world('6th', 1)
    try {
      await w.on(SWITCHES); const [a] = w.students
      // Weeks 1 to 4 on the Objectives page, weeks 5 and 6 with the weekly confirmation.
      for (let i = 1; i <= 4; i++) { const [o] = await w.db.query("insert into objectives(season_id, grade, floor_number, title, category, due_on) values ($1,'6th',$2,'Fictional typing','Typing practice',$3) returning id", [w.season, i, WEEKS[i - 1].at(-1)]); await w.db.query("insert into objective_progress(objective_id, student_id, status, verified_by, verified_at) values ($1,$2,'complete',$3,$4)", [o.id, a, w.teacher.id, `${WEEKS[i - 1].at(-1)}T15:00:00Z`]) }
      await w.typing(5, [a]); await w.typing(6, [a])
      const count = async (day: string, season: string) => { const c = await w.context(day, season); return (await evidence.readEvidence(w.db, c.quarter, c.room)).get(a).lifetime.typing as number }
      const before = await count(END, w.season), next = await w.quarter('Quarter 4: Fictional', addDays(END, 5), addDays(END, 70), false), after = await count(addDays(END, 6), next)
      line('T1', 'six finished typing weeks stay six in the next quarter', `${before} weeks before, ${after} weeks after the new quarter began`, before === 6 && after === 6)
      const r = await w.run(addDays(END, 6), next); line('T2', 'Keyboard Gladiator (six weeks) is awarded', r ? JSON.stringify((await w.earned(a)).filter((x: string) => x.includes('gladiator'))) : '-', (await w.earned(a)).includes('ach-keyboard-gladiator'))
    } finally { await w.close() }
  },
}
const wanted = process.argv.slice(2); void START
for (const [name, run] of Object.entries(parts)) if (!wanted.length || wanted.includes(name)) { console.log(`# ${name}`); await run() }
console.log(`# ${defects} expectations not met`)
process.exit(defects ? 1 : 0)
