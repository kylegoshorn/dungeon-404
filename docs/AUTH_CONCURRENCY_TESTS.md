# Student sign-in: P2-F implementation, hardening, P2-G network recovery, P2-H six-digit PINs, regression harness and benchmarks

**P2-F is implemented** on `feature/auth-p2f-implementation` (from `bf6dcb4`, which is `f627162` + the harness). The
harness now runs against the real application code by default (`AUTH_IMPL` unset → production). Fictional data only; a
throwaway local PostgreSQL 16 was used; nothing hosted was touched. Sections below "Harness phase" describe the test-only
work at `bf6dcb4` and are kept as the record of the pre-P2-F measurements.

## Final authentication corrections (review of `551681b`, 2026-12-21)

Independent review verdict: PASS, conditional on findings M-1, M-2, M-3, L-1–L-3 and I-1. Commits `1133803` (L-1) and
`7bc1580` (M-1, M-2). Production limits, timeouts, hashing cost, session durations, six-digit PIN rules, name-group
locks and administrator network recovery are unchanged. Cross-branch conflicts are documented, not resolved.

### M-1: PostgreSQL CI coverage (`.github/workflows/auth-postgres.yml`)

- The real-PostgreSQL step now also runs `tests/pin-policy.test.ts` and `tests/name-group-race.test.ts` (race 6 needs
  real concurrent transactions and was previously exercised only locally).
- Push triggers additionally cover `src/lib/intake/**`, `src/lib/east-time/**`, `src/app/actions/teacher.ts`,
  `src/app/actions/intake.ts`, `src/app/actions/east-time.ts`, `db/migrations/080*` and the PIN-policy, name-group,
  account-security and East Time tests.
- New gate "All eight deliberately broken variants are caught": the 7 contract mutants plus the name-group mutant; the
  step fails unless the TAP summary is exactly `pass 8`, `fail 0`, `skipped 0` (I-1: the count is 8, not 7).
- New step "Starved CPU (1 core)": the limit tests (12 on one account, 400 on one network, mixed above the limit,
  sequential saturation, burst at the edge) and name-group race 6 under `taskset -c 0`.
- Existing steps (TypeScript, hashing floor, contract mutants, full PGlite regression) are kept.

### M-2: hardware-sensitive tests, root cause verified independently

Reproduced on this 4-vCPU container pinned with `taskset` (PostgreSQL 16.15, Node 22.23.5), with per-request timing:

| CPUs | Counted (mixed: 30 legitimate + 200 wrong) | "busy" answers | "busy" after the 3 s wait | Legitimate matched finishing after 3 s | Exact accounting (invalid = counted, 0 pending, 0 charged) |
|---|---|---|---|---|---|
| 1 | 112, 116, 116, 112, 115, 112, 115, 115 | 84–105 | **all** | yes (max 4.4–5.1 s) | yes, every run |
| 2 | 120 ×5 | 0 | — | — | yes |
| 4 | 120 ×3 | 0 | — | — | yes |
| GitHub runner, full | 120 | 96 | all | — | yes |
| GitHub runner, `taskset -c 0` | 111 | 98 | all | — | yes |

Gemini's explanation holds: on a starved CPU, bots near the limit wait (outside any transaction) for in-flight
legitimate attempts; a legitimate success that completes after `WAIT_MAX_MS` refunds its reservation after those
bots already answered "busy". "busy" records nothing and verifies nothing, so the shortfall is safe, not a leak.

Timing: the slowest of 30 same-name pairs is bounded below by "60 scrypt verifications at concurrency 2" on the same
machine (the **hash floor**). Measured floor vs slowest sign-in: 1 CPU 1696–1792 / 1817–1956 ms; 2 CPUs 868–938 /
888–951 ms; 4 CPUs 826–935 / 881–965 ms. The overhead P2-F adds above the floor was **2–196 ms** in every run.

Test changes (no threshold relaxed, no production change):

- **Mixed above the limit** now asserts, every run: `invalid` answers === counted network failures; ≤ 120; 0 pending
  rows; no legitimate student shown "wrong PIN" or charged; ≤ 8 failures on any account; exactly one session per
  legitimate "matched" and none for bots, "busy" or "locked"; scrypt calls === matched + invalid (busy/locked verify
  nothing) and carry no account. If fewer than 120 are counted: nothing was "locked" (a lock is decided from committed
  failures only, which are never removed) and **every uncounted bot answered "busy"**. Then a deterministic follow-up
  tops the network up one attempt at a time to **exactly 120**, and the next attempt (correct PIN) is `locked`, never
  verified, creates no session and charges nothing.
- **New: "network saturation, one attempt at a time"**: 120 sequential wrong PINs → exactly 120; the 121st (correct
  PIN) is refused unverified; each account charged once.
- **30 same-name sign-ins**: everywhere, overhead beyond the hash floor measured in the same test must be < 250 ms and
  unrelated reads < 150 ms (unchanged). The absolute 1.0 s target is enforced, unchanged, with `AUTH_PERF_STRICT=1`
  (workflow_dispatch input `perf_strict`) on a calibrated host; a host whose floor is ≥ 1.0 s fails that mode with
  "not calibrated" rather than a misleading timing error. This container (floor 854–887 ms) passes strict mode 3/3.

### L-1: stale PIN-length metadata

`notePinLength` and `noteStudentCode` run after the session transaction. Both now update only
`where id = $1 and password_hash = $2`, with the hash the PIN was verified against (`attempt.student.password_hash` at
both sign-in paths). Every credential replacement writes a new salted hash, so a slow legacy sign-in finishing after a
six-digit replacement is a no-op. Regression: `tests/pin-policy.test.ts` "L-1: …" drives the production sign-in, both
replacement paths, the stale notes and a control with the current hash; it **fails with the guard removed** (verified).

### L-2, L-3 (not changed; recorded)

- L-2 `pinPolicyReady` caches `true` per process (same pattern as `securityReady`): after migration 080 is applied, a
  running instance picks it up on its next cold start; until then PIN-length notes are skipped (no error, no wrong
  status). Apply 080 before deploying code that depends on it, as the runbook already requires.
- L-3 `createStudent` takes the name-group lock only when identity minimization is on (`minimal`): only then does the
  new row get `first_name`/`last_initial`, which is what name sign-in groups by (`nameCandidates`; a non-minimal real
  account has neither and never joins a name group; demo rows come only from the seed). Unchanged.

### Integration notes (documented only; nothing resolved)

| Item | Finding | Plan (after authorization) |
|---|---|---|
| Migration 080 collision | Auth `080_student_pin_policy.sql` and Ascension `080_ascension_progression.sql` + `081_ascension_row_security.sql` share prefixes; `tests/migrations.test.ts` requires unique ids (fails when combined: 19 ids / 20 files) | Keep auth 080. Proposed: rename Ascension to **090/091**, but **only after verifying persistent migration history** (`schema_migrations` on every database that has run the Ascension branch, read-only). A database that already applied the 080/081 Ascension files must not see renamed files (re-run fails: "relation ascension_progress already exists"); the 090/091 rename was probed on fresh databases and with auth 080 applied first |
| Shared teacher actions | `src/app/actions/teacher.ts` and `src/app/teacher/student/[id]/tools.tsx` changed on both auth (six-digit PIN creation/reset via `prepareStudentPin`/`createStudent`/`setStudentCode`) and Unified Teacher Cockpit `b9d49ca` (XP revision checks, `awardLiveXpAction`) | Different hunks; `git merge-tree` auto-merges both files. Review semantically: keep auth's PIN paths and the cockpit's XP revision/undo paths; rerun pin-policy and cockpit acceptance tests after merging |
| Acceptance tests | Cockpit `tests/classroom-acceptance-ipad.test.ts` imports `attemptStudentPin`, which P2-F removed | Rewrite to `signInStudent(db, candidates, pin, network, { tokenHash, confirm })` with real fictional `app_users` rows; PIN `482915` is already six digits |
| Deployment opt-outs | `vercel.json` conflicts textually with cockpit (5 branches) and Ascension (1 branch) | Union of every `deploymentEnabled: false` entry, including `feature/auth-p2f-implementation`; never drop an opt-out |
| `HANDOFF.md` | Textual conflict on both branches | Keep every section, newest first |

### Final hosted migration allowlist and checksum requirements (documentation; the script is unchanged)

`scripts/hosted-upgrade.sh` deliberately approves only the Sprint 17 set (005–010, 050, 060, 070) and must still be run
from `181190b`; 011/012 go through the separately approved activation. Adding files to its allowlist is an approval
decision for the integration step, so this branch does not change it (Gemini M-3). Every file below is byte-identical
on the auth, cockpit and Ascension branches where it exists. Before any hosted run: read-only check of
`schema_migrations`, then compare full SHA-256 values (the script uses the first 12 characters).

| File | SHA-256 | Creates | Source |
|---|---|---|---|
| `011_curriculum_engine.sql` | `750fe6685e9aede9240e491c3ce3f33b81c586b4eb3b9b02b4b09c24755f6cc4` | curriculum_imports, curriculum_quarters, curriculum_items, curriculum_item_versions, pacing_plans, pacing_entries, curriculum_links | all three branches |
| `012_mission_timer.sql` | `6c7610173f761bc8bcc1b5180346dabfe4f08424f327510cf53bf38d9b9f3c60` | mission_timers | all three |
| `013_student_identity_minimization.sql` | `40e12b1b5438587392b5f6620a2a5fab8060c764a38cf735d93e7183ae73c54d` | identity_policy; columns first_name, last_initial | all three |
| `014_east_time.sql` | `60ca07de39540ff914bc683f80bb11fcfbaab7cc70ecbffbfd55f648c9e47560` | east_time_teams, east_time_teachers, east_time_team_teachers, east_time_members, east_time_reports, east_time_notifications, east_time_mail, east_time_nonces | all three |
| `015_bell_guidance_history.sql` | `6eafe1d6435a6e22d6aa68398c4c3883d931f1de64300d867979be398b11aa8b` | bell_guidance_revisions | cockpit only |
| `016_non_bell_attendance.sql` | `9055ae5755c6d19bd751c02f24ac2177427dbe266078f68abf65b4c87ada45fe` | classroom_non_bell_attendance | cockpit only |
| `080_student_pin_policy.sql` | `f9b5b0ec116049e62319e8fb1df55af6b884aafa932529ae85d96c3f6b0b5e91` | column app_users.pin_six_digit_at (+ partial index) | auth |
| Ascension `080_ascension_progression.sql` → proposed `090_…` | `905d5fd550f09f1ab99f43dc2e4b7468124b64a1b1b40ccb5e6604acf48b4df7` (content; a rename does not change it) | ascension_progress, ascension_events | Ascension `655ebf0` |
| Ascension `081_ascension_row_security.sql` → proposed `091_…` | `9a069567ab7a746662139a4a36f519a1a1ed244ab31637fd6f8306e124573c17` | row security only | Ascension |

The already-approved 005–010, 050, 060, 070 keep their recorded prefixes (unchanged, identical on all three branches).

### Final verification (Node 22.23.5, PostgreSQL 16.15, 4-vCPU container; GitHub `ubuntu-latest`)

| Run | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| `npm test` (PGlite; PostgreSQL-only tests skip) | 466 | 401 | 0 | 65 |
| Full suite on PostgreSQL 16 (`TEST_DATABASE_URL`, concurrency 1) | 466 | **444** | 0 | 22 (opt-in `AUTH_BENCH` benchmarks) |
| CI's PostgreSQL auth suite, locally (9 files incl. pin-policy, name-group-race) | 115 | 115 | 0 | 0 |
| All eight mutants (7 contract + name-group) | 8 | 8 caught | 0 | 0 |
| 1 CPU (`taskset -c 0`) limit tests + race 6, two runs | 6 | 6 | 0 | 0 |
| Burst at the edge, 1 CPU, 8 runs | 1 | 8/8 | 0 | — |
| 30 same-name sign-ins, `AUTH_PERF_STRICT=1`, 4 vCPU (floor 854–887 ms) | 3 runs | 3 (max 880–965 ms < 1000) | 0 | — |
| Same, 1 CPU (floor 1873 ms) | 1 | — | refused: "not calibrated" (intended) | — |
| `tsc --noEmit`; `NEXT_TELEMETRY_DISABLED=1 npm run build` | — | exit 0 | — | — |
| **GitHub Actions `auth-postgres` run [50708896491](https://github.com/kylegoshorn/dungeon-404/actions/runs/50708896491) on `7bc1580`** | all steps | **success** | — | — |

CI details: runner hash floor 1134–1307 ms; 30 same-name sign-ins max 1260 ms (overhead 130 ms; the absolute 1.0 s
target is not reachable on this runner and is reported only); PostgreSQL auth suite 115/115; mutants 8/8; 1-core step
6/6 (burst 111 counted, every uncounted bot "busy" after 3 s, then exactly 120 and refused); PGlite regression 400 pass,
0 fail, 66 skipped. `perf_strict` was not dispatched on GitHub: its runner's floor exceeds 1.0 s, so strict mode would
report "not calibrated" by design. The calibrated 1.0 s target is met on this container (above).

Hardware-dependent limitations: the absolute 1.0 s target depends on scrypt speed (hash floor) and is only meaningful
on a host whose floor is under 1.0 s; how many failures a burst counts on a starved CPU (111–120) depends on scheduling,
while the accounting invariants and the deterministic saturation do not. Not tested on a physical iPad or Safari.

### Legacy PIN replacement procedure

Unchanged from P2-H (below, "Legacy replacement procedure"): Stage 0 nothing changes → Stage 1 apply 080 with approval →
Stage 2 passive discovery → Stage 3 per-class replacement with confirmation, new PINs shown once → Stage 4 launch gate
"all … have six-digit PINs". L-1 makes Stage 2 and 3 safe to overlap: a legacy sign-in in flight during a replacement
cannot mark the new PIN as legacy. No existing credential is invalidated without that approved plan.

## P2-H: six-digit PINs, legacy replacement, same-name race, pool and creation performance

Commits: `3d4dc79` (PIN policy, replacement workflow, hashing outside creation transactions), `be355bc` (same-name
race), `b983bff` (network recovery stale references, 48 px targets), `e472a81` (pool benchmark), `50f64d5` (roster
benchmark), `05f0b79` (UI copy, browser evidence), plus this documentation commit.

### New authentication requirements

| Requirement | Where enforced |
|---|---|
| New/reset real student PIN = exactly 6 digits, leading zeros kept, not `000000`/`123456`-style | `assertStudentPin` (`security/pin-policy.ts`), server side, in `prepareStudentPin` before any transaction |
| Generated PINs: `crypto.randomInt(0, 1_000_000)` padded to 6 | `newAccessCode` (`secrets.ts`) |
| Paths: Add student, individual PIN change, bulk replacement, roster import, East Time member add + reset | `createStudentAction`, `prepareStudentCode`, `prepareStudentCodes`, `prepareRosterPins`, `prepareMemberCode` |
| Existing 4–5 digit PINs still sign in until replaced (no credential is invalidated without the replacement plan) | `signInStudent` unchanged; sign-in form still accepts 4–10 digits |
| Demo PIN `4040`: only on seeded `is_demo` accounts; refused for real accounts | seed only; no creation/reset path accepts 4 digits; browser step "demo PIN 4040 never works for a real account" |
| No plaintext PIN stored, audited or logged; length recorded only as "six-digit yes / unknown" | migration 080; audit metadata holds ids and counts only |
| Teacher passwords | unchanged |
| Student sessions | 12 hours, unchanged |

### Migration 080 (`db/migrations/080_student_pin_policy.sql`)

Additive only: `app_users.pin_six_digit_at timestamptz null` + partial index `app_users_pin_unknown`. Applied to the
local throwaway PostgreSQL 16 and PGlite only. **Not applied to hosted Supabase**; it needs approval like every hosted
migration. Without it the application runs as before: PINs are still validated as six digits, and Sign-in Security says
"migration 080 requires approval" instead of showing readiness.

Status (`PIN_STATUS_SQL`; never derived from `password_hash`):

| Status | Meaning |
|---|---|
| `six-digit` | `pin_six_digit_at` set: PIN generated/validated as six digits after 080, or the student signed in by typing exactly six digits |
| `legacy-short` | a 4–5 digit PIN was typed successfully (`short_code_seen_at`, migration 070) |
| `unknown` | neither; treated conservatively as **needs replacement** |
| `demo` | fictional demo account; excluded from readiness |

### Legacy replacement procedure (staged; teacher or administrator)

1. **Stage 0, before approval:** nothing changes. Hosted accounts keep their PINs.
2. **Stage 1, apply 080 (approved, read-mostly):** follow the hosted upgrade runbook; the migration only adds the
   column. All existing real students show "unknown" or "legacy" (none are six-digit until proven).
3. **Stage 2, passive discovery (optional):** students who sign in with a six-digit PIN are marked six-digit
   automatically; no PIN is changed.
4. **Stage 3, replacement per class, at a time students can receive new PINs:** Sign-in Security → class → "Select
   PINs needing replacement (n)" → "Replace with new 6-digit PINs (n)" → confirm → hand out the new PINs shown once
   (print or copy; they are not shown again). Individual: student page → "New six-digit PIN" → Set PIN.
   Effects: sessions of those students end; identity, XP, characters, grades, submissions and attendance are unchanged;
   audit `security.code.replace` with student ids and counts only. More than one student requires the confirmation
   (server-enforced). Teachers can replace only students in their own classes; administrators any.
5. **Stage 4, launch gate:** the readiness notice must read "all N real student accounts … have six-digit PINs" for
   every class before classroom launch.
6. **Rollback:** the column is ignorable; replaced PINs cannot be restored (by design), so replace only when new PINs
   can be handed out.

**Never** run Stage 3 against hosted Supabase or real students without explicit authorization; this branch did not.

### Same-name race (Part 3)

Lock hierarchy (extends P2-F; acquire in this order, release at commit):

0. advisory `student-group:<first>|<initial>` (lowercased), sorted — **exclusive** for membership writes
   (create, reactivate, rename, roster import), **shared** in sign-in finalize. Roster import takes its roster lock
   (`404_060`) before level 0.
1. advisory `student-login:<bucket>`, sorted
2. `app_users` rows in id order
3. `sessions` / `login_attempts` rows

Finalize re-reads the full active group (`nameCandidates`, limit 13) under the shared lock; if the group grew past 12
or contains any account not verified by this attempt, no session is created and the attempt settles as a network-only
failure (the matched student's account is not charged). Limits 8/120, oversized-group behavior, identical-PIN refusal,
fail-closed sessions and exact refunds are unchanged. Deterministic tests (`tests/name-group-race.test.ts`, real PG):
new account, reactivated account, renamed account, identical PIN, 12→13, concurrent roster import + authentication
(both lock orders, checked through ungranted advisory locks in `pg_locks`), lock-hierarchy source check, and a mutant
(no group revalidation → the race wins) that the tests catch.

### Pool benchmark (Part 4): `RESERVE_TX_CONCURRENCY` with 5-connection pools

`AUTH_BENCH=1 TEST_DATABASE_URL=… node --experimental-strip-types --test tests/auth-pool-benchmark.test.ts`; raw data
`docs/benchmarks/p2h-pool5.json`. Median of 3, sign-in p95 ms / peak connections in use:

| Scenario | 2 | 3 | 4 |
|---|---|---|---|
| class burst, 60 same-name pairs | 1342 / 3 | 1363 / 4 | 1438 / 5 |
| 150 sign-ins, one network | 2280 / 4 | 2351 / 5 | 2278 / 5 |
| 150 sign-ins, three networks | 850 / 4 | 1087 / 4 | 1053 / 3 |

All outcomes identical; unrelated page reads p95 1 ms throughout. **Chosen: 2** — equal or better latency and it
leaves connections for finalize, staff sign-in and pages (4 filled the pool). Unchanged: scrypt concurrency 2, queue
bounds 200/256/256, 3 s wait, 30 s pending expiry, hosted connection limits.

### Creation performance (Part 5)

All creation paths (Add student, roster import, East Time member add/reset and teacher account) hash with bounded async scrypt **before** the transaction (chunks of 8, admitted through the same queue as sign-in,
3 s admission wait, otherwise "busy"), then revalidate authorization, roster state, duplicates and the name group
inside a short transaction. Atomicity, uniqueness and audit unchanged; scrypt parameters unchanged. (The one-time CLI staff initialization in
`production.ts` now hashes asynchronously too; it runs before any sign-in traffic exists.)
`tests/roster-import-benchmark.test.ts` (fictional 150 students, pool 5, page reads every 10 ms, a sign-in every
100 ms), median of 3:

| | 219d5bc | P2-H |
|---|---|---|
| hashing before the transaction | — | 2708 ms |
| commit transaction | 5388 ms | **365 ms** |
| longest event-loop stall | 43 ms | **4 ms** |
| concurrent sign-in p95 | 92 ms | 54 ms |
| page read p95 | 1 ms | 1 ms |

### Network recovery (Part 6)

`clearNetworkLockout` requires the failure count the administrator reviewed; under the bucket lock it re-checks that
the reference row still exists in the window and that newest row and count match, otherwise 409 "This network changed
since the page loaded. Refresh the page and review it again." Admin-only, exact network scope, pending reservations and
audit unchanged. Buttons, checkbox rows and the reason field are ≥ 48 px (browser-measured on iPad emulation).

### Classroom acceptance-test compatibility

`tests/classroom-acceptance-ipad.test.ts` (QA, iPad, Morning Setup branches) needs only the P2-F rewrite already
documented below (`attemptStudentPin` → `signInStudent` with real fictional `app_users` rows). Its account PIN
`482915` is already six digits; `111111` is only typed against an empty candidate list. Any fixture that *creates*
students through `createStudent`/roster import must supply a six-digit PIN (or use `prepareRosterPins`).

### Hosted verification (to do after approval; read-only first)

1. Confirm the hosted schema version and that 080 is absent (read-only query) before applying it.
2. After applying 080 with approval: `select count(*) filter (where pin_six_digit_at is null) from app_users where
   role='student' and not is_demo and active` — expected: all real students (unknown) until Stage 3.
3. On a preview deployment with a **separate** preview database: repeat `scripts/pin-policy-e2e.cjs` steps manually.
4. Physical iPad + Safari: sign in with a leading-zero PIN, confirm the numeric keypad and the 48 px recovery controls.
   **Not done yet** (only Chromium with iPad emulation was used).

### Final verification (P2-H; Node 22.23.5, PostgreSQL 16.15, 2026-12-20)

| Run | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| `npm test` (PGlite; PostgreSQL-only tests skip) | 463 | 399 | 0 | 64 |
| Full suite on real PostgreSQL 16 (`TEST_DATABASE_URL`, concurrency 1) | 463 | **441** | 0 | 22 (opt-in benchmarks only) |
| Auth subset on PostgreSQL (concurrency, mutants, production, hardening, network recovery, sign-in, name-group race, PIN policy, account security, East Time, roster import) | 150 | 128 | 0 | 22 (benchmarks) |
| Contract mutants (PostgreSQL) | 8 | 8 caught | 0 | 0 |
| 1 s threshold: 30 simultaneous same-name sign-ins | 1 | max 925 ms (< 1000), reads p95 1 ms | — | — |
| Benchmarks with `AUTH_BENCH=1` (pool 2/3/4; 150-student roster) | — | run separately, results above | — | — |
| `tsc --noEmit`; `NEXT_TELEMETRY_DISABLED=1 npm run build` | — | exit 0 | — | — |
| Browser: `scripts/pin-policy-e2e.cjs` (`docs/pin-policy/`) | 12 steps | 12 | 0 | — |
| Browser: `scripts/network-recovery-e2e.cjs` (`docs/network-recovery/`) | 18 steps | 18 | 0 | — |

Browsers: Chromium (Playwright) desktop and iPad (gen 7) **emulation**. Not a physical iPad, not Safari.

**Isolated CI (`auth-postgres.yml`) on `a97790d`: failed twice on slow GitHub runners**, assertions unchanged:

| Attempt | Runner hashing floor (60 hashes, concurrency 2) | 30 same-name sign-ins (≤ 1000 ms) | "mixed above the limit" (exactly 120) | Everything else |
|---|---|---|---|---|
| 1 | 1112–1165 ms | 1163 ms ✗ | 120 ✓ | pass (mutants 7/7 in CI's set, regression 0 fail) |
| 2 (rerun) | 1097–1140 ms | 1294 ms ✗ | 118 ✗ | pass |
| previous green run (`57460b0`) | 859–876 ms | pass | pass | pass |

Diagnosis: both tests are CPU-sensitive, and the runner's hashing floor alone exceeded the 1000 ms budget. Under CPU
starvation, attempts waiting near the network limit reach the 3 s wait and return "busy" (records nothing, verifies
nothing), so fewer than 120 failures can be counted. Reproduced locally **on the unchanged baseline `219d5bc`** pinned
to 1 CPU (4 of 4 runs fail both tests: 113–119 counted; slowest sign-in 1.9–2.9 s), and with P2-H at limit 4 and at
limit 2. On 2 CPUs, 10 of 10 runs pass for `219d5bc`, P2-H with limit 4 and P2-H with limit 2. Locally (4 vCPU) every
test passes. Not a regression from P2-H; recorded as an open finding (see the final report). The thresholds were not
relaxed.

### Production / preview database separation

Preview deployments must never point at the production Supabase project. Use a separate preview database (or the
local throwaway PostgreSQL) for any write test; the E2E scripts refuse non-local servers and non-`d404*` databases.
Production environment variables were not changed. Bulk replacement on production happens only in Stage 3 above.

## P2-G: administrator network recovery

**Problem.** Every student on one school network shares the `student:<address>` bucket (limit 120 counted failures in 10
minutes). When a classroom fills it, everyone on that network is locked until failures leave the window. Teachers
can clear an individual student's lockout. Before P2-G nobody could clear a network.

| Piece | Where | Behavior |
|---|---|---|
| `lockedNetworks(q, user)` | `src/lib/security/accounts.ts` | Administrator only. Networks with ≥ `NETWORK_WATCH` (30) counted failures in the window, max 20 rows. Address masked (`198.51.x.x`; IPv6 first two groups). Count, Locked / Near limit, and estimated recovery: when the oldest failures leave the window and the count drops below 120. Each row has an opaque `ref` (the id of its newest counted failure row), so no address is sent to the browser. |
| `clearNetworkLockout(q, user, {ref, reason, confirm})` | same | Administrator only (checked first). `confirm` must be literally `true`. Reason must be 5–200 characters with no control characters. `ref` must be the id of an existing **counted** failure row of a `student:` network. It is validated against `login_attempts`, so pending rows, account rows, staff rows and other buckets are refused. Takes the network's `student-login:<bucket>` advisory lock (step 1 of the lock order, the same lock sign-in reservations take), then `delete … where bucket = $1`. Pending reservations (`pending:student:…`), other networks, `student-name:` accounts and `staff:` / `staff-name:` buckets can never match. Audits `security.network.clear` (actor, time, masked network, reason, number cleared, result `cleared` / `already-clear`). No PIN, password, token or full address is recorded. There is no clear-all. |
| `networkRecoveryAction(payload)` | `src/app/actions/security.ts` | Separate server action. First statement `assertRole('admin')` from the session cookie. The teacher-allowed `securityAction` cannot reach it. Rate-limited with the other security changes (30 per 10 min per administrator). |
| UI | `/teacher/security` (Account Security) | A compact "Network sign-in recovery (administrator)" panel, rendered only for administrators. Table of masked networks. "Clear…" opens an inline form: reason (required), confirmation checkbox naming the network and the count. The button stays disabled until both are present. The result message says how many failures were cleared. |

**No migration.** P2-G uses the existing `login_attempts` and `audit_log` tables.

Tests (`tests/network-recovery.test.ts`, real PostgreSQL, fictional accounts, RFC 5737 addresses):

| Required case | Test | Result |
|---|---|---|
| Admin clears one locked network | clears 120; a correct sign-in on that network then matches | pass |
| Teacher cannot / student cannot | teacher, East Time teacher and student refused by the library (403) and cannot list networks | pass |
| Missing or invalid reason; no confirmation | empty, blank, too short, too long, control character, non-string; `confirm` absent, `false`, `"true"`, `1` | pass |
| Other networks / individual lockouts / staff unchanged | another locked network (120), an account bucket (8), `staff-name:` (5), `staff:` of the **same address** (4): all unchanged | pass |
| In-progress reservations survive | attempt paused between verify and finalize while its network is cleared → pending row untouched → **matched** | pass |
| Concurrent sign-ins safe | 25 correct + 15 wrong attempts racing a clear: outcomes only matched/locked/invalid; network rows = number of `invalid`; no pending left | pass |
| Expired reservations cannot create sessions | reservation aged past 30 s, network cleared, attempt resumes → `invalid/expired`, no session, counted as failures | pass |
| Subsequent wrong attempts count normally | after clearing, 120 wrong attempts → network at 120 → locked again | pass |
| Audit accurate | actor, entity `network` / masked id, `{network, attempts, reason, result}`, timestamp; no address, PIN or token | pass |
| Concurrent recovery requests consistent | 8 simultaneous clears: exactly one `cleared:120`, others `already-clear:0` or "no counted failures"; audited counts sum to 120 | pass |
| Forged references | pending row, account row, staff row, `security:` row, nonexistent, `0`, `-1`, SQL text, raw address, too long, number type | pass |
| No authorization bypass via direct server-action invocation | source structure (admin check first; one call site; teacher path cannot reach it), **and** the browser run below replays the real server-action HTTP request | pass |

Mutation check: removing the library's admin check, or widening the delete to include `pending:` rows, fails 5 of the 11
tests.

**Browser verification** (`scripts/network-recovery-e2e.cjs`, production build via `next start`, local PostgreSQL,
fictional data; results in `docs/network-recovery/E2E_RESULTS.md`). Steps:
1. The admin sees masked networks; the page HTML contains no full address.
2. The form requires a reason and a confirmation.
3. Clearing removes exactly 120 rows. Another network (47), two pending reservations, an account lockout (8) and staff rows (5, 4) are unchanged. The audit row is correct.
4. The teacher page has no network section.
5. The captured server-action request is replayed directly with no UI. It is refused for a teacher, a student and no session ("Not authorized"). It is also refused for an admin with `confirm:false`, with `confirm:"true"`, with no reason, and with forged references (a pending row, an account row, a raw address). After every refused replay, nothing changed and nothing was audited. The same call as the admin clears 120 and leaves the pending rows.

Screenshots (`docs/network-recovery/`): `admin-network-list-desktop.png`, `admin-network-confirm-desktop.png`,
`admin-network-result-desktop.png`, `admin-network-list-ipad.png` (iPad viewport in Chromium; **not** a physical iPad or
Safari), `teacher-security-no-network-section-desktop.png`.

## Final verification (P2-F hardening + P2-G)

| Run | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| PG auth suite: `auth-concurrency`, `auth-p2f-production`, `auth-p2f-hardening`, `network-recovery`, `student-sign-in`, `account-security`, `east-time` | 91 | **91** | 0 | 0 |
| Contract mutants (PostgreSQL) | 7 | 7 caught | 0 | 0 |
| `npm test` (PGlite; PostgreSQL-only tests skip) | 431 | 381 | 0 | 50 |
| `tsc --noEmit`; `npm run build` | — | exit 0 | — | — |
| Browser verification (`scripts/network-recovery-e2e.cjs`) | 16 steps | 16 | 0 | — |

## Reproducing the authentication tests (independent reviewers)

All of these use fictional data and a throwaway PostgreSQL. None needs hosted Supabase, Vercel, secrets or real student
data.

**Option A: GitHub Actions (no local setup).** `.github/workflows/auth-postgres.yml` runs on Node 22 with a `postgres:16`
service container: TypeScript, the PostgreSQL auth suite, the contract mutants and the full PGlite regression. Start it
from Actions → `auth-postgres` → Run workflow, on any branch that contains the file. It also runs on pushes to
`feature/auth-*` that change authentication files. It has `contents: read` only, no secrets and no deploy step. Vercel
deployment opt-outs in `vercel.json` are unchanged. Timing assertions (e.g. 30 same-name sign-ins within 1.0 s) were
calibrated on a 4-vCPU machine. On a slower runner, read the diagnostics before treating a timing failure as a logic
failure, and do not change the thresholds. A diagnostic step prints the runner's raw hashing floor: 60 hashes at
concurrency 2, which is the unavoidable part of that test. The mutant and regression steps run even if a timing test fails.

First CI run (`a41f34b`, GitHub-hosted `ubuntu-latest`): TypeScript passed; PostgreSQL auth suite **90/91**. The one
failure was "30 same-name sign-ins within 1.0 s" (slowest 1192 ms on the runner; 940–956 ms on the 4-vCPU container). Every
correctness, race, deadlock, recovery and authorization test passed. The flood test showed reads p95 2 ms; 150 at once
completed in 3036 ms.

Second CI run (`57460b0`): **all green**.

| Step | Result |
|---|---|
| Runner hashing floor | 850–876 ms |
| PostgreSQL auth suite | **91/91** (30-pair test slowest 913 ms) |
| Contract mutants | 7/7 caught |
| Full regression | 431 tests, 380 pass, 0 fail, 51 skipped |

So the runner speed decides that one timing test, in either direction.

**Option B: local, Linux with PostgreSQL 16 server binaries** (Debian/Ubuntu: `apt-get install postgresql-16`):
```bash
export PATH=/path/to/node22/bin:$PATH        # Node 22.x (package.json engines)
npm ci
scripts/throwaway-postgres.sh start          # initdb in /tmp/d404-throwaway-pg, port 55432, trust auth, localhost only
export TEST_DATABASE_URL=postgres://d404test@localhost:55432/postgres
node --experimental-strip-types --test --test-concurrency=1 \
  tests/auth-concurrency.test.ts tests/auth-p2f-production.test.ts tests/auth-p2f-hardening.test.ts \
  tests/network-recovery.test.ts tests/student-sign-in.test.ts tests/account-security.test.ts tests/east-time.test.ts
node --experimental-strip-types --test --test-concurrency=1 tests/auth-contract-mutants.test.ts
env -u TEST_DATABASE_URL npm test            # whole repository on embedded PGlite
npx tsc --noEmit && npm run build            # build rewrites 3 art files; `git checkout` them afterwards
scripts/throwaway-postgres.sh stop && rm -rf /tmp/d404-throwaway-pg
```

**Option C: local, Docker:** `docker run --rm -d -p 55432:5432 -e POSTGRES_USER=d404test -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16`.
Then use the same commands as option B, starting from `export TEST_DATABASE_URL=…`.

**Browser verification of P2-G:** follow the usage block at the top of `scripts/network-recovery-e2e.cjs`. It needs a
local `d404*` database seeded with `npm run db:setup`, a production build, and `next start` with a fictional
`ADMIN_PASSCODE`. The script refuses any non-local database or server.

`--test-concurrency=1` matters: the timing tests measure one scenario at a time. Each test creates its own database
(`d404_test_*`) on the throwaway server.

## Integration conflicts (documented only; no other branch was modified)

Checked by trial merges in a scratch worktree (discarded) against the remote branches as of this commit:

| Branch (tip) | Contains | Textual conflicts with this branch | Semantic conflict |
|---|---|---|---|
| `feature/classroom-acceptance-tests` (`94fd2d6`) | QA package | `vercel.json` | `tests/classroom-acceptance-ipad.test.ts` imports `attemptStudentPin` |
| `feature/student-ipad-p2` (`4d6b3a8`) | QA + iPad | `vercel.json`, `HANDOFF.md` | same test file |
| `feature/morning-setup` (`c56a6ee`; was `60f95fd`, its new commits touch no auth file) | QA + iPad + Morning Setup | `vercel.json`, `HANDOFF.md` | same test file |
| `feature/teacher-cockpit-redesign` (`f627162`) | base of this branch | none (fast-forward) | none |

Resolution, for whoever integrates:
1. **`vercel.json`.** Keep the union of every `git.deploymentEnabled` opt-out:
   - `feature/classroom-acceptance-tests`
   - `feature/student-ipad-p2`
   - `feature/morning-setup`
   - `feature/auth-p2f-implementation`

   Keep `regions: ["iad1"]`.
2. **`HANDOFF.md`.** Keep both histories in full. Put the most recent work first and delete nothing from either side.
3. **`tests/classroom-acceptance-ipad.test.ts`.** `attemptStudentPin(db, candidates, pin, net, undefined, gate)` no longer exists.
   - Rewrite each call as `signInStudent(db, candidates, pin, net, { tokenHash, confirm: gate })`.
   - The candidates must be **real fictional `app_users` rows**, because finalize re-reads them `FOR SHARE`. Use the pattern in `tests/student-sign-in.test.ts`: `accountsDb()` plus `account(db, name, pin)`.
   - Result statuses are unchanged (`matched` / `invalid` / `locked` / `busy`, plus `invalid` reasons).
   - Keep every assertion's meaning; do not weaken any.
4. No other file changed on those branches overlaps this branch: `auth.ts`, `student-sign-in.ts`, the security pages and the actions are untouched there since `f627162`.

## P2-F hardening after the independent review (Part 1 of the P2-F hardening / P2-G authorization)

The review document itself (`Dungeon_404_P2f_Independent_Security_Review.md`) was not available in this environment;
the findings were addressed as described in the authorization (verdict CONDITIONAL PASS, no critical/high/medium).

| Finding | Change | Regression test (`tests/auth-p2f-hardening.test.ts`, real PostgreSQL) |
|---|---|---|
| 1. Expiry-boundary deadlock: the expired-reservation UPDATE locked rows in planner order while `settle()`/`reservationLive()` lock in id order | `expireReservations()` locks the expired rows `ORDER BY id FOR UPDATE` in a CTE, then converts them. Every `login_attempts` row lock in the sign-in path is now taken in ascending id order (step 3 of the unchanged lock hierarchy). | Deterministic interleaving (blocker → `settle` queued → `reserve` expiring the same rows), both bucket/id layouts. **Reproduces `40P01` on the old statement in both layouts**; passes now. Plus 8 rounds of 12 settles racing 12 reserves on the same expiring buckets: no error, exact counts. |
| 2. Hash capacity held during the up-to-3 s reservation wait | Hash admission (`admitHashJobs`, 256 jobs, 2 concurrent) is claimed **after** `reserve()` succeeds. If it is then refused, `settle(res, [])` refunds only this attempt's own live rows by exact id (an own row that already expired stays a failure) and the answer is "busy" (not counted). New synchronous bound `RESERVE_QUEUE_MAX = 256` attempts in the reservation stage (one unit per attempt, whatever its candidate count) keeps a flood off the database, as the old pre-reserve admission did. New `RESERVE_TX_CONCURRENCY = 4` reservation transactions per process: same-network attempts serialize on the advisory lock anyway; queuing them in memory stops them parking pooled connections on that lock. | 22 same-name attempts × 12 candidates waiting on full account buckets hold **0** hash admissions and 22 reservation slots; 3 unrelated 12-candidate sign-ins all match during the wait (failed with the old order: they were "busy"). Capacity refused after reserving: other attempts' pending rows and counted failures untouched. Flood of 296 reserves: exactly 256 enter, all busy, nothing recorded. |
| 3. Same-name peer changed during verification | Unchanged: every candidate is revalidated FOR SHARE; any change → no session. Accounting refined only where safe: if **only a peer** changed and the matched account is exactly as verified (the PIN was proven correct for an unchanged account), keep the network failure and refund the accounts (same as the identical-PIN row). If the matched account itself changed, keep network + matched account (as before). Wrong PINs never reach this path, so the account limit is not weakened. | Peer PIN reset / peer now identical (ambiguous) / peer deactivated → `invalid/changed`, no session, network 1, accounts 0; ambiguous case still refused on retry. Matched account reset / deactivated → network 1, account 1. |
| 4. `tests/weekly-awards.test.ts` random username | `'award-other-' + crypto.randomUUID().slice(0, 8)` (20 characters, always valid). Production validation unchanged; assertions unchanged. | `npm test` |

Mutation check: reverting each change (unordered expiry UPDATE; admission before reserve; old peer accounting) makes the
corresponding hardening tests fail; restoring them makes them pass.

Measured on this run's container (4 vCPU, new VM; raw floor 60 hashes at concurrency 2 = 898–963 ms):

| Measurement | 26a4e1d on this VM | After hardening |
|---|---|---|
| 2000 wrong attempts, one network: unrelated reads p95 | 426–546 ms (fails the 500 ms check on this VM in 3/7 runs) | **1–3 ms** |
| 2000 wrong attempts: RSS growth | +91 MB | +3 to +5 MB |
| 30 same-name pairs, slowest sign-in (threshold 1.0 s) | 963–1010 ms | 940–952 ms |
| 150 at once | — | 2352–2478 ms, all matched, reads p95 1 ms |

The 1.0 s same-name threshold has ~50–100 ms of headroom over the raw hashing floor on this VM for both versions; it
was not changed.

| Run (hardening) | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| PG auth suite: `auth-concurrency`, `auth-p2f-production`, `auth-p2f-hardening`, `student-sign-in`, `account-security`, `east-time` | 80 | 80 | 0 | 0 |
| Contract mutants (PostgreSQL) | 7 | 7 caught | 0 | 0 |
| `npm test` (PGlite) | 420 | 379 | 0 | 41 (need PostgreSQL) |
| `tsc --noEmit`, `npm run build` | — | exit 0 | — | — |

## P2-F implementation results (2026-12-20, Node 22, PostgreSQL 16, 4-vCPU container)

| Run | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| `tests/auth-concurrency.test.ts`, real PostgreSQL, **production code** | 38 | **38** | 0 | 0 |
| P2-F production + existing auth tests on PostgreSQL (`auth-p2f-production`, `student-sign-in`, `account-security`, `east-time`) | 31 | 31 | 0 | 0 |
| Contract mutants | 7 | 7 caught | 0 | 0 |
| `npm test` (whole repository, PGlite) | 409 | 378 | 1 (pre-existing flake, below) | 30 (need PostgreSQL) |

The one `npm test` failure is `tests/weekly-awards.test.ts` (untouched since `f627162`): its fixture builds a username
from `'award-other-' + Math.random()`, which exceeds the 32-character limit about 0.3% of the time. The file passed 3/3
reruns. Not fixed here (outside P2-F scope).

**Marginal threshold, reported as measured:** "30 same-name sign-ins within 1.0 s" passed in the final run (slowest
916 ms) and in 6/6 isolated reruns (928–966 ms), but failed once (1132 ms) before the reservation round trips were
reduced. 60 hashes at two at a time are ~840 ms of unavoidable work on this machine (27.7 ms per hash), so the margin is
under 160 ms. On one CPU the target is not reachable (about 2.0 s) at any concurrency.

### Production modules

| Module | What it does |
|---|---|
| `src/lib/secrets.ts` | `verifySecretAsync`, `hashSecretAsync`: asynchronous scrypt, **at most 2 at once per process** (`SCRYPT_CONCURRENCY`); `admitHashJobs` admits at most 256 hash jobs per process before answering "busy". |
| `src/lib/security/login-locks.ts` | Lock order, reservations (`pending:` rows in `login_attempts`, no migration), bounded wait outside transactions (3 s, 200 waiters per process), settle by exact row id, 30-second expiry. |
| `src/lib/security/student-sign-in.ts` | `signInStudent`: reserve → verify (no transaction, lock or connection held) → finalize (candidates re-read `FOR SHARE` in id order, reservation still live, session inserted, reservation settled). The authoritative refund matrix is in its header comment. |
| `src/lib/security/sessions.ts` | `createVerifiedSession` (staff and East Time accounts), `createDemoSession` (demo cards): the session row is inserted only after an atomic recheck. |
| `src/lib/security/accounts.ts`, `east-time/core.ts`, `app/actions/teacher.ts`, `intake/enrollment.ts` | Every credential change hashes first (`prepare*`), then a short transaction with ordered locks; deactivation locks the account row first. |

### Lock order (all sign-in and credential transactions)

1. advisory `student-login:<bucket>` locks, sorted (one statement; `unnest` reads a pre-sorted array in order)
2. `app_users` rows in id order (`FOR UPDATE` to change a credential or status; `FOR SHARE` to create a session)
3. `sessions` and `login_attempts` rows

No hashing while any of them is held. Deactivations take only step 2 (they never touch attempt counts).

### Multi-instance Vercel: what is per process and what is global

| Limit | Scope | Effect of several instances |
|---|---|---|
| 8 failures per account, 120 per network, in 10 minutes | **Database** (advisory locks + rows) | Exact across all instances. Reservations from every instance count. |
| Pending-reservation expiry (30 s) and "expired attempts cannot sign in" | **Database** (`now()`) | Exact across instances; any instance converts another's expired rows. |
| Atomic revalidation at session creation | **Database** (row locks) | Exact across instances. |
| 2 simultaneous hashes, 256 admitted hash jobs | Per process | N instances run up to 2·N hashes at once. This is a CPU and latency bound per instance, not a security control. |
| 200 waiting sign-ins, 3-second wait | Per process | Each instance waits independently; a busy reply is never counted, so nothing is weakened. |

The database connection pool (`DB_POOL_MAX`, default 5 per instance) is per instance too. Waiting and hashing hold no
connection, so the pool is used only for the short reserve and finalize transactions.

### Measurements: pre-P2-F code vs P2-F, same machine, same day

Throwaway local PostgreSQL 16, pool 15. "1 CPU" pins the Node process with `taskset -c 0`; PostgreSQL still had all
four cores. These are **local container measurements, not Vercel or Supabase**. Raw data:
`docs/benchmarks/p2f-implementation-{4cpu,1cpu}.json`.

| Scenario | Code | 4 CPU: slowest sign-in · unrelated read p95/max · event loop blocked | 1 CPU: slowest · unrelated p95/max · blocked |
|---|---|---|---|
| 30 same-name pairs | pre-P2-F | 1971 ms · 990/990 ms · 1800 ms | 1868 ms · 1038/1038 ms · 1684 ms |
| | **P2-F** | **896 ms · 1/57 ms · 5 ms** | 2055 ms · 5/106 ms · 258 ms |
| 150 at once | pre-P2-F | 4407 ms · 3995/3995 ms · 3633 ms | 4794 ms · 4263/4263 ms · 4005 ms |
| | **P2-F** | **2238 ms · 0/232 ms · 21 ms** | 5347 ms · 5/398 ms · 680 ms |
| 150 over 3 s | pre-P2-F | p95 2039 ms · 517/942 ms | p95 2423 ms · 963/1087 ms |
| | **P2-F** | **p95 46 ms · 1/9 ms** | p95 1862 ms · 5/16 ms |

Every burst signed in every student. On one CPU P2-F finishes a 150-student burst about 0.55 s later than the old code
(5.3 s vs 4.8 s: the asynchronous path costs a little CPU), but unrelated pages stay responsive (398 ms worst vs 4.3 s).
Raw scrypt on this machine today: 884 ms per 60 hashes at limit 2 (4 CPU), ~1.9 s at any limit on 1 CPU; an unbounded
burst delays other threadpool work by up to 1.9 s on 1 CPU, the bound keeps that to 8 ms.

From the PostgreSQL suite (4 CPU): 400 wrong PINs → exactly 120 counted (120 invalid, 136 locked, 144 busy); 2000 wrong
PINs → 2.3 s, RSS +4 MB, unrelated reads p95 297 ms; reset races 0/100; deactivation races 0/100; opposite-order bulk
resets 0 deadlocks (0.47–0.99 s including hashing, write transaction 26 ms for 30 codes); bulk reset vs old-PIN
sign-ins 0 stale sessions; teacher recovery races 0; killed connection → next attempt 188 ms.

**Saturated network (decision 6, unchanged):** with 115 prior failures, 30 legitimate + 10 wrong attempts at once gave
exactly 5 more failures; 14 students signed in and 16 were refused as *locked* (never charged, never shown "wrong PIN").
Once 120 failures are counted, the network is closed for the rest of the 10 minutes; P2-G is the remedy.

# Harness phase (`bf6dcb4`, before P2-F)

## Files

| File | Purpose |
|---|---|
| `tests/auth-concurrency.test.ts` | The regression suite (38 tests). |
| `tests/auth-checks.ts` | Deterministic contract checks shared by the suite and the mutant tests. |
| `tests/auth-harness.ts` | Implementation selector, fictional enrollment, instrumentation. **Defines the P2-F contract** (exported names). |
| `tests/p2f-reference.ts` | **Test-only reference model** of P2-F. Proves every requirement is satisfiable and gives measured targets. Never imported by `src/`. |
| `tests/auth-contract-mutants.test.ts` | Seven deliberately broken reference variants; each must fail the check written for its defect. |
| `tests/auth-benchmark.test.ts` | Decision-5 benchmark: production vs reference at concurrency 2 and 3 (opt-in, `AUTH_BENCH=1`). |
| `tests/auth-p2f-production.test.ts` | Production paths the harness does not cover: expired reservations, individual and East Time resets, staff disable/reset, lockout clear vs reservations, stale own-password change. |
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

`AUTH_IMPL`: `current` (f627162; only on a checkout without P2-F, such as `bf6dcb4`), `reference` (the test-only model), or unset (production P2-F once it exports the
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
