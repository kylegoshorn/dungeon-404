# Requirement matrix · Classroom Experience and January Launch sprint

Status key:
- **Done**: implemented and verified by automated tests or browser checks on fictional data.
- **Partial**: implemented with a stated gap.
- **Blocked**: cannot be done without something outside this sprint's authority.
- **Unverified**: implemented, but needs a physical device, the real network or the teacher's real data to confirm.

Browser checks ran in Chromium and WebKit (Playwright) at iPad portrait 768×1024 and landscape 1024×768 viewports. **That is emulation, not a physical iPad.**

## Phase A — Enrollment and character creation (`4794779`)
| Req | Status | Evidence / note |
|---|---|---|
| A1 Create Your Crawler under Enter the Dungeon, cinematic login kept | Done | `enrollment-browser`; screenshots |
| A1 Only first name, last initial, code, PIN + confirmation | Done | `student-registration` "input validation… no other personal data" |
| A1 Existing hashing, sessions, rate limits; no unauthorized class; no overwrite | Done | Same suite: lock, code, repeated request id, never overwritten |
| A1 Duplicate names | Done | "same name with another PIN is fine; same PIN flagged" |
| A2 Enrollment workspace: open, lock, lock all, open all (typed), codes, QR, pending, approve/reject, seats, counts | Done | `student-registration`, `enrollment-browser` |
| A2 Deactivate via existing workflows | Done | Linked to Student Management (unchanged) |
| A2 Locked by default; server-side; concurrent | Done | PG17 row-lock race test (`skip` on PGlite; runs on PG17) |
| A2 Regenerate invalidates; existing students sign in while locked; pending has no access; PINs never shown | Done | Tests and browser |
| A3 Identity, race, look, preview, confirm, dashboard; resumable; no duplicate rewards | Done | "character creation: resume markers…" test; browser |
| A3 Select an available race at creation | Partial (by design) | Races unlock at level 3 under the approved rules. The step shows the gallery with unlock levels; an administrator may set **Race unlock level** = 1. That setting stays administrator-only, as directed. |
| A3 Optimized for physical iPads | Unverified | Emulated portrait and landscape pass; physical iPad in `ACCEPTANCE_GUIDE.md` P1–P2 |
| A4 15-step scenario and the edge cases | Done | `enrollment-browser` runs the 15 steps; edge cases in `student-registration` |

## Phase B — Quarterly classroom management (`eec8781`)
| Req | Status | Evidence / note |
|---|---|---|
| B1 Six-class template (8.1 … 6.6), configurable; shared curriculum per grade, separate rosters | Done | `classroom-management` |
| B1 Roster import optional | Done | Unchanged, linked as optional |
| B2 One obvious place: create, manage, enrollment, students, seating, schedules, transitions | Done | My Classes group; `classrooms-browser` |
| B3 Transition checklist: grades export, archive, new classes, carry forward, fresh codes, open registration | Done | Checklist on Classroom Management (grade export step added in Phase K); Quarterly Setup wizard (existing) |
| B3 No automatic deletion; retention unchanged | Done | Archive only; tests |
| B4 Teacher does routine operations without switching accounts; sensitive operations admin-only; isolation audited | Done | Permission matrix in `PHASE_B…md`; `classroom-management` (other-teacher refusals) |

## Phase C — Academic calendar (`eec8781` → `eb74457`)
| Req | Status | Evidence / note |
|---|---|---|
| C1 Semester and quarter dates, months, single/multi/range selection, mark, edit, remove, preview | Done | `academic-calendar`, `calendar-browser` |
| C1 All nine exception types; weekends off; closure vs modified schedule | Done | Same |
| C2 Cancelled lesson moves to the next instructional day, with preview; history preserved; school timezone; no preloaded district calendar | Done | Same; reuses `editQuarterCalendar` |

## Phase D — The Anarchist's Cookbook (`39f77b3`)
| Req | Status | Evidence / note |
|---|---|---|
| D1 Grade, world, week selectors; sequence, dates, status; search/filter; import; editing; notes; export/backup | Done | `cookbook` tests (9), `cookbook-browser` (12) |
| D2 Drag and drop plus keyboard and ↑/↓; dates update; identities and associations kept; preview; undo | Done | Same. Drag is disabled while a filter is active (↑/↓ still work). |
| D3 Today only / current quarter / permanent, with an explicit choice for the active quarter | Done | `cookbook`, `morning-setup-scopes` |
| D4 Private notes at the top of the editor and Morning Setup; never on student, projector, API or export | Done | Privacy tests and projector HTML check |
| D5 Edit display fields; private vs student-visible marked; preview before publishing | Done | `cookbook-browser` |

## Phase E — Morning Setup (`55d6118`)
| Req | Status | Evidence / note |
|---|---|---|
| Steps 1–8 (review three grades, notes on top, choose lesson, edit, scope, preview, lock) | Done | `morning-setup-scopes` (4), `morning-scopes-browser` (6) |
| Existing overrides, pacing, expected answers, guidance, history kept | Done | Existing `morning-setup-browser` and tests still pass |
| One page, no admin navigation | Done | — |

Limitation: save and lock are two server actions (see `PHASE_E…md`).

## Phase F — Teach Live (`af997b7`)
| Req | Status | Evidence / note |
|---|---|---|
| F1 Exactly five workspaces; Attention folded into Teach Live | Done | `navigation` test; `teach-live-browser` |
| F2 Class selector above the seating chart with automatic, manual and return; 26 seats | Done | `auto-class`, `class-selection-browser` |
| F3 Award XP, Bell Work Excused, Project Help; no attendance action | Done | `teach-live-excuse`, browser |
| F4 6th grade: XP + Project Help only, Typing.com reminder, no Bell Work XP | Done | Browser and tests |

## Phase G — Automatic class selection (`9927b2d`, `54e9e2a`)
| Req | Status | Evidence / note |
|---|---|---|
| One schedule for Teach Live, CFU, projector; standard, Wednesday, delay, custom, exceptions, manual, return; Indianapolis time | Done | `auto-class` (pinned clocks, DST) |
| Never switches an active CFU or pending action silently; override indicated | Done | Same; `class-selection-browser` |
| Broadcast | Done (not applicable) | Broadcast is school-wide music; its projector remote follows the schedule |

## Phase H — CFU (`61d63e8`)
| Req | Status | Evidence / note |
|---|---|---|
| H1 Countdown, default 30, presets 15/30/45/60; on teacher, projector and student; server time; reconnect; hidden until end; auto and early reveal; expired state; no duplicates | Done | `cfu-timer` (5), `cfu-timer-browser` (4) |
| H1 Sync across real devices on school Wi-Fi | Unverified | `ACCEPTANCE_GUIDE.md` P4–P5 |
| H2 Auto class, override, pinning | Done | `auto-class` |
| H3 OASIS library verified, with counts by grade, world, lesson and type | Done | 115 lessons, 460 questions, identical to the source (counts in `PHASE_H…md`); no import needed |

## Phase I — Rehearsal (`1535f58`)
| Req | Status | Evidence / note |
|---|---|---|
| Simulate date, class, Bell Work, Morning Setup lesson, CFU, onboarding steps, progression | Done | Rehearsal page (read-only transaction); `rehearsal` (5), `rehearsal-browser` |
| Classroom displays and live CFU and onboarding sessions | Partial | The read-only preview shows what the display and CFU would contain. Live sessions with fictional students run in the **local sandbox** (`scripts/rehearsal-sandbox.sh`). A hosted sandbox would need a second database, which the spec allows documenting instead of buying. |
| No real data changed; explicit indicators; no bypass | Done | 10-table fingerprint test; banner; sandbox refuses hosted variables |

## Phase J — Regression
See `TEST_RESULTS.md`, which gives exact numbers, skips and failures for each item in the spec list.

| Item | Status |
|---|---|
| Unit and integration tests, PostgreSQL integration, authorization, migrations, tsc, build, audit, Chromium, WebKit desktop, iPad portrait and landscape (emulated) | Done — results in `TEST_RESULTS.md` |
| Physical iPad, school Wi-Fi, projector | Unverified — `ACCEPTANCE_GUIDE.md` §C |
| Production migration | Rehearsed (33/0 and 47/0); **not executed**, which needs the teacher's authorization |

## Phase K — Handoff
| Item | Status |
|---|---|
| 1–3 Branch, SHA, checkpoints, summary | Done — `HANDOFF.md` |
| 4–6 Screenshots: teacher, registration and character, iPad portrait/landscape | Done — `docs/classroom-experience/screenshots/` (emulated) |
| 7 Test results | Done — `TEST_RESULTS.md` |
| 8 Migration requirements | Done — `PRODUCTION_MIGRATION_100_102.md` |
| 9 Security and privacy review | Done — `SECURITY_REVIEW.md` |
| 10 Remaining physical tests | Done — `ACCEPTANCE_GUIDE.md` §C |
| 11 Deploy and rollback | Done — `DEPLOYMENT.md` |
| 12–15 Guides | Done — `TEACHER_QUICK_START.md`, `FIRST_DAY_ENROLLMENT.md`, `QUARTERLY_TRANSITION.md`, `CURRICULUM_AND_COOKBOOK.md` |
| 16 Sanitized Gemini package | Done — `GEMINI_REVIEW_PACKAGE.md` (ZIP built locally, not committed) |

## Blocked (needs the teacher)
- Running the production migration, deploying and merging. These are deliberately not done; they need explicit authorization.
- All physical-device, network and projector checks.
