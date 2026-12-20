# Student sign-in concurrency and performance tests (P2-F harness)

`tests/auth-concurrency.test.ts` (helpers in `tests/auth-harness.ts`) is the regression and performance harness that
must pass before and after P2-F (reserve → asynchronous verify → conditional finalize). It was written against
`f627162` (P1-E) **without changing any production code**. Fictional data only: generated names such as `Burst0`,
the fictional seed, and PINs such as `482915`.

## Running it

| Mode | Command | What runs |
|---|---|---|
| Default (`npm test`) | nothing extra | Embedded PGlite. Deterministic scenarios run; scenarios that need true parallelism are reported as **skipped**. |
| Real PostgreSQL | `scripts/throwaway-postgres.sh start` then `export TEST_DATABASE_URL=…` (printed) and `node --experimental-strip-types --test --test-concurrency=1 tests/auth-concurrency.test.ts`; afterwards `scripts/throwaway-postgres.sh stop` | Everything. Each test creates and drops its own `d404_test_*` database. |

`TEST_DATABASE_URL` must point at a **throwaway local server** (the script starts one on port 55432 with trust auth,
`max_connections=100`, `fsync=off`). Never point it at Supabase or any shared database. The script never deletes
data; remove `D404_PG_DIR` yourself when finished. Pool size is set per test through `DB_POOL_MAX` (15 unless noted)
to model the Supabase transaction pooler.

### Markers

* **skip** (`NEEDS_PG`): needs `TEST_DATABASE_URL`. PGlite runs one transaction at a time, so it cannot show races.
* **todo** (`P2F_PENDING`): states the required P2-F behavior at full strength. These are *expected to fail* against
  `f627162`; node reports them as `# TODO` and they do not fail the suite. When P2-F lands, remove the marker — each
  must then pass unchanged. Do not relax a threshold to make one pass.
* Everything else is a regression guard that must pass now and after P2-F.

## Coverage

| Required scenario | Test | Mode | Status at f627162 |
|---|---|---|---|
| 30 simultaneous successful sign-ins | `30 simultaneous correct sign-ins…` | PG | pass |
| …within latency budgets (2 same-name candidates each) | `P2-F: 30 simultaneous two-candidate sign-ins finish within 1.0 s…` | PG | **todo – fails** (max 1.73–1.80 s; reads 951–975 ms) |
| 150 sign-ins from one shared school network | `150 successful sign-ins… never refused` | PG | pass |
| 12 simultaneous wrong PINs, one account | `12 simultaneous wrong PINs… exactly 8 counted` | PG | pass |
| 400 wrong attempts, one network | `400 simultaneous wrong PINs… exactly 120 counted` | PG | pass |
| Mixed success and failure | `mixed traffic…` | PG | pass |
| Same-name students | `same-name students signing in simultaneously…` | PG | pass |
| Identical-PIN ambiguity | `identical PINs among same-name students never sign in…` | PG | pass |
| Credential reset after verification | `P2-F: a PIN replacement committed after verification…` | both | **todo – fails** (stale session created) |
| Concurrent credential resets (timed race) | `P2-F: 100 timed races…` | PG | **todo – fails** (1/100 stale sessions in both runs) |
| Deactivation during authentication | `P2-F: deactivation committed after verification…` | both | **todo – fails** (session row created) |
| Concurrent individual lockout clearing | `concurrent lockout clearing, wrong PINs and a correct PIN…` | PG | pass |
| Bulk credential reset lock ordering | `P2-F: two overlapping bulk PIN replacements in opposite order never deadlock…` | PG | **todo – fails** (5/5 deadlocks `40P01`) |
| Interrupted authentication request | `a sign-in whose database connection is killed mid-transaction…` | PG | pass (locks released; records 0 rows) |
| Failure during verification (reservation kept) | `P2-F: a crash during PIN verification still counts one failure per bucket` | both | **todo – fails** (0 rows: fails open) |
| Refund / finalize failure | `P2-F: a session-creation failure after a match refunds…` | both | **todo – fails** (no `finalizeStudentSignIn`) |
| Connection-pool pressure + unrelated query latency | `P2-F: with a 15-connection pool, unrelated reads stay under 250 ms (p95)…` | PG | **todo – fails** (p95 3.7–4.0 s) |
| Asynchronous scrypt (event loop) | `P2-F: PIN verification does not block the server…` | PG | **todo – fails** (blocked 1.53–1.57 s) |
| Asynchronous scrypt (API) | `P2-F: verifySecretAsync exists and agrees with verifySecret` | both | **todo – fails** (missing) |
| Actual scrypt cost | `actual scrypt cost on this machine` | both | pass (diagnostic) |

The P2-F contract the todo tests call is documented at the top of `tests/auth-harness.ts`:
`finalizeStudentSignIn(db, attempt, tokenHash): Promise<boolean>` exported from
`src/lib/security/student-sign-in.ts`, and `verifySecretAsync(stored, given): Promise<boolean>` from
`src/lib/secrets.ts`. Until they exist the harness reproduces today's flow (`createSession` inserts unconditionally).

## Baseline at f627162

Throwaway PostgreSQL 16 on the same 4-CPU container as Node 22, local socket latency, pool 15 (55 for the 400-attempt
test), two full runs (2026-12-20). Real scrypt N=16384. These are container numbers, not Vercel or Supabase numbers:
the shape of the result matters more than the absolute values.

| Measurement | Run 1 | Run 2 |
|---|---|---|
| One synchronous scrypt verification | 26.3 ms | 26.5 ms |
| 30 one-candidate sign-ins, all at once | 948 ms | 937 ms |
| 30 two-candidate sign-ins: median / slowest | 974 / 1796 ms | 950 / 1730 ms |
| …unrelated `select 1` during that burst, slowest | 975 ms | 951 ms |
| 150 sign-ins, shared network, all at once | 4495 ms | 4410 ms |
| …unrelated reads during 150 sign-ins, p95 | 3742 ms | 4016 ms |
| 400 wrong attempts resolved (exactly 120 counted) | 3950 ms | 3896 ms |
| Event loop during 30 two-candidate sign-ins: largest stall / total blocked | 54 / 1527 ms | 63 / 1573 ms |
| Bulk replacement transaction (30 students, contended) | 2.86–2.97 s | 2.86–3.05 s |
| Bulk replacement deadlocks (opposite order) | 5/5 | 5/5 |
| Stale sessions in 100 timed reset races | 1/100 | 1/100 |

Earlier prototype measurements (same container, recorded in the security preparation report) for comparison:
asynchronous scrypt ran 30 hashes in 231 ms with a 1 ms stall; the reserve → verify → finalize prototype handled 30
two-candidate sign-ins in 0.48 s with unrelated reads ≤ 63 ms, and hashing outside the bulk transaction with sorted
locks produced 0 deadlocks.

## Defects confirmed by this harness

1. **Bulk PIN replacement deadlocks (new, now reproduced).** Two `replaceStudentCodes` transactions over overlapping
   students in opposite order deadlock every time (5/5 `40P01`); one teacher's reset fails. Cause: rows are updated
   in caller order and each new PIN is hashed inside the transaction (~3 s holding row locks). Fix in P2-F: hash before
   the transaction, sort ids, take advisory bucket locks then rows in id order.
2. **Stale-credential session.** A sign-in verified before a PIN replacement or a deactivation commits still creates a
   session (deterministic reproduction; 1/100 in a timed race). `getSessionUser` blocks deactivated accounts on the next
   request, but a replaced PIN's session remains valid for up to 12 hours.
3. **Fails open on errors.** A crash during verification (malformed stored hash) or a killed connection records no
   failed attempt, so errors are not counted toward either lockout.
4. **Event-loop blocking and pool occupancy.** Synchronous scrypt inside the locked transaction blocks the instance
   ~1.5 s per 30 same-name sign-ins and holds pool connections, so unrelated page queries wait seconds during a class
   sign-in burst.

Correct today and guarded here: the 8-per-account and 120-per-network limits are exact under concurrency, successful
sign-ins record nothing, same-name students reach their own accounts, identical PINs never sign in, concurrent
lockout clearing never errors, and an interrupted request releases its locks.
