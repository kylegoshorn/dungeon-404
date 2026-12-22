# Test results · classroom experience sprint (Phase J)

Run on 22 Dec 2026 in an isolated cloud container. Environment:
- Node 22.23.5; Playwright 1.63.0 (Chromium 158, WebKit 26.6);
- PGlite (embedded) and a throwaway local PostgreSQL 17;
- fictional data only.

No hosted database, production system or real student information was used.

> **Browser emulation is not a physical iPad.** "iPad portrait" means a 768×1024 viewport and "iPad landscape" a 1024×768 viewport in Playwright's Chromium and WebKit. WebKit is Safari's engine but not iPadOS Safari. Touch hardware, the on-screen keyboard, VoiceOver, school Wi-Fi and the projector are **not** covered; see `ACCEPTANCE_GUIDE.md` §C.

## Summary
| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | pass |
| Production build (`next build`, telemetry disabled) | pass |
| `npm audit --omit=dev --audit-level=high` / `npm audit` | 0 / 0 vulnerabilities |
| Full suite on PGlite (`node --test tests/*.test.ts`, 113 files) | **619 tests: 541 pass, 0 fail, 70 skipped, 8 todo** |
| Full suite on PostgreSQL 17, file by file | **619 tests: 589 pass, 0 fail, 22 skipped (opt-in benchmarks only), 8 physical-only TODO**; all 48 PostgreSQL-only tests ran (113 files, one database per test) |
| Launch migration rehearsal (`scripts/rehearse-hosted-upgrade-launch.sh`, PG17) | **33 passed, 0 failed** |
| Release-candidate migration rehearsal from `ab6e745` (PG17) | **47 passed, 0 failed** |
| Browser matrix, first pass (15 scripts × engines × viewports) | **69 / 76 runs passed** |
| Browser matrix after investigation | **76 / 76** (two defects fixed; two intermittent failures recorded) |

## Skipped and TODO tests (PGlite run)
| Count | Reason |
|---|---|
| 48 | Need a real PostgreSQL (`TEST_DATABASE_URL`): concurrency, row locks, parallel connections. **These run in the PG17 pass below.** |
| 22 | Authentication benchmarks, opt-in (`AUTH_BENCH=1`) |
| 8 | TODO, physical-only: IPAD-01, -03/-04, -06, -10…-13, -15, TCHR-15; DAY-16/TCHR-07 (hosted schedule changes); GRAD-08 (real Canvas gradebook). Listed in `ACCEPTANCE_GUIDE.md` §C. |

## New and changed tests this sprint (all in the full suite above)
| File | Tests | Covers |
|---|---|---|
| `student-registration` | 13 (1 PG-only) | Phase A registration, locks, codes, duplicates, seats, QR, PG17 lock race, character creation |
| `classroom-management` | 6 | Phase B: template, archive/restore, quarter authority, isolation |
| `academic-calendar` | 5 | Phase C: exceptions, previews, shifts, history, timezone |
| `school-dates` | 7 | Date regression: pinned clocks, launch-day dates |
| `cookbook` | 9 | Reorder model, scopes, undo, privacy, versioning, backup/restore |
| `morning-setup-scopes` | 4 | Three scopes through lock, stale refusal, note privacy |
| `teach-live-excuse` | 2 | Bell Work Excused batch and undo, refusals |
| `auto-class` | 4 | Automatic, manual and pinned selection; Wednesday, delay, DST, overlap |
| `cfu-timer` | 5 | Presets, server expiry, auto and early reveal, duplicate guard, reconnect |
| `rehearsal` | 5 | Read-only fingerprint, launch day, Wednesday, holiday, weekend, authorization |
| `navigation` | 10 | Five workspaces, groups, links |

## Browser matrix (Playwright; fresh fictional database per run)
Viewports: portrait 768×1024, landscape 1024×768, desktop 1440×900 (where the script supports it).

| Script | Covers (spec Phase J items) | Runs | First pass | Final |
|---|---|---|---|---|
| enrollment-browser | Self-registration, locks, character creation, duplicate safety, Bell Work, XP, Ascension | C/W × P/L | 3/4 | 4/4 + 6/6 repeat |
| classrooms-browser | Six-class setup, archive, transitions | C/W × P/L/D | 6/6 | 6/6 |
| calendar-browser | Calendar exceptions and previews | C/W × P/L/D | 6/6 | 6/6 |
| cookbook-browser | Drag and drop, scopes, history, private notes | C/W × P/L/D | 6/6 | 6/6 |
| morning-scopes-browser | Morning Setup scoped edits and lock | C/W × P/L/D | 6/6 | 6/6 |
| morning-setup-browser | Morning Setup (existing) | C/W × P/L/D | 5/6 | 6/6 (flaky) |
| teach-live-browser | Simplified Teach Live, 6th grade, Project Help, excused | C/W × P/L/D | 3/6 | 6/6 |
| unified-cockpit-browser | Cockpit, five workspaces, projector | C/W × P/L/D | 5/6 | 6/6 |
| class-selection-browser | Automatic class, manual override, CFU auto class (clock pinned to 5 Jan 2027 9:20) | C/W × P/L | 4/4 | 4/4 |
| cfu-timer-browser | CFU countdown on teacher, projector and student; expiry; early reveal; reconnect | C/W × P/L | 4/4 | 4/4 |
| rehearsal-browser | Rehearsal mode | C/W × P/L | 4/4 | 4/4 |
| lockout-recovery-browser | Lockout recovery (security) | C/W × P/L/D | 6/6 | 6/6 |
| student-ipad-browser | Student iPad Bell Work timing and submission | C/W × P/L | 4/4 | 4/4 |
| bell-hall-landscape-browser | Bell Work with H.A.L.L. on iPad | C/W × P/L | 4/4 | 4/4 |
| prompt-a-interface | Checkpoint and music accessibility (existing) | C/W × P/L | 3/4 | 4/4 (flaky) |

C = Chromium, W = WebKit, P/L/D = portrait / landscape / desktop.

### Failures found and what was done
1. **Defect, fixed** (`src/app/teacher/bell-work/enrollment-review.tsx`).
   - What happened: after **Apply reviewed changes**, the "Saved: 1 added" confirmation disappeared once the page refresh landed, because the emptied list unmounted it.
   - How it showed: enrollment Chromium portrait failed in 1 of 1 matrix runs, 2 of 7 repeat runs before the fix, and 0 of 6 after.
   - Fix: the confirmation now stays visible.
2. **Test race, fixed in the scripts; assertions unchanged** (teach-live and unified-cockpit, WebKit).
   - What happened: `page.goto` ran while the attendance undo's `router.refresh()` was still in flight. WebKit reports that refresh as a navigation, which cancelled the goto.
   - How it showed: 4 WebKit failures in the matrix.
   - Fix: the scripts wait up to 10 s for the network to go idle before navigating. 4/4 pass after.
3. **Layout defect, fixed** (Classroom Management quarterly checklist). The shared `.list li` flex rule split each sentence into columns. Found in the screenshot review; the classrooms check was re-run after the fix.
4. **Intermittent, not reproduced; recorded rather than masked.** Each failed once and passed on an identical rerun:
   - `prompt-a-interface` WebKit landscape: "H.A.L.L. visible while writing music review" (a 150 ms focus-hold check);
   - `morning-setup-browser` WebKit portrait: a "7th: Confirmed." message not seen within 30 s after reload.

   Neither script nor the code it covers changed in this sprint, except the new portrait viewport for morning-setup.

## Not run here
- `class-selection-browser` is not in the generic CI matrix because it needs the clock-shift preload. It is run locally (above) and its logic is covered in CI by `auto-class`.
- The physical iPad, school Wi-Fi, projector, VoiceOver and real Canvas checks: `ACCEPTANCE_GUIDE.md` §C.
- No hosted migration, deployment or production data check; those need the teacher's authorization.
