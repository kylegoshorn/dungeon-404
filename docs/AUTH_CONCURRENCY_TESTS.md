# Student sign-in: P2-F regression harness, reference model and benchmarks

Test-only work on `feature/auth-concurrency-tests`, based on `f627162`. **No production code changed.**
Fictional data only. A throwaway local PostgreSQL 16 was used; nothing hosted was touched.

## Files

| File | Purpose |
|---|---|
| `tests/auth-concurrency.test.ts` | The regression suite (38 tests). |
| `tests/auth-checks.ts` | Deterministic contract checks shared by the suite and the mutant tests. |
| `tests/auth-harness.ts` | Implementation selector, fictional enrollment, instrumentation. **Defines the P2-F contract** (exported names). |
| `tests/p2f-reference.ts` | **Test-only reference model** of P2-F. Proves every requirement is satisfiable and gives measured targets. Never imported by `src/`. |
| `tests/auth-contract-mutants.test.ts` | Seven deliberately broken reference variants; each must fail the check written for its defect. |
| `tests/auth-benchmark.test.ts` | Decision-5 benchmark: current vs async scrypt concurrency 2 vs 3 (opt-in, `AUTH_BENCH=1`). |
| `scripts/throwaway-postgres.sh` | Start/stop a throwaway local PostgreSQL (default `/tmp/d404-throwaway-pg`, port 55432). |
| `docs/benchmarks/p2f-*.json` | Raw benchmark output (4 CPUs and 1 CPU). |

## Running

```bash
npm test                                            # PGlite; P2-F requirements show as TODO against current code
scripts/throwaway-postgres.sh start                 # prints: export TEST_DATABASE_URL=postgres://d404test@localhost:55432/postgres
node --experimental-strip-types --test --test-concurrency=1 tests/auth-concurrency.test.ts              # auto: production P2-F if present, else current
AUTH_IMPL=reference node --experimental-strip-types --test --test-concurrency=1 tests/auth-concurrency.test.ts
node --experimental-strip-types --test tests/auth-contract-mutants.test.ts
AUTH_BENCH=1 node --experimental-strip-types --test --test-concurrency=1 tests/auth-benchmark.test.ts   # prefix `taskset -c 0` for one CPU
scripts/throwaway-postgres.sh stop
```

`AUTH_IMPL`: `current` (f627162), `reference` (the test-only model), or unset (production P2-F once it exports the
contract, otherwise current). P2-F requirements carry a `todo` marker **only while the current code is under test**;
against the reference or production P2-F they are ordinary tests and must pass. No marker needs to be removed by hand.

## P2-F contract (what production must export)

| Module | Export |
|---|---|
| `src/lib/secrets.ts` | `verifySecretAsync(stored, given)`, `hashSecretAsync(secret)`, `SCRYPT_CONCURRENCY` (1–3) |
| `src/lib/security/student-sign-in.ts` | `signInStudent(db, candidates, pin, networkBucket, { fallbackName?, confirm?, tokenHash, beforeFinalize? })` → `matched` / `invalid` (`reason` `confirm`/`changed`) / `locked` / `busy`. `beforeFinalize` is a test seam called after verification. |
| `src/lib/security/sessions.ts` (new) | `createVerifiedSession(db, { userId, passwordHash, roles, tokenHash })` → boolean — shared by student and staff sign-in |
| `src/lib/security/accounts.ts` | `prepareStudentCodes(ids)`, `replaceStudentCodes(q, user, ids, prepared)`, `prepareTeacherRecovery()`, `recoverTeacher(q, user, teacherId, reason, prepared)` |

### Design proven by the reference model

1. **Reserve** (short transaction): advisory locks on the sorted buckets; expired reservations become failures; count
   failures and in-flight reservations; insert one `pending:<bucket>` row per bucket (`login_attempts`, no migration).
2. **Near capacity** (failures + in-flight ≥ limit, but failures < limit): the request **waits outside any transaction**,
   holding no lock or connection, polling every 15–35 ms, for at most 3 s, then answers **busy** (not counted).
   At most 200 waiting requests per instance; more get busy immediately.
3. **Verify**: asynchronous scrypt, at most `SCRYPT_CONCURRENCY` at once, at most 256 hash jobs admitted per instance
   (more get busy before reserving anything). One dummy verification when there are no candidates.
4. **Finalize** (one transaction): lock every verified candidate row `FOR SHARE` in id order; sign in only if each is
   unchanged (hash, active, student role, crawler name); insert the session; settle the reservation by exact row id.
5. **Credential changes**: hash first (async), then a short transaction: advisory bucket locks (sorted) → `app_users`
   rows `FOR UPDATE` in id order → update, delete sessions, clear lockout, audit.

### Refund matrix (enforced by `tests/auth-checks.ts`)

| Outcome | Network | Matched account | Other candidates | Session |
|---|---|---|---|---|
| Correct PIN, unchanged at finalize | refund | refund | refund | created |
| Wrong PIN | **keep** | — | **keep** (each) | — |
| PIN matches 2+ same-name students | **keep** | refund | refund | — |
| P1-E demo passcode fails | **keep** | **keep** | refund | — |
| Credential changed during verification | **keep** | **keep** | refund | — |
| More than 12 same-name candidates (decision 7) | **keep** | none reserved | none reserved | — |
| Crash during verification / interrupted after | **keep** | **keep** | **keep** | — |
| Session insert fails | refund (best effort; ≤1 row per bucket if that fails) | | | — |
| Killed between reserve and finalize | expires into failures after the TTL | | | — |
| Busy (near capacity or overload) | nothing reserved | | | — |

The Gemini correction addendum's own refund matrix was not received; this matrix is the harness's definition and
should be reconciled with it.

## Test results (2026-12-20, Node 22.23.5, PostgreSQL 16, 4-CPU container)

| Run | Tests | Pass | Fail | TODO (expected failure) | Skipped |
|---|---|---|---|---|---|
| PostgreSQL, `AUTH_IMPL=current` (f627162) | 38 | 17 | 0 | 21 | 0 |
| PostgreSQL, `AUTH_IMPL=reference` | 38 | **38** | 0 | 0 | 0 |
| Contract mutants (`auth-contract-mutants.test.ts`) | 7 | **7 caught** | 0 | 0 | 0 |
| `npm test` (whole repository, PGlite) | 402 | 360 | **0** | 12 | 30 (need PostgreSQL) |

Every one of the 21 TODO results against current code is a real defect or an unmet P2-F requirement; none fails
against the reference. Every mutant (refund by bucket, charging oversized groups, no recheck for student and staff,
refusing in-flight sign-ins, waiting inside a transaction, unbounded hashing) fails the check written for it.

### Selected measurements, current vs reference (same machine, same run)

| Scenario | f627162 | Reference (async, c=2) |
|---|---|---|
| 30 same-name sign-ins: slowest / unrelated read p95 | 2138 ms / 1206 ms | 968 ms / 0 ms |
| 150 at once: total / unrelated read p95 | 4924 ms / 4427 ms | 2371 ms / 1 ms |
| 150 over 3 s: per-request p95 | 2358 ms | 42 ms |
| Event loop blocked during 30 same-name sign-ins | 1674 ms | 13 ms |
| 400 wrong PINs, one network | 120 invalid / 280 locked | 120 invalid / 136 locked / 144 busy |
| 2000 wrong PINs, one network | 5374 ms, reads p95 5363 ms | 2210 ms, reads p95 332 ms, RSS +14 MB, 1744 busy |
| 30 legitimate + 200 malicious, one network | exactly 120 counted; 17/30 signed in | exactly 120 counted; 13/30 signed in |
| 100 PIN-reset races: old-PIN sessions | 2 | 0 |
| 100 deactivation races: session rows | 2 | 0 |
| Opposite-order bulk resets (5 runs) | **5/5 deadlock (40P01)**, ~3.1 s | 0 failures, 0.5–1.0 s including hashing |
| Bulk reset vs old-PIN sign-ins (10 runs × 20 students) | **46 old-PIN sessions** (87 in an earlier run) | 0 |
| Teacher recovery vs teacher sign-in (20 runs) | 1 pre-recovery session | 0 |
| Connection killed while holding sign-in locks | next attempt 338 ms, 0 rows | next attempt 196 ms, 0 rows |

Timings vary between runs on a shared container (the same current-code scenarios measured 25–35% faster in an
earlier run); the pass/fail outcomes did not change.

**Attacker saturating one network (decision 6 held exactly):** once 120 failures are counted, legitimate students on
that network are refused as *locked*, not as *wrong PIN*, and are never charged; in the reference, sign-ins that arrive
while failures are only in flight wait, and get *busy* after 3 s rather than a counted failure. Network lockout recovery
(decision 4, P2-G) is the remedy for a classroom caught behind a saturated network.

## Benchmarks (decision 5)

Container: 4 vCPU; the 1-CPU rows pin the Node process to one core (`taskset -c 0`) to model a one-vCPU serverless
instance (PostgreSQL itself still had all cores). Pool 15. Real scrypt N=16384 (~23–25 ms per hash).
"Unrelated read" is a `select 1` issued every 10 ms during the burst. Raw data: `docs/benchmarks/`.

### Raw scrypt, 60 hashes

| Limit | 4 CPU: wall / hashes per s / threadpool probe max | 1 CPU: wall / threadpool probe max |
|---|---|---|
| 1 | 1484 ms / 40 / 1 ms | 1538 ms / 6 ms |
| **2** | 723 ms / 83 / 4 ms | 1504 ms / 6 ms |
| 3 | 504 ms / 119 / 4 ms | 1510 ms / 12 ms |
| 4 | 377 ms / 159 / 19 ms | 1485 ms / 88 ms |
| unbounded | 371 ms / 162 / **348 ms** | 1474 ms / **1448 ms** |

CPU time is the same at every limit (~1.5 s for 60 hashes). Memory growth was negligible at every limit.

### Sign-in bursts

| Scenario | Implementation | 4 CPU: slowest sign-in · unrelated read p95/max · event loop blocked | 1 CPU: slowest · unrelated p95/max · blocked |
|---|---|---|---|
| 30 same-name (2 candidates) | current | 1568 ms · 851/851 ms · 1404 ms | 1484 ms · 809/809 ms · 1309 ms |
| | **async c=2** | 826 ms · 1/48 ms · 7 ms | 1581 ms · 5/83 ms · 177 ms |
| | async c=3 | 560 ms · 2/48 ms · 8 ms | 1581 ms · 4/123 ms · 268 ms |
| 150 at once | current | 3652 ms · 3312/3312 ms · 2884 ms | 3745 ms · 3395/3395 ms · 2977 ms |
| | **async c=2** | 1937 ms · 0/181 ms · 9 ms | 4474 ms · 4/356 ms · 511 ms |
| | async c=3 | 1343 ms · 3/264 ms · 51 ms | 4499 ms · 5/555 ms · 821 ms |
| 150 over 3 s | current | 894 ms · 123/327 ms · 2922 ms | 1304 ms · 237/545 ms · 3167 ms |
| | **async c=2** | 40 ms · 0/5 ms · 8 ms | 1348 ms · 2/10 ms · 520 ms |
| | async c=3 | 36 ms · 0/3 ms · 8 ms | 1181 ms · 5/10 ms · 605 ms |

Every burst signed in every student (no invalid, locked or busy). In the 150-at-once burst, 19–22 sign-ins waited
near the network limit (longest wait 452 ms on 4 CPUs, 1.1 s on 1 CPU).

**Recommendation: `SCRYPT_CONCURRENCY = 2`.** On one CPU (the likely serverless shape) 3 buys no throughput and makes
unrelated requests slower (p95/max 555 ms vs 356 ms at 150 at once; threadpool probe 22 ms vs 10 ms). On 4 CPUs, 3 is
~30% faster, but 2 already halves today's time and keeps unrelated reads under 200 ms. Revisit only if a measured
preview deployment shows more than one vCPU.

**Not met on one CPU:** "30 same-name sign-ins within 1.0 s" (1.58 s). Sixty hashes of ~25 ms are ~1.5 s of CPU, so no
concurrency setting can meet it on one core without changing the scrypt cost. The win on one CPU is responsiveness:
unrelated requests stay fast while sign-ins queue. The 1.0 s test is a 4-CPU target and is reported as such.

### Reservation lifetime and the five-second window

| | 4 CPU | 1 CPU |
|---|---|---|
| Longest reservation (reserve → settle), 150 at once, c=2 | 1.52 s | **3.52 s** |
| Same, c=3 | 0.99 s | 3.51 s |

**Recommendation: do not adopt a five-second window.**
* As a **reservation expiry** it leaves only 1.4× headroom over a measured burst on one CPU; a slower database or a
  larger name group would expire live reservations and count legitimate students as failures. The reference uses
  **30 s**. A longer expiry costs nothing in security: an unexpired reservation already counts toward the limit (it
  makes others wait), and an expired one becomes a failure.
* For **network-lockout recovery (P2-G)**, reservations are now marked `pending:`, so an administrator's clear can delete
  exactly the counted failures of one network and leave in-flight reservations alone. No time window is needed.

## Defects confirmed against f627162 (pre-launch blockers)

1. **Bulk PIN resets deadlock.** Two overlapping resets in opposite order: 5/5 runs fail with `40P01`.
2. **Bulk reset racing sign-ins leaves old-PIN sessions — new, and much larger than the single-student race.** When a
   teacher resets 20 students while they sign in, **46 and 87 old-PIN sessions survived in two separate 10-run tests (23–43%)**. The reset
   deletes sessions per student inside a ~2.5 s transaction; sessions inserted after that delete survive for 12 hours.
3. **Single-student reset race:** 1–2/100 old-PIN sessions; **deactivation race:** 2–3/100 session rows on a deactivated
   account (blocked at use by `getSessionUser`, but the row exists).
4. **Staff sign-in has the same flaw:** a teacher password verified before an administrator's recovery commits still
   creates a session (deterministic test). Not part of the original P2-F scope; covered by `createVerifiedSession`.
5. **Fails open:** a crash during verification or an interrupted request records no failure.
6. **Blocking:** synchronous scrypt blocks the server ~1.3–1.4 s per 30 same-name sign-ins; unrelated reads wait 3.3 s
   during a 150-student burst.

Correct today and guarded: exact 8/120 limits under concurrency, successful sign-ins record nothing, same-name students
reach their own accounts, identical PINs never sign in, the P1-E confirm accounting, concurrent lockout clears, and
interrupted requests release their locks.

## Known limits of this evidence

* Container measurements, not Vercel or Supabase. The one-CPU rows pin only the Node process.
* The reference model is not production code; production must be written and pass the same suite.
* Not tested on a physical iPad or in Safari.
* Gemini's correction addendum was not received; reconcile its refund matrix with the table above.
