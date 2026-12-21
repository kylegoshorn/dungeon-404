// P2-H Part 5 benchmark: a fictional 150-student roster import while unrelated page reads and student sign-ins run.
// Diagnostics only: AUTH_BENCH=1 and TEST_DATABASE_URL (throwaway local PostgreSQL 16).
//   AUTH_BENCH=1 TEST_DATABASE_URL=… node --experimental-strip-types --test --test-concurrency=1 tests/roster-import-benchmark.test.ts
// Written to run unchanged on the pre-P2-H baseline (219d5bc: hashSecret inside the commit transaction) and on P2-H
// (prepareRosterPins before the transaction), so both are measured by the same code. Results: docs/benchmarks/.
import { test } from 'node:test'
import fs from 'node:fs/promises'
import crypto from 'node:crypto'
import { classDb, enroll, IMPL, pct } from './auth-harness.ts'
import * as roster from '../src/lib/intake/roster.ts'
import type { SessionUser } from '../src/lib/auth.ts'

const ON = process.env.AUTH_BENCH === '1' && !!process.env.TEST_DATABASE_URL
const skip = ON ? false : 'benchmark: set AUTH_BENCH=1 and TEST_DATABASE_URL'
const r = roster as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>
const P2H = typeof r.prepareRosterPins === 'function'
const REPS = 3, out: Record<string, unknown>[] = []

async function once() {
  const db = await classDb(5)                                    // production pool size
  try {
    const [cls] = await db.query<{ id: string; teacher_id: string }>("select id, teacher_id from classrooms where campaign_grade='8th' and period='1'")
    const teacher = { id: cls.teacher_id, role: 'teacher' } as SessionUser
    const signers = await enroll(db, 40)
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const csv = ['first_name,last_initial,grade,period,dungeon_id', ...Array.from({ length: 150 }, (_, i) => `Fict${letters[i % 26].toLowerCase()}${letters[Math.floor(i / 26)].toLowerCase()}ion,${letters[(i * 7) % 26]},8,1,`)].join('\r\n')
    const preview = await db.tx(q => roster.previewRoster(q, teacher, { fileName: 'fictional-150.csv', bytes: Buffer.from(csv) })) as { importId: string; plan: { rows: { status: string; line: number }[] } }
    const decisions: Record<string, 'create'> = {}
    for (const p of preview.plan.rows) if (p.status === 'ambiguous') decisions[String(p.line)] = 'create'

    // Background load: page-style reads every 10 ms, event-loop lag, and one student sign-in every 100 ms.
    const reads: number[] = [], signIns: number[] = [], statuses: string[] = []
    let running = true, stall = 0, last = performance.now()
    const lag = setInterval(() => { const now = performance.now(); stall = Math.max(stall, now - last - 5); last = now }, 5)
    const readLoop = (async () => { while (running) { const t = performance.now(); await db.query('select count(*) from students'); reads.push(performance.now() - t); await new Promise(x => setTimeout(x, 10)) } })()
    const signLoop = (async () => { let i = 0; while (running) { const s = signers[i++ % signers.length]; const t = performance.now(); const res = await IMPL.signIn(db, [s], s.pin, `student:fictional-roster-net-${i % 4}`); signIns.push(performance.now() - t); statuses.push(res.status); await new Promise(x => setTimeout(x, 100)) } })()

    // Measure the open transaction (what holds ROSTER_LOCK, row locks and a pooled connection).
    let txMs = 0
    const tx = db.tx.bind(db)
    const timedTx = <T>(fn: Parameters<typeof db.tx<T>>[0]) => tx(async q => { const t = performance.now(); try { return await fn(q) } finally { txMs = performance.now() - t } })
    const started = performance.now()
    let prepMs = 0
    if (P2H) {
      const t = performance.now()
      const pins = await r.prepareRosterPins(db, teacher, { importId: preview.importId, decisions })
      prepMs = performance.now() - t
      await timedTx(q => r.commitRoster(q, teacher, { importId: preview.importId, requestId: crypto.randomUUID(), decisions }, pins))
    } else {
      await timedTx(q => r.commitRoster(q, teacher, { importId: preview.importId, requestId: crypto.randomUUID(), decisions }))
    }
    const totalMs = performance.now() - started
    running = false; clearInterval(lag); await Promise.all([readLoop, signLoop])
    const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from app_users where username like 'Crawler%'")
    return { created: n, totalMs: Math.round(totalMs), prepareMs: Math.round(prepMs), commitTxMs: Math.round(txMs), eventLoopMaxStallMs: Math.round(stall),
      readP95: pct(reads, 0.95), readMax: Math.round(Math.max(...reads)), signInP95: pct(signIns, 0.95), signInMax: Math.round(Math.max(...signIns)),
      signIns: signIns.length, signInStatuses: [...new Set(statuses)] }
  } finally { await db.close() }
}

test(`benchmark: 150-student roster import under load (${P2H ? 'P2-H: hashed before the transaction' : 'baseline: hashed inside the transaction'})`, { skip }, async t => {
  const reps: Awaited<ReturnType<typeof once>>[] = []
  for (let i = 0; i < REPS; i++) { const x = await once(); reps.push(x); t.diagnostic(JSON.stringify(x)) }
  const med = (k: keyof typeof reps[0]) => [...reps.map(x => x[k] as number)].sort((a, b) => a - b)[1]
  const row = { implementation: P2H ? 'P2-H' : 'baseline 219d5bc', reps,
    median: Object.fromEntries((['totalMs', 'prepareMs', 'commitTxMs', 'eventLoopMaxStallMs', 'readP95', 'readMax', 'signInP95', 'signInMax'] as const).map(k => [k, med(k)])) }
  out.push(row); t.diagnostic(JSON.stringify(row.median))
  await fs.mkdir(new URL('../docs/benchmarks/', import.meta.url), { recursive: true })
  await fs.writeFile(new URL(`../docs/benchmarks/p2h-roster150-${P2H ? 'p2h' : 'baseline'}.json`, import.meta.url), JSON.stringify({ measuredAt: new Date().toISOString(), node: process.version, ...row }, null, 2) + '\n')
})
