// P2-F benchmark (decision 5): the production implementation (concurrency 2) against the test-only reference model at
// concurrency 2 and 3. The pre-P2-F baseline (f627162) was measured at bf6dcb4: docs/benchmarks/p2f-*.json.
// Diagnostics only. Runs only with AUTH_BENCH=1 and TEST_DATABASE_URL (throwaway local PostgreSQL); fictional data.
//   AUTH_BENCH=1 TEST_DATABASE_URL=… node --experimental-strip-types --test --test-concurrency=1 tests/auth-benchmark.test.ts
//   (prefix with `taskset -c 0` to model a one-vCPU serverless instance)
import { test } from 'node:test'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import { classDb, enroll, IMPL, pairOf, pct, referenceImpl, tally, unrelatedReads, type Impl } from './auth-harness.ts'

const ON = process.env.AUTH_BENCH === '1' && !!process.env.TEST_DATABASE_URL
const skip = ON ? false : 'benchmark: set AUTH_BENCH=1 and TEST_DATABASE_URL'
const NET = 'student:fictional-bench-network'
const results: Record<string, unknown>[] = []

async function measure(label: string, impl: Impl, scenario: 'burst30pairs' | 'burst150' | 'spread150') {
  const db = await classDb(15)
  try {
    const n = scenario === 'burst30pairs' ? 60 : 150
    const s = await enroll(db, n)
    const cpu0 = process.cpuUsage(), rss0 = process.memoryUsage().rss
    let rssPeak = rss0, stall = 0, blocked = 0, last = performance.now()
    const timer = setInterval(() => { const now = performance.now(), late = Math.max(0, now - last - 5); stall = Math.max(stall, late); if (late > 2) blocked += late; last = now; rssPeak = Math.max(rssPeak, process.memoryUsage().rss) }, 5)
    const probes: number[] = []; let probing = true
    const probe = (async () => { while (probing) { const p = performance.now(); await fs.stat(new URL(import.meta.url)); probes.push(performance.now() - p); await new Promise(r => setTimeout(r, 10)) } })()
    const stopReads = unrelatedReads(db, 10)
    const started = performance.now(), lat: number[] = []
    const jobs = scenario === 'burst30pairs' ? s.slice(0, 30).map((x, i) => () => impl.signIn(db, pairOf(s, i), x.pin, NET))
      : s.map(x => () => impl.signIn(db, [x], x.pin, NET))
    const out = await Promise.all(jobs.map(async (job, i) => {
      if (scenario === 'spread150') await new Promise(r => setTimeout(r, i * 20))
      const t = performance.now(); const r = await job(); lat.push(performance.now() - t); return r.status
    }))
    const wall = performance.now() - started
    clearInterval(timer); probing = false; await probe
    const reads = await stopReads(), cpu = process.cpuUsage(cpu0)
    const row = {
      label, scenario, statuses: tally(out), wallMs: Math.round(wall),
      latency: { p50: pct(lat, 0.5), p95: pct(lat, 0.95), max: Math.round(Math.max(...lat)) },
      unrelatedRead: { p95: pct(reads, 0.95), max: Math.round(Math.max(...reads)) },
      threadpoolProbeMaxMs: Math.round(Math.max(...probes)), eventLoop: { maxStallMs: Math.round(stall), blockedMs: Math.round(blocked) },
      cpuMs: Math.round((cpu.user + cpu.system) / 1000), rssPeakDeltaMB: Math.round((rssPeak - rss0) / 1048576),
      reservationMaxMs: impl.stats ? Math.round(Math.max(0, ...impl.stats.reservationMs)) : null,
      waited: impl.stats ? { n: impl.stats.waitedMs.length, maxMs: Math.round(Math.max(0, ...impl.stats.waitedMs)) } : null,
      busy: impl.stats ? impl.stats.busyHash + impl.stats.busyWait : null,
    }
    results.push(row)
    return row
  } finally { await db.close() }
}

for (const scenario of ['burst30pairs', 'burst150', 'spread150'] as const) {
  for (const [label, make] of [['production', () => IMPL], ['reference c=2', () => referenceImpl({ scryptConcurrency: 2 })], ['reference c=3', () => referenceImpl({ scryptConcurrency: 3 })]] as const) {
    test(`benchmark ${scenario}: ${label}`, { skip }, async t => { t.diagnostic(JSON.stringify(await measure(label, make(), scenario))) })
  }
}

test('benchmark: raw scrypt, 60 hashes, by concurrency limit', { skip }, async t => {
  const salt = crypto.randomBytes(16)
  const one = () => new Promise<Buffer>((res, rej) => crypto.scrypt('482915', salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k)))
  const limiter = (n: number) => { let active = 0; const q: (() => void)[] = []; return async <T>(fn: () => Promise<T>) => { if (active >= n) await new Promise<void>(r => q.push(r)); else active++; try { return await fn() } finally { const next = q.shift(); if (next) next(); else active-- } } }
  for (const limit of [1, 2, 3, 4, 0]) {
    const cpu0 = process.cpuUsage(), rss0 = process.memoryUsage().rss; let peak = rss0
    const probes: number[] = []; let probing = true
    const probe = (async () => { while (probing) { const p = performance.now(); await fs.stat(new URL(import.meta.url)); probes.push(performance.now() - p); await new Promise(r => setTimeout(r, 5)) } })()
    const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 5)
    const run = limit ? limiter(limit) : <T>(f: () => Promise<T>) => f()
    const s = performance.now(); await Promise.all(Array.from({ length: 60 }, () => run(one))); const wall = performance.now() - s
    clearInterval(timer); probing = false; await probe
    const cpu = process.cpuUsage(cpu0)
    const row = { label: `raw scrypt limit ${limit || 'unbounded'}`, wallMs: Math.round(wall), hashesPerSecond: Math.round(60000 / wall), cpuMs: Math.round((cpu.user + cpu.system) / 1000), rssPeakDeltaMB: Math.round((peak - rss0) / 1048576), threadpoolProbeMaxMs: Math.round(Math.max(...probes)) }
    results.push(row); t.diagnostic(JSON.stringify(row))
  }
})

test('benchmark: write results', { skip }, async () => {
  const file = process.env.AUTH_BENCH_OUT
  if (file) await fs.writeFile(file, JSON.stringify({ cpus: (await import('node:os')).availableParallelism(), results }, null, 1))
})
