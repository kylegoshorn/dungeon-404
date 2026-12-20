// P2-H Part 4: reservation-transaction concurrency (2 / 3 / 4) with the PRODUCTION pool size (DB_POOL_MAX default 5).
// Diagnostics only: runs with AUTH_BENCH=1 and TEST_DATABASE_URL (throwaway local PostgreSQL 16); fictional data.
//   AUTH_BENCH=1 TEST_DATABASE_URL=… node --experimental-strip-types --test --test-concurrency=1 tests/auth-pool-benchmark.test.ts
// Each configuration runs the same workloads while unrelated page reads and staff sign-ins run alongside, and reports
// student sign-in latency, "busy" answers, staff sign-in latency, unrelated read latency and peak connections in use.
// Results are written to docs/benchmarks/p2h-pool5.json.
import { test } from 'node:test'
import fs from 'node:fs/promises'
import { classDb, enroll, IMPL, pairOf, pct, tally, unrelatedReads } from './auth-harness.ts'
import { setReserveTxConcurrencyForBenchmark } from '../src/lib/security/login-locks.ts'
import { DEMO_PASSWORDS } from '../src/lib/seed.ts'

const ON = process.env.AUTH_BENCH === '1' && !!process.env.TEST_DATABASE_URL
const skip = ON ? false : 'benchmark: set AUTH_BENCH=1 and TEST_DATABASE_URL'
const POOL = 5, REPS = 3
const results: Record<string, unknown>[] = []
type Scenario = 'class-burst-60-pairs' | 'burst-150-one-network' | 'school-150-three-networks'

async function run(limit: number, scenario: Scenario) {
  const restore = setReserveTxConcurrencyForBenchmark(limit)
  const db = await classDb(POOL)
  try {
    const n = scenario === 'class-burst-60-pairs' ? 60 : 150
    const s = await enroll(db, n)
    // Peak backend connections of this database (a second, separate connection would skew the pool, so sample via the pool).
    let peak = 0, sampling = true
    const sampler = (async () => { while (sampling) { const [r] = await db.query<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and state <> 'idle'"); peak = Math.max(peak, r.n); await new Promise(r => setTimeout(r, 15)) } })()
    const stopReads = unrelatedReads(db, 10)
    const staffLat: number[] = []
    const staff = (async () => { for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, 150)); const t = performance.now(); await IMPL.staffSignIn(db, 'demo.teacher', DEMO_PASSWORDS.teacher); staffLat.push(performance.now() - t) } })()
    const lat: number[] = [], started = performance.now()
    const jobs = scenario === 'class-burst-60-pairs'
      ? s.slice(0, 30).map((x, i) => () => IMPL.signIn(db, pairOf(s, i), x.pin, 'student:fictional-class-net')).concat(s.slice(30).map(x => () => IMPL.signIn(db, [x], x.pin, 'student:fictional-class-net')))
      : s.map((x, i) => () => IMPL.signIn(db, [x], x.pin, scenario === 'burst-150-one-network' ? 'student:fictional-one-net' : `student:fictional-net-${i % 3}`))
    const out = await Promise.all(jobs.map(async (job, i) => {
      if (scenario === 'school-150-three-networks') await new Promise(r => setTimeout(r, i * 10))
      const t = performance.now(); const r = await job(); lat.push(performance.now() - t); return r.status
    }))
    const wall = performance.now() - started
    await staff
    const reads = await stopReads()
    sampling = false; await sampler
    return { statuses: tally(out), wallMs: Math.round(wall), p50: pct(lat, 0.5), p95: pct(lat, 0.95), max: Math.round(Math.max(...lat)),
      staffP95: pct(staffLat, 0.95), staffMax: Math.round(Math.max(...staffLat)), readP95: pct(reads, 0.95), readMax: Math.round(Math.max(...reads)), peakActive: peak }
  } finally { await db.close(); restore() }
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
for (const scenario of ['class-burst-60-pairs', 'burst-150-one-network', 'school-150-three-networks'] as const) {
  for (const limit of [2, 3, 4]) {
    test(`pool ${POOL}: reservation concurrency ${limit}, ${scenario}`, { skip }, async t => {
      const reps = []
      for (let i = 0; i < REPS; i++) reps.push(await run(limit, scenario))
      const keys = ['wallMs', 'p50', 'p95', 'max', 'staffP95', 'staffMax', 'readP95', 'readMax', 'peakActive'] as const
      const row: Record<string, unknown> = { pool: POOL, limit, scenario, reps: REPS, statuses: reps.map(r => r.statuses) }
      for (const k of keys) row[k] = median(reps.map(r => r[k]))
      results.push(row)
      t.diagnostic(JSON.stringify(row))
    })
  }
}

test('write results', { skip }, async () => {
  await fs.mkdir(new URL('../docs/benchmarks/', import.meta.url), { recursive: true })
  await fs.writeFile(new URL('../docs/benchmarks/p2h-pool5.json', import.meta.url), JSON.stringify({ measuredAt: new Date().toISOString(), node: process.version, cpus: (await import('node:os')).cpus().length, results }, null, 2) + '\n')
})
