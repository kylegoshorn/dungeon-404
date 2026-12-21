# Classroom acceptance evidence matrix

## January release candidate results (December 21, 2026)

Integrated branch `feature/january-release-candidate`: Unified Teacher Cockpit `b9d49ca` + Authentication `b59c065` + Ascension `1806d75`, Next.js 16.4.6. All runs used Node 22 with fictional data only, on isolated PostgreSQL 16 (16.15, throwaway, port 55432) or PGlite, against a local production build. No hosted database, no deployment and no external Gemini service were used.

**Result key:** **Pass**: the behavior is exercised against the integrated application by DB-backed tests and/or a real browser. **Partial**: part of the behavior is automated, and the rest is a physical or hosted gate. **Physical**: only the January 4 rehearsal can verify it. **Hosted**: needs separately authorized hosted access. A Pass here is automated evidence, not classroom acceptance. Physical iPad Safari, the projector, school Wi-Fi and classroom audio were **not** tested.

Browser runs (local, Playwright 1.63, Chromium and WebKit 26.6):
- student-ipad-browser and prompt-a-interface: portrait/landscape × 2 engines (8/8 pass);
- morning-setup, teach-live and unified-cockpit: desktop/tablet × 2 engines (12/12 pass);
- lockout-recovery: tablet × 2 engines (2/2 pass);
- Ascension e2e: 10/10 scenarios × 2 engines.

The CI workflow `release-candidate-browser.yml` runs the same matrix.

Note: student-ipad-browser submits for real against the local server. Its late and closed screens use intercepted fictional display responses. The real late and closed rules come from the DB-backed tests named in each row.

| ID | RC result | Evidence on the integrated branch | Remaining |
|---|---|---|---|
| DAY-01 | Pass | current-period.test; cockpit browser opens in the detected period, with manual override | Real bell times on Jan 4 |
| DAY-02 | Pass | morning-confirm.test; morning-setup-browser (confirm and lock today's lesson) | — |
| DAY-03 | Pass | shared-projector.test; cockpit browser (one projector window reused) | Physical projector |
| DAY-04 | Partial | student-sign-in, auth-concurrency (119/119 auth tests); student-ipad-browser sign-in | Physical iPad, school Wi-Fi |
| DAY-05 | Pass | bell-clock.test, bell-work.test (server windows, standard/Wednesday/delay/DST) | — |
| DAY-06 | Pass | bell-work.test; student-ipad-browser on-time submission; RC grading round trip | — |
| DAY-07 | Pass | bell-work.test; student-ipad-browser late state; RC grading round trip (late classified) | — |
| DAY-08 | Pass | grading.test, RC grading round trip (missing after close, never auto-absent) | — |
| DAY-09 | Pass | bell-attendance.test; teach-live-browser (two absences via seating chart, undo) | — |
| DAY-10 | Pass | teach-live-browser (late arrival saved) | — |
| DAY-11 | Pass | teach-live-browser (technical issue recorded) | — |
| DAY-12 | Pass | bell-attendance.test; teach-live-browser (timing exception and makeup) | — |
| DAY-13 | Pass | student-ipad-p2.test (check-in retry, concurrent taps once); teach-live-browser (check-in visible) | Physical iPad |
| DAY-14 | Pass | cfu tests; cockpit browser CFU mode; shared-projector.test (hidden answers before reveal, overrides) | Physical projector, audio |
| DAY-15 | Pass | cockpit browser (mode switches, close/reopen, "connection unknown" after reload) | Physical projector |
| DAY-16 | Partial | bell-attendance.test (sixth-grade attendance without Bell Work); cockpit browser | Hosted schedule change |
| DAY-17 | Pass | morning-confirm.test (failed grade retried alone); morning-setup-browser partial failure | — |
| IPAD-01 | Partial | classroom-acceptance-ipad (rewritten to signInStudent; same assertions plus session checks); lockout-recovery-browser (leading-zero PIN) | Physical Safari keyboard and zoom |
| IPAD-02 | Partial | student-ipad-browser portrait/landscape screenshots | Physical iPad |
| IPAD-03 | Physical | Layout checked in emulation only | Physical iPad |
| IPAD-04 | Physical | — | Physical iPad keyboard |
| IPAD-05 | Pass | student-ipad-p2.test (draft kept); student-ipad-browser | — |
| IPAD-06 | Partial | student-ipad-browser lost-response retry; student-ipad-p2.test offline draft | Real offline on an iPad |
| IPAD-07 | Pass | student-ipad-browser reload keeps draft and status | — |
| IPAD-08 | Pass | student-ipad-browser "Submitted successfully"; duplicate submission protected (bell-work.test) | — |
| IPAD-09 | Pass | prompt-a-interface (Live Checkpoint appears once between Bell Work and character) | — |
| IPAD-10 | Partial | ascension-e2e (character page, Ascension, 48 px, portrait fallback) both engines | Physical iPad |
| IPAD-11 | Partial | navigation.test; student-ipad-browser rail/bar targets ≥ 48 px | Physical iPad |
| IPAD-12 | Partial | prompt-a-interface (music review accessible; H.A.L.L. holds while typing) | Physical iPad, audio |
| IPAD-13 | Partial | engine.test (boxes, inventory, crafting) | Physical iPad |
| IPAD-14 | Pass | leaderboards.test (rankings privacy, class setting) | — |
| IPAD-15 | Partial | 48 px targets (student-ipad-browser, ascension-e2e); reduced motion (prompt-a-interface) | VoiceOver on an iPad |
| IPAD-16 | Pass | student-ipad-p2.test | Physical iPad |
| IPAD-17 | Pass | student-ipad-p2.test; student-ipad-browser closed-window state | — |
| IPAD-18 | Pass | classroom-acceptance-ipad; auth mutants 8/8; starved CPU 6/6; lockout-recovery-browser | — |
| TCHR-01 | Pass | current-period.test; cockpit period picker | — |
| TCHR-02 | Pass | morning-confirm.test; morning-setup-browser confirmation | — |
| TCHR-03 | Pass | shared-projector.test, timer-projector.test; cockpit browser | Physical projector |
| TCHR-04 | Pass | bell-attendance.test; teach-live-browser (attendance, Bell Work excused) | — |
| TCHR-05 | Pass | bell-attendance.test (atomic undo, stale undo refused); teach-live-browser undo | — |
| TCHR-06 | Pass | account-security.test; **new** lockout-recovery-browser (both engines) | — |
| TCHR-07 | Partial | classroom-acceptance-teacher-grading; schedule-concurrency.test; morning-setup-browser schedule conflict | Hosted schedule change |
| TCHR-08 | Pass | morning-setup-browser closure preview and apply | — |
| TCHR-09 | Pass | classroom-acceptance-teacher-grading; morning-setup-browser pacing | — |
| TCHR-10 | Pass | teach-live-browser private desk shows the live answer; bulk XP review/undo | — |
| TCHR-11 | Pass | RC grading round trip: one six-sheet workbook per grade, two periods, 8th and 7th | — |
| TCHR-12 | Pass | engine.test (stale XP undo, concurrent award/undo); cockpit browser two-tab stale undo | — |
| TCHR-13 | Pass | classroom-acceptance-teacher-grading; ascension-acceptance scenario 6; RC grading cross-teacher refusal | — |
| TCHR-14 | Pass | classroom-acceptance-teacher-grading (3 free, 1 point deduction, undo) | Canvas adjustment is manual |
| TCHR-15 | Physical | — | School laptop and iPad |
| GRAD-01 | Pass | RC grading round trip (exact six sheets, no names, pseudonymous refs) | — |
| GRAD-02 | Pass | RC grading round trip (excused and not-required rows excluded) | — |
| GRAD-03 | Pass | RC grading round trip (missing rows exported; points for missing refused) | — |
| GRAD-04 | Pass | RC grading round trip (late classified; revision after export refused) | — |
| GRAD-05 | Pass | RC grading round trip (instruction-like text exported verbatim, flagged, reviewed); gemini.test | — |
| GRAD-06 | Partial | bell-attendance.test (timing exception); makeup classification in the RC round trip | An accommodated deadline inside a graded week is not a separate grading test |
| GRAD-07 | Pass | gemini.test (history included and omitted) | — |
| GRAD-08 | Partial | RC grading round trip (Canvas CSV exact output; stale approvals blocked) | Real Canvas sandbox import |
| GRAD-09 | Pass | RC grading round trip; friday-grading.test; gemini.test (guidance changes) | — |

Totals: 43 Pass, 13 Partial, 3 Physical. None failed.

**The 14 earlier TODO tests:**
- Seven were **automation gaps**, now covered by the behavioral evidence above:
  - IPAD-16;
  - IPAD-17;
  - IPAD-15 (touch targets and reduced motion);
  - DAY-17/TCHR-02/TCHR-08;
  - TCHR-06/TCHR-10;
  - TCHR-12;
  - TCHR-03/DAY-15.
- **Eight remain TODO** as launch gates that cannot be automated (`tests/classroom-acceptance-upcoming.test.ts`). The VoiceOver part of IPAD-15 was split out as its own TODO.
  - **Launch-critical for January 4:** IPAD-01, IPAD-03/04, IPAD-06, DAY-16/TCHR-07.
  - **Record on January 4, not blocking:** IPAD-15 VoiceOver, IPAD-10–13, TCHR-15.
  - **Before the first grading Friday:** GRAD-08 Canvas.

**Integrated Ascension:**
- Concurrent Teach Live XP awards and corrections: ascension-acceptance scenario 1 on PG16.
- Stale teacher-tab correction refusal: engine.test plus the cockpit two-tab run.
- Live level-up and allocation, and lost-response retries: ascension-idempotency plus e2e.
- Lifetime progression after level-lowering corrections: scenario 3 plus e2e S3.
- Season resets: scenario 4 plus e2e S4.
- Cross-teacher authorization: scenario 6 and ascension-integration isolation.
- Teacher respec is verified **at the server level only**. No teacher respec screen exists, and none was added (out of scope).

## Unified cockpit development evidence (December 20, 2026)

The six primary workspaces reuse Morning Setup, Teach Live, CFU, broadcast and timer components, with a new read-only Attention queue and shared projector remote. The existing classroom timer synchronizes windows in the same browser; authoritative cross-device timing is not established. A selected manual classroom persists; current-period detection is a suggestion when no selection exists. Project help remains a manual Canvas adjustment. These are not complete classroom acceptance.

Final application Node 22/PostgreSQL 16 regression: run 50695543556 completed with 383 passed, 0 failed, 0 skipped and 14 TODO (397 total), on application commit `81bd8ee83730fc0942204ca6d803e69d610de521`. Later changes were documentation and browser test code.

Later application checks: PostgreSQL run 50695543552 passed 40 focused tests, plus TypeScript and telemetry-disabled build. Chromium desktop/tablet run 50695543625 passed shared window reuse and grade, music, East Time, timer and CFU display selection. Run 50695866877 passed the same-browser two-window timer start, pause and resume. This mode-switch evidence is not an end-to-end CFU reveal, music voting or East Time presentation verification. Physical device and hosted checks remain open.

Isolated PostgreSQL run 50694837928 passed 39 targeted tests, including concurrent calendar confirmation and sixth-grade attendance; workbook/import/approval/Canvas round-trip run 50694259179 passed 22 tests. A full Node 22 PostgreSQL regression at earlier application checkpoint 3a6b311 passed 381, failed 0, skipped 0, with 14 TODO. Desktop/tablet run 50694645203 passed its then-current browser scenarios; later code requires its own results. Actual school Gemini use, all 59 scenarios, hosted upgrade/preview, physical iPad Safari, VoiceOver and classroom rehearsal remain unverified. See `PROMPT_D_INTEGRATION_PLAN.md` for integration preparation.

## Teach Live implementation checkpoint (December 20, 2026)

Fictional isolated PostgreSQL checks cover sixth-grade attendance without a Bell Work session, stale attendance and XP correction protection and concurrent XP award versus undo. Desktop and tablet browser run 50688809903 exercised a private desk, teacher-recorded technical issue, bulk XP review/award/correction, and sixth-grade absence. Desktop and tablet run 50689308895 additionally passed fictional response, check-in, timing accommodation, late arrival, bulk absence selection and individual XP. Projector privacy passed on the final application version in run 50690809966. Final desktop/tablet live run 50690676465 also passed a makeup window, two-student absence selection, attendance correction and undo, and duplicate-protected bulk XP retry after the actual server accepted a request and its response was lost. Desktop/tablet run 50691542708 also passed stale XP-history undo across two teacher tabs. The final Node 22 regression on isolated PostgreSQL completed with 377 passed, 0 failed, 0 skipped and 14 TODO (391 total), run 50690676435. The existing project-help tool calculates deductions for manual application in Canvas; automatic project-grade integration has not been established. The 59 scenario IDs below remain tracked and do not become full classroom acceptance merely because these focused checks passed.

## Morning Setup integrity update (December 20, 2026)

This update supersedes the earlier Morning Setup notes immediately below. Fictional isolated PostgreSQL and desktop/tablet browser checks now cover schedule conflicts, server-side partial confirmation and failed-grade-only retry, applied school closure, guidance revisions and actual grading workbook contents, and the authenticated projector payload and frame. Projector checks include fictional student identifiers, attendance, responses, answers, guidance and private notes. The earlier projector test failure was a redirected demo sign-in response; the corrected authenticated check passed in run 50685561140.

Full-schedule updates reject stale copies, and closure/confirmation and same-grade concurrent confirmations are serialized. Sixth-grade confirmation locks the teacher's authorized school-wide schedule scope for closure evaluation. The new simultaneous full-schedule versus date-override test passed locally; the corresponding independent PostgreSQL check passed in run 50686422079. The sixth-grade closure race passed in PostgreSQL run 50686314602; the final Node 22 full regression completed with 374 passed, 0 failed, 0 skipped and 14 TODO (388 total). Desktop and tablet browser run 50686512002 passed on the latest application code. TypeScript and the telemetry-disabled production build passed. These are behavioral checks, not a blanket pass of the 59 scenarios below; the 14 TODOs, physical-device rehearsal, and other classroom acceptance work remain open.

## Morning Setup continuation (December 20, 2026)

Fictional in-memory database tests cover permanent versus today-only expected answers and guidance, exclusion from the public projector payload, denial to an unrelated teacher, two-period grade confirmation, rejection of repeated confirmation while preserving session snapshots, and a no-school override saved after the original page load. An additional test confirmed three grades with a deliberately stale seventh-grade version, retried only the failed grade, and preserved a fictional student's submitted response. A school-wide no-school override also blocked confirmation of sixth grade without configured bell times. These are partial behavior checks, not classroom acceptance. Simultaneous schedule changes, browser privacy and desktop/tablet screenshots remain pending. Full post-change regression results must be recorded from a completed run; the earlier Prompt A baseline does not establish Prompt B readiness.

The production build passed with telemetry disabled. One Node 24 full-suite run completed with 368 passed, 0 failed, 0 skipped and 14 TODO, but began before all application changes were complete. A subsequent Node 22 run against the completed application changes finished with 369 passed, 0 failed, 0 skipped and 14 TODO. GitHub Actions run 50675211537 passed in Chromium desktop and tablet with fictional records and captured dashboard, schedule, pacing, editor, partial confirmation, confirmed, projector and closure-selection screenshots. It verified each grade's status after retry and that expected answer, guidance and teacher notes were absent from the displayed projector frame. The partial failure used an invalid selection; the closure was previewed, not applied. Projector student-identity privacy and a real server-side failure still require browser verification. Artifacts expire December 27, 2026; copies were saved for review. Earlier run 50674919522 failed because the test inspected the outer projector instead of the lesson frame; the corrected run passed.

The 50 original scenario IDs from the classroom QA review plus nine additions are preserved below. A passing unit test is partial evidence, not a complete classroom acceptance pass. Status applies to this verification at source f627162 and the corrected test package.

The imported patch itself contains exactly four test files. The QA branch additionally has this evidence document and a branch-specific Vercel configuration disabling automatic deployments for `feature/classroom-acceptance-tests`; other branches retain their existing behavior.

Categories: **Partial behavior** = some automated assertions pass; **Static only** = source inspection, not runtime; **Physical iPad** = hardware/Safari evidence required; **Upcoming** = implementation or integration not complete; **Pending** = no sufficient evidence in this package. Several partial rows also require a physical device or isolated hosted preview.

| ID | Original or added scenario | Evidence status |
|---|---|---|
| DAY-01 | Teacher opens Cockpit at 8:45 AM | Pending |
| DAY-02 | Select & lock today's 8th Grade lesson | Partial behavior |
| DAY-03 | Start Shared Classroom Display | Partial behavior |
| DAY-04 | Students sign in at 9:02 AM (8.1) | Pending |
| DAY-05 | Bell Work countdown crosses 9:18 AM | Partial behavior |
| DAY-06 | On-time submission at 9:16 AM | Partial behavior |
| DAY-07 | Late submission at 9:22 AM | Partial behavior |
| DAY-08 | Missing submission after 10:00 AM | Partial behavior |
| DAY-09 | Mark absent student via seating chart | Partial behavior |
| DAY-10 | Late arrival with hall pass | Partial behavior |
| DAY-11 | Technical problem flagged | Partial behavior |
| DAY-12 | Individual timing accommodation | Partial behavior |
| DAY-13 | Student check-in submitted | Partial behavior |
| DAY-14 | Live Checkpoint (CFU) launched | Partial behavior |
| DAY-15 | Classroom transition (8.1 → 8.2 → 7.3) | Partial behavior |
| DAY-16 | End-of-day review & 6th-grade Typing | Partial behavior; isolated hosted preview pending |
| DAY-17 | Three-grade confirmation with partial-failure retry | Partial behavior; fictional database and desktop/tablet server-failure retry passed |
| IPAD-01 | Student Sign-In (Both) | Partial behavior; physical iPad pending |
| IPAD-02 | Today Dashboard (Both) | Static only; physical iPad |
| IPAD-03 | Bell Work Response Entry | Physical iPad |
| IPAD-04 | On-Screen Keyboard Behavior | Physical iPad |
| IPAD-05 | Draft Autosaving | Partial behavior; physical iPad pending |
| IPAD-06 | Network Interruption | Partial behavior; physical iPad pending |
| IPAD-07 | Accidental Page Refresh | Partial behavior; physical iPad pending |
| IPAD-08 | Submission Confirmation | Pending |
| IPAD-09 | Live Checkpoint Placement | Static only; physical iPad |
| IPAD-10 | Character Screen | Physical iPad |
| IPAD-11 | Adventure Navigation | Physical iPad |
| IPAD-12 | Music Video Reviews | Physical iPad |
| IPAD-13 | Collections / Inventory / Loot | Physical iPad |
| IPAD-14 | Rankings & Privacy | Partial behavior; physical iPad pending |
| IPAD-15 | Accessibility & Touch Targets | Physical iPad |
| IPAD-16 | Offline check-in protection | Partial behavior; UI/browser and physical iPad pending |
| IPAD-17 | Closed-window draft visibility and countdown | Partial behavior; UI/browser and physical iPad pending |
| IPAD-18 | Student sign-in lockout protection | Partial behavior |
| TCHR-01 | Change grade or period | Pending |
| TCHR-02 | Launch and confirm all three grades | Partial behavior; fictional database and desktop/tablet confirmation passed |
| TCHR-03 | Control projector from the cockpit | Partial behavior |
| TCHR-04 | Mark attendance and Bell Work excused | Pending |
| TCHR-05 | Correct attendance / excuse mistakes | Pending |
| TCHR-06 | Handle student account lockouts | Partial behavior; existing recovery action available in private desk; browser scenario pending |
| TCHR-07 | Change school schedules | Partial behavior; isolated hosted preview pending |
| TCHR-08 | Closures shortcut | Partial behavior; closure applied and curriculum checked in desktop/tablet browser |
| TCHR-09 | Curriculum pacing | Partial behavior |
| TCHR-10 | Review Bell Work responses mid-class | Partial behavior; fictional desktop/tablet private desk response passed |
| TCHR-11 | Export weekly grading workbook | Partial behavior |
| TCHR-12 | Concurrent undo protection | Partial behavior; isolated PostgreSQL attendance/XP stale correction checks passed |
| TCHR-13 | Teacher authorization and isolation | Partial behavior |
| TCHR-14 | Project help tracking and policy | Partial behavior |
| TCHR-15 | Teacher physical-device usability | Physical iPad |
| GRAD-01 | 6-worksheet schema & pseudonymization | Partial behavior |
| GRAD-02 | Excused absences & not-required days | Pending |
| GRAD-03 | Missing responses | Pending |
| GRAD-04 | Late submissions & revisions | Pending |
| GRAD-05 | Incomplete, IDK, nonsense & prompt-injection text | Partial behavior |
| GRAD-06 | Individual timing accommodations | Pending |
| GRAD-07 | Progress History toggle | Pending |
| GRAD-08 | Gemini CSV round-trip & teacher approval gate | Partial behavior; isolated hosted preview pending |
| GRAD-09 | Stale grading result rejection | Partial behavior |

No row is marked fully passed: classroom-wide workflows, device behavior and hosted isolation were not all exercised here. Gemini scoring behavior for GRAD-05 requires a separate school-approved Gemini validation; sanitization alone is not evidence of automatic grading flags.

The source review's DAY-09 wording mentions marking an empty seat absent. That is not an accepted policy: attendance actions apply to assigned students and must not create records for unassigned seats. The partial automated check uses an assigned fictional student and does not establish the entire seating-chart workflow.

## Independent verification results (Node 22.24.0)

- P1-E baseline at `f627162535bf783e669db68fca913a109195ccc2`: 346 passed, 0 failed, 0 skipped, 0 TODO. TypeScript and production build passed.
- Corrected combined regression: 372 tests, 358 passed, 0 failed, 0 skipped, 14 TODO. TypeScript and production build passed. The 14 TODO entries are not passes.
- The four QA files contain 26 test cases: 12 passing cases (including mixed/static checks) and 14 TODO cases. These are test-case counts, not 59 completed acceptance scenarios. The Bell Work test checks both persisted XP and the reward ledger.
- P1-E accounting, matched-account isolation, lock enforcement and oversized-group protection passed local fictional service-level checks. The deployed HTTP authentication flow was not independently exercised; no hosted database was contacted.
- Physical iPad/Safari and isolated hosted-preview checks remain outstanding. All fixtures used local embedded fictional data.
- Automatic Vercel deployment is disabled for this QA branch; no deployment is required for these tests. Ascension remains separate.

## Student iPad P2 checkpoint

IPAD-16 has local helper tests for rejected requests, retrying the same reason, and suppressing concurrent sends. IPAD-17 has local tests for clock boundaries, accommodations, offline draft preservation, newer edits, and sign-out cleanup. The component now renders a read-only draft after closing, but this UI behavior and physical-device interaction still need browser verification; neither scenario is marked fully passed.

## Browser matrix checkpoint — 2026-12-20

GitHub Actions run [50662865551](https://github.com/kylegoshorn/dungeon-404/actions/runs/50662865551) passed separate Chromium and WebKit jobs at 768 × 1024 and 1024 × 768 with isolated fictional PGlite records. Each job exercised a real on-time submission and receipt, draft cleanup at sign-out, the H.A.L.L. hold during Bell Work input, selected target and text dimensions, and document overflow. Open, submitted, late and closed display-state screenshots used intercepted GET fixtures; a read-only closed draft was checked, but clipboard interaction and server-side late/closed behavior were not. Reduced motion was enabled but not independently asserted. These checks do not complete the 59 acceptance scenarios or replace physical iPad and isolated hosted testing.

Still pending: real late and offline submissions, lost successful response, duplicate protection in a browser, check-in retry, music review hold, live checkpoint, accessibility focus order and VoiceOver, and physical iPad Safari. The 14 TODO tests remain pending.

## Browser retry update — 2026-12-20

All four Chromium/WebKit portrait/landscape jobs passed in [run 50663981477](https://github.com/kylegoshorn/dungeon-404/actions/runs/50663981477), using isolated fictional PGlite accounts. The real browser flow verified offline answer retention and retry, a server-accepted revision whose response was lost followed by a stale retry with no duplicate revision, offline check-in selection retained and successfully retried, and a late submission saved with late status and zero XP. These results supersede the corresponding pending entries in the preceding checkpoint. They do not prove duplicate XP/reward protection, simultaneous check-in behavior, actual clipboard use, closed-window server enforcement in a browser, physical iPad behavior, or completion of all 59 scenarios.

## Prompt A verification checkpoint — 2026-12-20

Disposable PostgreSQL 16 concurrent tests passed: https://github.com/kylegoshorn/dungeon-404/actions/runs/50665482037. Browser matrix https://github.com/kylegoshorn/dungeon-404/actions/runs/50667373248 passed all eight Chromium/WebKit portrait/landscape Bell Work and checkpoint/music jobs. Subsequent keyboard traversal checks are in https://github.com/kylegoshorn/dungeon-404/actions/runs/50667926241; an Ubuntu mirror 403 stopped one unrelated Bell Work job before it ran and that job was retried. Clipboard tests use a genuine browser write; Chromium permissions were granted in its isolated context. Closed-window server rejection and accommodations were verified against the actual service/database, independently from intercepted UI display fixtures. Physical iPad Safari, VoiceOver and unrelated acceptance scenarios remain pending; no physical-device row is marked passed.
