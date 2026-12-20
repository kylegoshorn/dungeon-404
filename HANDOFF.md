Warning: truncated output (original token count: 54702)
Total output lines: 1800

# Morning Setup — continuation, still incomplete (December 20, 2026)

Continuation of `feature/morning-setup` after `60f95fd`: grade cards now accept private expected answers and grading guidance and resource links, using versioned curriculum edits or the existing today-only lesson path. The existing grade-wide Curriculum Tracking component is also available inside Morning Setup. Its existing actions, alignment checks and previews remain authoritative. These changes do not complete Prompt B.

Fictional in-memory database checks passed for permanent versus today-only answer/guidance storage and public projector allowlisting, and for another teacher's rejection, two-period confirmation and repeated confirmation preserving snapshots. Focused edit/merge and TypeScript checks passed. Full three-grade database confirmation, partial failure and retry, submitted responses, stale schedule/closure behavior, desktop/tablet browser screenshots and a full post-change regression are still required. Confirmed lessons still need a complete editable private-guidance workflow, and grading exports have not been verified to include expected answers. Do not start Prompt C or treat this branch as classroom-ready.

The production build passed with telemetry disabled after the application changes. The full suite was started with fictional PGlite data and no hosted database credentials; see the eventual execution report for its final result. It is not claimed as passed until that run completes.

Branch: `feature/morning-setup`, based on the independently verified Prompt A commit `4d6b3a85378bd8c9c1fbe7667211d02ad83b2921`. Vercel Git deployment is disabled for this branch in `vercel.json`; do not deploy to production.

The existing display preparation page now presents the Indiana school date, configured quarter and instructional week, existing schedule controls, grade-level lesson previews and individual confirmation states. Confirm All calls the existing authorized grade-level lock action independently for each grade. Successful grades remain confirmed when another grade fails, and only the failed grade is retried. Partially prepared periods and days identified as closed require attention rather than being automatically confirmed. Existing pacing and lesson-library pages remain available. No migration or reward rule was changed.

Focused Morning Setup and grade-scope tests: 6 passed, 0 failed, 0 skipped. Node 22 TypeScript validation passed. The new-branch full regression runs were stopped before completion. An isolated account-security run showed that embedded fictional-database setup was progressing but taking roughly 18–22 seconds per case; it passed three cases before its diagnostic timeout. No complete new-branch count is claimed. The existing Bell Work clock tests also passed for standard, Wednesday and two-hour-delay schedules. Prompt A’s completed baseline was 362 passed, 0 failed, 0 skipped and 14 TODO (376 total), and its prior production build passed.

**Status: not ready for Prompt C or a classroom release.** Confirmation orchestration has focused unit coverage; full browser-based Morning Setup workflows, screenshots, projector privacy, schedule changes, race conditions, actual database partial-failure/retry and both editing paths still require verification. Closed-day detection is displayed from the current page data and needs server-side/stale-view verification; do not treat the UI guard alone as an authorization or concurrency guarantee. Expected response is not a separate editable field on this page; grading guidance and resources are visible through the existing lesson library, and the requested full editing and pacing controls are not yet integrated into the grade cards. Current/upcoming period presentation and custom schedule details also need review. The automated production-build review rejected local execution because possible external telemetry was not authorized; do not work around that review. No Morning Setup browser screenshots have been captured.

Prompt A results and the 59-scenario acceptance evidence remain documented below and in `docs/CLASSROOM_ACCEPTANCE_EVIDENCE.md`. Physical iPad Safari, on-screen keyboard and VoiceOver checks remain required. Ascension and authentication work remain on separate branches. Use only isolated fictional data.

# Prompt A final verification — 2026-12-20

Prompt A verification checkpoint, on `feature/student-ipad-p2`. Physical school iPad Safari, VoiceOver and the on-screen keyboard remain deferred to classroom rehearsal.

- New fictional integrity test passed both embedded PGlite and a disposable PostgreSQL 16 service using genuinely concurrent connections: grade 7/8 first on-time +5 XP once; sixth grade zero; revisions, retries and late responses add no XP; one response and one check-in survive concurrent duplicates; retry does not add achievement/loot records; a closed-window submission is rejected. Existing attendance tests cover timing accommodations and authorization. PostgreSQL CI: https://github.com/kylegoshorn/dungeon-404/actions/runs/50665482037.
- Browser run https://github.com/kylegoshorn/dungeon-404/actions/runs/50667373248 passed eight Chromium/WebKit portrait/landscape jobs: actual fictional on-time and late submissions, offline answer and check-in retry, server-accepted revision with lost response and no duplicate revision on retry, clipboard action and sign-out draft clearing. Chromium's clipboard permission was explicitly granted; WebKit verified successful clipboard write. Intercepted closed display data tested UI presentation only; backend rejection was independently tested against database records.
- Actual checkpoint and music interfaces were verified in both engines at both viewport sizes: checkpoint appeared exactly once after Bell Work and before character, music focus and pending submission held H.A.L.L., cancellation/blur/completion released it, and a reduced-motion animation stopped. Browser run https://github.com/kylegoshorn/dungeon-404/actions/runs/50667926241 additionally checks keyboard order from Bell Work to checkpoint. One Chromium job failed before testing due to an Ubuntu mirror HTTP 403 and was retried; the same Bell Work job passed in the preceding matrix.
- Final Node 22 regression after application change: **376 total, 362 passed, 0 failed, 0 skipped, 14 TODO**. TypeScript and production build passed. The 14 TODO cases and all 59 acceptance scenarios remain tracked; other classroom workflows and physical-device requirements are not claimed complete.
- Screenshots of fictional Live Checkpoint and music review in both Chromium layouts are saved in `dungeon404-prompt-a-interface-screenshots.zip`; CI artifacts contain emulated WebKit equivalents. No production deployment, hosted database, real records, Ascension or authentication architecture was modified.

# Prompt A retry verification update — 2026-12-20

GitHub Actions run https://github.com/kylegoshorn/dungeon-404/actions/runs/50663981477 passed all four Chromium/WebKit portrait/landscape jobs at `bf84db5f91f13a5e0cfac04df9f2595360e2f350`, using fresh fictional local databases and loopback HTTPS. This supersedes the earlier browser-pending statements below for the scenarios listed here.

Each job verified: offline Bell Work submission retained its draft and a retry saved it; an intentionally lost response after a server-accepted revision retained the draft and a stale retry did not create another revision; a fictional late student's offline check-in retained the reason and retry persisted it; and a genuine late submission was saved with late status and zero XP. It also checked the previously recorded on-time submission, sign-out cleanup, selected touch/font sizes, H.A.L.L. hold during Bell Work input and four intercepted display states. The server-accepted revision test did not inspect the XP ledger and does not establish duplicate-award prevention under retries.

Remaining before Prompt A can be called complete: verify concurrent duplicate check-ins and XP/reward-ledger behavior in the browser; real closed-window authorization and clipboard copy; active Live Checkpoint placement; music review and H.A.L.L. behavior including cancellation; focus order, VoiceOver and reduced-motion behavior; and physical iPad Safari. The 14 TODO cases remain, with the IPAD-16 label updated to describe its remaining coverage. No music review or live checkpoint screenshots were captured. The four Actions artifacts expire after one day; a combined copy was saved for Kyle. Prompt B should wait for independent review and these unresolved checks.

# Prompt A browser QA checkpoint — 2026-12-20

Branch `feature/student-ipad-p2`; starting application commit `df3b33a1120db4d33a3836b1acdacbcb536bdbf7`. **Prompt A is not complete and Prompt B is not yet ready.** Independent review and the checks below remain necessary.

- Corrected Gemini's browser package: pinned Node 22/Playwright and Ubuntu 24.04, used an isolated fresh embedded PGlite database containing only seeded demo records, cleared the server process environment, rejected active Next.js environment files, and used a loopback-only self-signed HTTPS proxy for secure cookies. The browser ignores certificate errors only for this isolated test context. No hosted database, real student data or production deployment was used. GitHub's standard Linux runners are free for this public repository; no paid infrastructure was enabled.
- GitHub Actions run https://github.com/kylegoshorn/dungeon-404/actions/runs/50662865551 passed all four separate Chromium/WebKit portrait/landscape jobs at `ef13cf01f60ae31c1e27815827e07754f7b0082f`. Each used a genuine local fictional on-time Bell Work submission and receipt, checked H.A.L.L. was hidden on response focus, checked visible selected controls and font sizes, verified sign-out draft cleanup and no document horizontal overflow. Open/submitted/late/closed UI screenshots used explicitly intercepted fictional GET responses; they do not prove late submission or reward handling. Matrix artifacts and structured reports are available from the run for one day.
- Student navigation and music-rating touch controls received 48px styling. Bell Work adds `aria-busy`, associated response instructions and a persistent check-in status live region. Music review and song suggestion interactions hold H.A.L.L. on focus/submission, releasing on blur, cancellation, close or unmount. Student announcements no longer intercept normal workspace taps and are hidden while a hold is active. Browser verification of music-review hold and cancellation remains pending.
- Final Node 22.24.0 full regression after application changes: **375 tests, 361 passed, 0 failed, 0 skipped, 14 TODO**. TypeScript and production build passed. All 59 acceptance scenarios remain in the matrix; no TODO is reported as passed merely due to a screenshot or source inspection.
- Remaining browser coverage: real late submissions, check-in offline failure/retry, server-accepted response lost, duplicate award behavior under retries, real closed-window authorization, copy interaction, active checkpoint placement, music review and H.A.L.L., keyboard focus order, VoiceOver and reduced-motion behavior. No screenshots of live checkpoint or music review were captured. Emulated WebKit is not physical iPad Safari; check physical keyboard, rotation, touch, VoiceOver and real Wi-Fi interruption before classroom use.
- Ascension, auth implementation, Claude's authentication branches, migrations, production and Miller Bell Work were not changed. The QA branch's Vercel deployment guard remains active. Independent review should precede Prompt B.

# Student iPad P2 implementation checkpoint — 2026-12-20

Branch `feature/student-ipad-p2`; application baseline `f627162535bf783e669db68fca913a109195ccc2`; QA baseline `94fd2d66cc50a02aced270c42cf2548372a7b11f`. This is **not ready for classroom use or Prompt B implementation before independent review**.

- Bell Work check-in catches connection failures, retains the selected reason, offers a retry, and uses an in-flight guard; the existing server-side conflict protection remains authoritative. H.A.L.L. is held during focused Bell Work interactions and pending submissions.
- The student panel uses the existing server-corrected clock and student-specific opening, deadline and closing timestamps, displayed in Indiana time. It identifies waiting, on-time, late, submitted, closed, excused and not-required states. A stored unsent draft remains visible and selectable after the window closes; existing server authorization still determines whether a response can be submitted. Existing sign-out draft clearing and race-safe successful-submission clearing remain in place.
- Added student touch sizing, input and Bell Work question sizing. These styles and the UI have **not** been visually validated across devices and do not establish complete WCAG or VoiceOver compliance.
- Node 22.24.0 full suite: **375 tests, 361 passed, 0 failed, 0 skipped, 14 TODO**. TypeScript and `next build --webpack` passed. Six focused draft/check-in/clock tests passed. The QA evidence matrix records partial IPAD-16 and IPAD-17 coverage; physical iPad and hosted-preview scenarios remain pending.
- A local fictional Chromium test was attempted but could not start: `/usr/bin/chromium` points to the unavailable `/usr/lib/chromium/chromium` executable. No screenshots, portrait/landscape browser, network-disconnection UI, on-screen keyboard, VoiceOver, physical iPad or Safari claims are made. Repeat those checks in an environment with a working browser and on a physical iPad before classroom testing.
- No auth implementation, Ascension, migrations, production data, hosted database or deployment was changed. Branch-specific Vercel automatic deployment is disabled. The checked `feature/auth-concurrency-tests` branch has four test/harness files and no file overlap with this implementation; recheck when integrating newer auth work.
- Remaining: independent review; working-browser validation for real check-in failure/retry, open/submitted/late/closed-draft views and checkpoint order; touch/keyboard/VoiceOver/reduced-motion checks; fictional isolated hosted testing; physical iPad Safari; all 14 tracked TODOs. Do not start Prompt B until the requested review.

# P1-E demonstration passcode accounting — 2026-12-20

Starting point `664d882` on `feature/teacher-cockpit-redesign` (Claude, while ChatGPT Work is unavailable). Stop here for independent review; P2-F (reserve → verify → refund) is planned but **not** implemented.

- **Defect fixed (P1-E):** on the name + PIN path, a correct (publicly documented) demo PIN followed by a wrong `DEMO_PASSCODE` recorded no failure, so the passcode could be guessed without limit whenever demo mode was on. `attemptStudentPin` now takes an optional `confirm` check for the uniquely matched account. `studentNameLogin` passes the demo gate as that check, so a wrong passcode is recorded inside the same serialized transaction as one failure on the network bucket and on the matched demo account's bucket only (other same-name candidates are not charged).
- **Unchanged:** the limits (8 per account, 120 per network, 10 minutes), bucket names, Account Security view/clear, the approved same-name rule (an unmatched PIN is charged to every candidate), successful sign-ins recording nothing, the crawler-name path, and messages.
- **Tests:** three new tests in `tests/student-sign-in.test.ts` (wrong passcodes lock the demo account and network but not the other candidate; a correct passcode is refused while locked and records nothing once unlocked; 12 simultaneous wrong passcodes → exactly 8 invalid / 4 locked; the action routes the passcode only through the counted check). All three fail on `664d882` and pass now.
- **Verification (Node 22):** full suite **346 passed, 0 failed, 0 skipped, 0 cancelled**; `tsc --noEmit` 0 errors; `next build --webpack` passed. End-to-end in deployed mode (`NODE_ENV=production`, `DEMO_MODE=true`, a fictional passcode) against a throwaway local PostgreSQL 16 with the fictional seed: 8 wrong passcodes were rejected, the 9th attempt and then the correct passcode were refused as locked; after the lockout was cleared the correct passcode signed in and recorded nothing. No hosted database, environment variable, deployment or merge was touched.
- **Still open:** P2-F network-wide lock held during PIN hashing (sign-ins on one school network are serialized), P2-G no staff control to clear a network lockout, legacy 4–5 digit PINs, P2 student iPad items. Not classroom-ready; physical iPad and Safari testing still required.

# Three P1 student safety fixes — 2026-12-20

Source checkpoint `692ea026c6bc3f2bc5192f2af0d215f10d8e613e` on `feature/teacher-cockpit-redesign`. Stop here for independent review; do not start P2/P3.

- **Projector privacy:** the old class projector now uses the existing privacy-aware leaderboard candidate and ranking logic, honors the class rankings switch, and returns only gamer tag and level. A fictional database regression covers opted-out and visible classmates and disabled rankings. The other display ranking source was inspected and already applies opt-outs.
- **Live Checkpoint placement:** Today renders Bell Work, then Live Checkpoint, then the character stage. The component and its data flow are unchanged. Fictional local Chromium viewport checks with an active checkpoint passed at 768 × 1024 and 1024 × 768: the checkpoint was visible above the character stage in both. These were emulations, not physical iPad or Safari.
- **Student sign-in:** account and existing shared-network limits are checked before PIN matching, with serialized checks and failure records to prevent concurrent guesses bypassing limits. Successful sign-ins do not consume attempt counts. An unmatched PIN increments each matching-name account's existing bucket; locked accounts are refused even with the correct PIN. Ambiguous identical matching PINs are refused without charging either account, while retaining the network guard. Name/PIN and crawler/PIN both passed fictional local browser sign-in.
- **Policy tradeoff:** Kyle explicitly chose the existing eight-attempt protection for both accounts when an unmatched PIN cannot be attributed. Thus eight such guesses can lock all same-name candidates. If one candidate is already locked, the ambiguous name-based path remains blocked to preserve lockout and ambiguity protection; an unlocked student can use their unique crawler name and PIN. This does not fully eliminate same-name interference and needs independent review.
- **Verification:** full suite `node --experimental-strip-types --test --test-concurrency=2 tests/*.test.ts`: **343 passed, 0 failed, 0 skipped**. TypeScript `tsc --noEmit` passed; production build `next build --webpack` passed. Focused leaderboard tests: 4 passed; navigation: 10 passed; student sign-in: 4 passed; combined sign-in, account-security and security checks: 17 passed. An earlier attempt with unrestricted concurrent jobs was interrupted after resource exhaustion; the completed run above is authoritative. Local runtime was Node 24; the repository declares Node 22.
- Ascension remains on its separate branch. No migration files, hosted databases, environment configuration, production deployment, or merge were changed. The work used local embedded fictional data.
- Remaining P2: offline check-in protection, Bell Work state labels, student touch targets, shared-network rate limiting, and draft visibility after the window closes. Physical iPad and Safari testing remain required. The larger cockpit remains incomplete.

# Student iPad safety and cockpit checkpoint — 2026-12-20

Source checkpoint: `da3766b4d7b6ab77f77ed68c6386d13f686c3449` on `feature/teacher-cockpit-redesign`. This remains work in progress, **not classroom-ready**; do not merge or deploy to production.

## Completed in this checkpoint
- Both dashboard/class-ranking presentations use `studentBoard`, honor existing opt-outs, and no longer show a personal “#N of N”. Public entries show tag, level, XP and board position.
- Bell Work stores session-scoped drafts keyed by student and session, catches a rejected network request, offers retry, and clears the matching draft only after confirmed save; newer edits are retained. Both student sign-out controls clear Bell Work drafts in that tab. The server remains authoritative about deadlines. Technical-problem state is returned and displayed; excused and not-required students no longer see an inaccurate closed-window message.
- The existing award transaction returns the actual newly granted Bell Work XP (5 for an eligible first on-time 7th/8th-grade submission; zero when late, duplicate or revised). No XP rules changed.
- The five student quick links reuse existing routes and preserve the full existing menu. H.A.L.L. narration is held while the Bell Work response field is focused.
- Fictional desktop browser: student dashboard rendered Bell Work before the character content, the five links, and privacy-safe ranking rows. This is not a physical iPad test.

## Verification
- Full suite on the source checkpoint: **339 passed, 0 failed, 0 skipped**. Focused draft, navigation, ranking, Bell Work and attendance tests passed. TypeScript and production build passed.
- Network-failure and retry tests exercise the draft helper with simulated promise failures; actual offline/reconnect behavior, focus/announcement behavior, iPad portrait/landscape and physical Safari remain unverified.

## Remaining blockers and next work
- Complete the cockpit redesign described in `docs/TEACHER_COCKPIT_REDESIGN.md`: grade confirmation/customization, bulk XP and safe concurrent undo, fully integrated CFU/broadcast/timer, live status, and responsive workflows.
- Repair student name/PIN rate limiting without weakening brute-force protection: the existing implementation counts successful attempts and can lock all matching-name candidates together or throttle a shared network. Add concurrency, collision and shared-network tests.
- Complete all Bell Work display states and keyboard/touch behavior; test actual network loss, reload/retry and cutoff transitions. In particular, verify that a preserved unsent draft remains visible when the window closes. Reorder Today so live CFU and required objectives precede optional character content.
- Run responsive desktop and iPad emulation and the physical school iPad Safari checklist, including keyboard, rotation, airplane mode, retry and sign-out on a shared device.
- Ascension remains on its separate branch. This branch has no Ascension 080/081 integration and introduces no migration; future integration must guard classroom XP/rewards when those migrations are absent.
- A protected persistent preview using a verified isolated database is still unavailable. Do not connect the branch to real student data or use the existing unverified preview for record-changing tests. Project help remains at the existing three-free-help policy; the requested two-help policy needs a separate decision.

# Teacher cockpit verification update — 2026-12-20

The source checkpoint at `27f450dfeb5742ac21aa145d12a4e2ca9754e687` passed the full automated suite: **335 passed, 0 failed, 0 skipped**. The focused suite passed 23 tests; TypeScript and production build passed. The repository has no lint script configured.

In an ephemeral, fictional PGlite demonstration, a teacher awarded one XP to a fictional student and undid it, returning the displayed balance to its initial value. Bell Work excuse and undo, grade/projector independence, and the existing timer controls were also exercised. These checks do not establish readiness for real students.

The requested complete cockpit remains unfinished. In particular: grade-wide confirmation and complete customization, multi-student XP, robust concurrent undo, full CFU/broadcast/timer workflows, live status updates, responsive/iPad checks, and a protected hosted preview against a verified isolated database remain outstanding. Do not use the existing preview database until its isolation is established. Existing project-help policy remains three free helps; the requested two is a policy discrepancy. No production data or schema was changed.

# Teacher cockpit redesign — classroom interaction checkpoint, 2026-12-20

Branch `feature/teacher-cockpit-redesign`; this is an incomplete development checkpoint, not a classroom release. See `docs/TEACHER_COCKPIT_REDESIGN.md` for architecture, tests, and exact remaining work.

- Added responsive grade cards with selected-lesson previews and a compact editor, keeping existing lesson lock/scheduling actions.
- Added seating-chart Bell Work Excused and undo using the existing teacher-authorized disposition action. Attendance is independent; empty seats are disabled. Added read-only status highlights and counts.
- Fictional browser rehearsal: created a lesson, excused one student, verified the count changed, then undid it. Focused tests: 23 passed. TypeScript and production build passed. A complete post-change regression run was started; check its result.
- The nonpersistent sandbox used for early work expired; only GitHub checkpoints are durable. The interim full run was interrupted and is not a pass.
- Remaining: all-grade confirmation, complete locked-lesson previews, modal/permanent editor, fuller desk actions and bulk XP, CFU/Broadcast/Timer design, authenticated end-to-end flows, responsive and physical iPad checks, and a protected isolated preview. Undo across concurrent teacher tabs lacks an optimistic conflict check. Preserve existing three-free-help policy pending Kyle's decision.

---

# Teacher cockpit redesign — initial milestone, 2026-12-20

Branch `feature/teacher-cockpit-redesign`, based on `fdd31396f0a910295ec5872b673cd7cb1f92a8ce`. The requested cockpit is **not complete**. See `docs/TEACHER_COCKPIT_REDESIGN.md` for current architecture, verified behavior and the continuation list.

- Added five daily navigation links, a persistent grade/CFU/Music/East/Timer projector remote and an independent period selector. The Music projector queries only public song fields; no reviews or video URLs are displayed.
- Baseline: 331 tests passed with zero failures or skips. Focused navigation/projector tests: 14 passed. TypeScript and production build passed. A fictional isolated demo confirmed projector switching and period independence.
- Existing project-help policy is three free helps; the request says two. No help or grading rules were changed.
- The full redesigned Morning Setup, unified Teach Live modes, CFU/Broadcast/Timer workspaces, device testing, end-to-end rehearsal and isolated persistent preview remain outstanding. The shared-room timer uses browser storage, not a server-backed cross-device clock.
- No schema changes, production writes, production deployment, or changes to the separate Ascension branch.

---

# Final release-candidate and character verification — 2026-12-19

Branch `feature/january-classroom-readiness`; started from `4e698632f4c4f1e5c82e6487257002e16f97089b`. Branch comparisons confirmed the latest premium character, premium loot, legendary achievement, teacher command center, intelligent classroom, Gemini integration, East Time and earlier readiness branches are ancestors of this branch. No merge was needed.

## Results

- In a disposable, fictional-only PGlite demo (`DATABASE_URL` and `VERCEL` unset), a fictional crawler equipped a different headwear item and it remained selected after refresh. The equipped companion was visible alongside the character. See `docs/CHARACTER_EQUIPMENT_ARCHITECTURE.md` for current badge-dock rendering, persistent equipment storage, 62 portrait / six companion / twelve item asset counts, and a small future overlay proof of concept. Headwear and accessories are not body-worn overlays.
- Generated an actual application-exported fictional Grade 8 workbook and its exact prompt, plus a matching illustrative CSV and notes for Kyle. Before closing the temporary database, the app's import preview accepted 75 rows, with zero rejected and zero missing. The batch was ephemeral: sample results cannot be imported into a different database. Generate a fresh workbook and prompt from the same persistent preview batch for real end-to-end testing.
- Full regression: 331 tests total, 330 passed, zero failed, one skipped because Poppler was not installed at the start of that run. Poppler was installed afterward and all five PDF tests, including extraction, passed separately. TypeScript and production build passed. No application code was changed.
- No separate Dungeon 404 test project is visible in the approved Supabase account. Its two existing active projects were not touched. The earlier creation error was `INVALID_ARGUMENT` without a diagnostic cause; do not claim a proven free-project-limit failure. No protected persistent preview, synthetic hosted credentials or deployed classroom release candidate was created. Temporary demo was only for isolated tests and must not be used as a stable preview.
- Remaining browser checks include imported pacing-guide selection, multiple same-grade periods and scoped records, active-window student landing, music submission, East Time, iPad portrait/landscape, WebKit and physical iPad Safari. Prior isolated authenticated classroom rehearsals are documented below. Verify a real Canvas sandbox export/import before using grades. No production records, migrations or deployments were changed.
- Miller Bell Work's separate branch still describes a provisional grading adapter. Adapt and verify the single authoritative saved weekly approval, current/stale checks, teacher scope and local Canvas mapping semantics from `docs/CLASSROOM_REUSE.md`; do not share databases or student records.

---

# January release candidate — 2026-12-19

Branch `feature/january-classroom-readiness`; started from `581fc88eed08e1fd6732585503dc826b77438bd4`. Changes were verified with fictional embedded PGlite data; `DATABASE_URL` and `VERCEL` were unset. No production database, student records, migrations or production deployment were changed.

## Grading workflow

Weekly Grading Center approvals are authoritative. Export the pseudonymous workbook, manually upload it to school-approved Gemini, import and review the suggestions, approve the weekly grades, then map a Canvas CSV locally and export. Canvas mapping now fetches current teacher-scoped saved approvals at download; it no longer maintains another set of grades or approvals. Canvas names, identifiers and mappings remain on the teacher's computer. Missing, stale, ambiguous, duplicate and non-10-point approvals and non-10-point Canvas assignments block export. Replacing a saved grade prompts for confirmation; concurrent edits in separate tabs are not version-locked. See `docs/CLASSROOM_REUSE.md` for Miller dependencies and the CSV format. Validate with an actual Canvas sandbox gradebook before use.

## Verification

- TypeScript and production build passed. Nineteen focused grading, Canvas, pacing, attendance and grade-scope tests passed. Installed Poppler in the disposable sandbox and all five PDF tests passed, including real PDF text extraction.
- An isolated temporary demo showed the teacher dashboard, week selection and Canvas mapping screen, and a fictional student dashboard displaying character, companion, XP and achievements. These were demo entry points, not normal credential authentication. Prior isolated classroom rehearsal and credential checks are documented below; this session did not repeat the entire rehearsal.
- Imported pacing selection, multiple periods with attendance and Bell Work data, active-window student action, music review, iPad viewports and WebKit require additional browser verification. The previous automated pacing and classroom tests do not substitute for these browser checks. Physical iPad/Safari testing remains necessary.
- Full isolated regression run: 331 passed, zero failed, zero skipped, including the real PDF extraction test (Poppler). The fictional inventory displayed the equipped companion; the music page had no broadcast available, so review submission was not verified.

## Isolation and remaining work

No protected persistent preview or synthetic hosted accounts were established. The prior Supabase creation returned `INVALID_ARGUMENT` without a diagnostic cause. The organization has existing projects; do not pause, delete, repurpose, or migrate them. The disposable Vercel sandbox has demo access and must not be treated as a protected or durable release preview.

To establish a safe test environment: in Supabase, use a separate free project only if the dashboard confirms it can be created at $0 without affecting existing projects; otherwise use a new eligible free organization/account or an isolated local Supabase/PGlite setup. Confirm the project reference and database target are distinct from production before applying migrations or writing fictional seed data. Configure only a branch preview with that project's URL, keys and authentication, protect preview access, redeploy, and verify the effective destination and auth isolation before testing. Do not put secrets in Git, logs, handoff, screenshots or chat. Then seed multiple fictional periods, run the requested teacher/student workflows and prepare the sample workbook, matching suggestions and Canvas test export. No sample artifacts or stable preview URL are available from this session.

Physical iPad checklist after a protected preview is available: open the isolated URL in Safari; sign in with synthetic teacher and student accounts; test 768×1024 portrait and 1024×768 landscape; select a lesson, switch periods, inspect attendance and submit Bell Work during an active window; verify keyboard and touch controls, character/collection and music review; check that no content is cropped and sign out. Do not use real student accounts or live records during this rehearsal.

---

# Classroom and weekly grading verification — 2026-12-19

Branch: feature/january-classroom-readiness; starting commit f1e4ff9bbf01c379803b446ec58fa6bf1c707370. All tests used isolated fictional data with DATABASE_URL and VERCEL unset. No production or existing hosted database changes, production deployment, or real student records.

## Completed

- Audited grade-first selection. Daily seating and Bell Work entry points use `classGate`; additional single-class teacher pages used a remembered class even when a grade was supplied. The shared single-class resolver now honors an explicit authorized grade, retains explicit class precedence and returns no class for an unavailable grade. Updated affected teacher pages and added regression coverage. A fictional teacher browser check showed seventh-grade project-help data with seventh grade selected. Other class-scoped routes and all multi-period interactions still need a full browser audit.
- The existing Weekly Grading Center, pseudonymous workbook and manual Gemini CSV workflow were retained rather than rebuilt. It supports preview/import, teacher review and approval, and Canvas mapping. Workbook generation now always includes all six requested sheets; Progress History shows a notice rather than history when the teacher opts out. The prompt and sheet name use “Instructions & Rubric”. See `docs/CLASSROOM_REUSE.md` for the CSV header, Canvas mapping caveat and Miller reuse dependencies.
- Synthetic automated tests generated and inspected a workbook, exercised response import, validation and teacher approval, and covered gradebook mapping/export. Eight Canvas tests passed. An actual Canvas gradebook and a real Canvas import were not tested; teacher mapping and a sandbox course verification remain necessary. The local Canvas mapping screen's approval is separate from persisted Weekly Grading Center approvals; verify the desired complete teacher workflow before classroom use.
- Tests cover synthetic pacing-workbook import and application, pacing progression/closures, display synchronization, and standard, Wednesday and delay Bell Work windows. A browser walkthrough selecting an imported pacing-guide lesson is still outstanding. Earlier fictional browser rehearsal verified the display, attendance, on-time/late Bell Work and check-ins; not all were repeated in this session.
- Final full regression: 330 tests, 329 passed, 0 failed, 1 skipped (PDF extraction: `pdftotext` unavailable). Focused grading, curriculum, schedule and grade-scope tests: 16/16. Canvas tests: 8/8. TypeScript and the final production build passed. Tests ran in a disposable Node 24 sandbox although the project specifies Node 22.

## Remaining / setup

- iPad portrait/landscape and WebKit/Safari were not verified in this session. A previous isolated desktop browser rehearsal is not a physical iPad test.
- No persistent isolated preview is established. Supabase's prior project-create response was only `INVALID_ARGUMENT`; the exact cause remains unknown, and the creation attempt was not repeated. The organization has two active free projects, which may be relevant to the free-project limit. Do not pause, delete or reuse them.
- For a persistent test preview, obtain a separate empty non-production Postgres database with no paid commitment, identify both its project and the production project, and configure `DATABASE_URL` plus distinct test authentication secrets for **only** the classroom-readiness branch preview in Vercel. Keep secrets in Vercel, not GitHub or chat. Verify the effective deployment points to the test database, test accounts are synthetic, and automatic migration settings are safe before applying any migrations to the verified empty test target. Never use the existing preview for student-data writes while isolation is unproven.
- Verify Canvas using a fictional/sandbox course export, the imported pacing-guide selection in browser, teacher approvals through the intended export path, and physical iPad Safari on school Wi-Fi. Do not use real student records for testing. Complete the skipped PDF test with Poppler.
- Miller Bell Work is future work. `docs/CLASSROOM_REUSE.md` identifies current coupling and schema prerequisites; it is not a claim that these modules are drop-in or that the other application has been changed.

---

# Isolated classroom verification — 2026-12-19

The user approved a separate Supabase project at $0/month. The create-project call returned `INVALID_ARGUMENT`; no new project appeared in the organization listing. The error did not identify the cause, so do not assert that the free-project limit caused it. Existing projects were not paused, deleted, repurposed or modified. Vercel preview database isolation remains unverified.

A disposable sandbox ran the application against a fresh embedded PGlite database with DATABASE_URL and VERCEL unset. Database setup and fixture changes affected only that temporary database. Fictional teacher and student accounts were adapted locally to exercise normal sign-in: teacher username/password, student crawler/PIN, and student first name/last initial/PIN all reached their dashboards. The first name-based attempts failed because the fixture lacked the identity columns and the original development server was still holding the earlier database state; after correcting the fictional fixture and restarting the server, it succeeded.

In the lesson library, a fictional teacher selected an existing seventh-grade CFU curriculum lesson, saved a linked lesson template and classroom draft, and previewed the question and Typing.com reminder. This is not a verification of selecting a lesson from an imported pacing guide. The prior isolated rehearsal, described below, verified classroom display, absence saving, on-time and late submissions, teacher response visibility and check-ins; those actions were not all repeated in this session.

Fixed a lesson-library class-selection defect: when opening a grade-specific URL while another grade was remembered, the selector could initially show the requested grade while the editor loaded the other grade. The server now selects an authorized class from the requested grade when no explicit class ID is supplied. An isolated browser check changing from eighth to seventh grade showed seventh grade and its saved curriculum-linked lesson immediately. Explicit class selection retains precedence. This fix is limited to the lesson library; other classroom-scoped pages were not surveyed for similar behavior.

Automated suite on the starting code: 329 tests total, 328 passed, 0 failed, 1 skipped because `pdftotext` was unavailable (PDF Unicode extraction). Node 24 was used although the package declares Node 22. TypeScript passed after the lesson fix; the entire suite was not rerun after that small change. No application data, credentials or migrations were sent to production. iPad portrait/landscape, WebKit/Safari, hosted credential flows and an isolated persistent preview remain unverified. The temporary sandbox is not a persistent test environment.

Next: verify the scope fix and grade/class navigation on other classroom pages, run the skipped PDF test with Poppler, establish a separately identified preview database and authentication configuration without affecting other projects, and test actual iPad Safari and school Wi-Fi with fictional accounts. Do not use existing preview records until isolation is confirmed.

---

# Hosted testing and weekly grading direction — 2026-12-19

The Dungeon Crawler Kyle Supabase organization is on the free plan and has two active projects, including Miller Bell Work and another existing project. Neither has been established as an isolated Dungeon 404 test database; do not alter or repurpose either without verification. A new-project cost inquiry returned $0/month, but the free-project limit may block creation. Preview and production DATABASE_URL entries exist separately, but their actual destinations remain unverified. Do not perform hosted classroom writes or migrations until both database and authentication isolation are proven. The prior synthetic PGlite rehearsal remains the current workflow evidence.

## Reconciled weekly grading direction (future sprint; not implemented)

The teacher exports a weekly Excel workbook from Dungeon 404, manually uploads it to school-approved Gemini, imports a structured result file back into Dungeon 404, reviews flags and proposed grades, explicitly approves grades, and exports approved grades in a Canvas-compatible format. No paid Gemini API, automated Gemini calls, Google Sheets synchronization, Apps Script bridge, Drive automation, or Friday trigger is required for the initial implementation. Those options in the earlier planning documents are deferred; the Excel/manual workflow is authoritative.

The workbook should include questions and expected concepts, responses and stable IDs, timing/attendance statuses, weekly summary and review flags, using the existing application as the source of truth for timing, accommodations and attendance. Define and document one versioned import format and rubric before implementation. Validate response identity and teacher ownership, reject malformed or duplicate results, flag results stale after response edits, treat student text as untrusted input, and keep imported suggestions separate from approved grades. Retries must be idempotent and never silently overwrite approved work. Preserve teacher corrections and audit history. Confirm district permission and actual school Gemini file/import capabilities with fictional data before involving student information.

Implement shared grading models and export/import validation behind a classroom-facing interface reusable by a future separate Miller Bell Work application, without adding gamification dependencies. Retain separate accounts, records and branding. Verify the existing workbook and Canvas export behavior first; test formatting, escaping, access boundaries, duplicate imports, review and approvals with fictional records. No Miller Bell Work implementation is authorized in this sprint.

---

# Hosted classroom readiness — 2026-12-19

**Stopped before authenticated hosted testing: database isolation is not established.** GitHub branch was at 50447a9371443c99a26fbf5ff25e4dc90b58dd5e when inspected. Vercel reported preview deployment `dungeon-404-l2gd18rwy-degenrates.vercel.app` READY for that commit. The project has distinct Preview and Production DATABASE_URL environment-variable entries, both marked sensitive, but their destinations were not verifiable from the available metadata. Separate entries do not prove separate databases. A branch-specific variable listing returned none. Do not sign into this preview or create records until the effective deployment database is independently identified and confirmed isolated from production; also confirm automatic migration is disabled for the test environment. No hosted student records were accessed and no hosted migration or production deployment was performed.

Previous isolated PGlite demo rehearsal remains valid as described below. Normal teacher/student credentials, existing curriculum lesson selection, hosted display/attendance/Bell Work, and physical or emulated iPad Safari remain unverified. No application changes or fixes were made during this check. The previous report of 110 passing tests was not rerun.

Next: establish a separately identifiable non-production database and synthetic accounts, verify effective preview settings and migration behavior, then run the hosted authentication, lesson, projector, attendance and on-time/late Bell Work checks. On a physical iPad, test Safari portrait and landscape, keyboard/touch, countdown, submission confirmation, and teacher visibility using synthetic accounts only.

Google Sheets/Gemini grading is future work. Reconcile the two existing design handoffs' differing API contracts; verify school Workspace/Gemini access and data permissions; design teacher-scoped export/import with idempotent draft suggestions and explicit teacher approval; then implement and test with synthetic data and approved schema changes. Do not assume either proposal is implemented.

---

# Fictional classroom rehearsal — 2026-12-19

Tested application commit: 93198f3f317e6df9d69b665a6da6bbe13681590c, branch feature/january-classroom-readiness. A disposable isolated environment used an automatically initialized local fictional PGlite database; no hosted or production database or student records were used. Its synthetic records disappear when the temporary environment stops.

- The demo teacher entered the dashboard, prepared and locked a custom seventh-grade lesson, and displayed its question and objective on the shared projector. The fictional catalog had no curriculum lesson to select; curriculum-based lesson selection remains unverified.
- The teacher opened the seventh-grade seating chart, entered locked absence-selection mode, selected one fictional student and saved. The seating view and Bell Work recap showed one confirmed absence; other attendance was unchanged.
- A different fictional student signed in through demo access. During a test on-time window, Bell Work appeared first on the dashboard. The student submitted an answer and saw an on-time timestamp and saved confirmation; the teacher saw the count, status, exact response and timestamp.
- In a separate fictional eighth-grade class with a test schedule after the cutoff, a student recorded “still working,” submitted a response, and received a late status. The teacher saw the late submission and check-in while attendance remained unconfirmed.
- Saturday testing required a test-only schedule override and altered fictional class times. Real credential-based authentication, curriculum-linked lessons, real iPad/Safari, and hosted preview workflows with a demonstrably isolated database remain unverified. These checks do not establish full classroom readiness. The prior 110 passing tests were not rerun during this browser rehearsal.
- No application fixes were required by the observed workflow. No production deployment, live records, hosted migrations, or deployment deletion occurred.

# Classroom readiness sprint — 2026-12-19

Branch: feature/january-classroom-readiness. Base: feature/legendary-achievement-experience at 2bfd9b9c2028d9eb13598030fb85dd70efb79f56. January 4, 2027 is the requested classroom target, not a confirmed launch readiness date. No production or hosted student data was accessed, no migrations were applied, and no deployment was deleted.

## Completed and verified

- Reused the existing self-hosted gallery font files in the application instead of downloading Google fonts during the build. This addresses a reproduced fresh-build failure in Next's font loader. TypeScript and the production build passed in an isolated Node 22 environment.
- For Vercel builds only, output tracing excludes the local-development PGlite package. The existing getDb guard requires DATABASE_URL on Vercel; local builds retain PGlite. Across 92 local function traces, unique traced files fell from 41,914,286 to 25,227,358 bytes, with zero PGlite references in the trimmed traces. This is a local tracing measurement, not measured Vercel billing or a reduction in existing deployments.
- Preserved the report fonts (16.8 MB of unique trace files) needed by multilingual PDFs. No production configuration change.
- Focused synthetic-database regression: 66 passed, zero failed or skipped, covering reward engine, Bell Work, attendance, clock, grading, curriculum, pacing, music broadcast, H.A.L.L. and Hall of Legends. A previous Phase III report recorded 329/329 at its earlier revision; no new full-suite pass is claimed. A local seeded fictional landing page returned HTTP 200.
- Team listing returned 33 deployments across ten projects, including eight Dungeon 404 deployments. Vercel did not provide a source file tree for the Git-backed deployment; individual billed function sizes and the precise cause of the reported 10 GB were unavailable. Preserve production and rollback points. Do not delete deployments without explicit approval.

## Outstanding before classroom testing

- Complete authenticated teacher and student walkthroughs on a verified isolated test database; local Chromium attempts closed during page load. Do not point a preview at live student records.
- Verify the teacher's complete daily workflow, grading exports, schedule overrides, and iPad Safari on actual school hardware and Wi-Fi. Bell Work currently appears at the top of the student dashboard; a dedicated automatic landing flow has not been verified.
- Phase IV achievement artwork and collection work were not completed: only the small-screen H.A.L.L. inventory carryover was pushed before this sprint. Earlier uncommitted workspace work was removed by workspace maintenance; do not assume it survived.
- Recheck district data approval, separate production/demo databases, current hosted migrations, and required changes before any real roster. Existing launch documents described 011/012 as not yet applied; verify current state instead of assuming.
- Physical Safari, keyboard and touch, student navigation, reward retries and announcements, and a complete teacher/student rehearsal remain open. The team storage limit may prevent a new preview.

## Fictional test sequence

1. Establish a separate seeded fictional preview database. Do not use real rosters or live records.
2. Sign in as a fictional teacher; publish a fictional lesson and Bell Work, select and save absences in the seating chart, then check late arrivals and exceptions.
3. Sign in as a fictional student on an iPad; submit, retry, refresh, revise late, and check the attendance prompt. Rotate Safari. Check Typing.com, character, inventory, achievements and music review.
4. Confirm teacher submissions and attendance; export a fictional grading workbook and Canvas CSV, using a sandbox course only. Check standard, Wednesday, delay and closure overrides.
5. Verify automatic rewards and H.A.L.L. using fictional activities; confirm one reward/announcement per award.

Miller Bell Work remains future work: reuse stable classroom workflows later while maintaining separate accounts, records and non-gamified branding. The original OASIS and Greiner display were not modified.

---

# Phase III verification — current status (2026-12-19)

**Status: ready for artwork review on a preview; hosted authenticated verification and one inventory presentation issue remain.** This update supersedes older Phase III notes below. The branch began this verification at `62ac7daec98a27075bac1ad33531ea1d36dd2fa7`. Code preview deployment from `ca3bb10a13571afbab78fb5e039ff68aa9d5e2a7`: https://dungeon-404-73yk7p4sv-degenrates.vercel.app/art-preview.html (Vercel READY; gallery returned HTTP 200). No main merge or production deployment.

**Completed:** Six companion and 12 equipment WebPs were visually inspected on a dark background; their alpha bounds have margins and Unit 0.9's antenna is within the canvas. Unit 0.9 now appears beside the character in tested layouts. The loot reveal is layered above the separate H.A.L.L. card so that the reward and controls are visible. Catalog data, reward probabilities and rules were not changed.

**Verification:** Full Node test run completed 329/329, no failures or skips, using Node 24 and `node --experimental-strip-types --test --test-concurrency=3 tests/*.test.ts`; the first complete run was 328/329 because the pilot art test incorrectly assumed the registry could never contain more than six entries. The corrected test explicitly checks all three worlds and all three bosses, checks uniqueness, and checks every registered path. The full rerun began after the test and initial visual fixes; the final companion size/spacing was adjusted while it was running. The final UI adjustment separately passed typecheck and local browser checks. The Vercel preview build succeeded.

A local PGlite database with fictional demo accounts was used for all signed-in actions, with DATABASE_URL and Vercel environment variables unset. A demo crawler saved the girl appearance across reload, previewed Robot, equipped Unit 0.9 and the traffic cone, and opened boxes. A double-click opened one box; reloading preserved the claim and reduced the available count by one. Existing engine coverage checks idempotent box opening. A muted/reduced-motion run produced only a silent zero-volume browser speech unlock and no oscillator calls, with zero confetti; a reward included a H.A.L.L. caption. Local Chromium emulation at 1366×768, 1024×768, 768×1024 and 390×844 showed no horizontal overflow or broken images on the inventory page. Screenshots were saved in the user's Library as final-desktop.png, final-ipad-landscape.png, final-ipad-portrait.png, final-mobile.png and final-loot-mobile.png.

**Remaining:** Hosted preview inventory, character and reward interactions have not been exercised as a signed-in user because its database isolation was not confirmed. The static gallery is accessible; do not use real accounts or award hosted rewards without establishing an isolated test database. H.A.L.L. announcements can still obscure inventory content on small screens outside the loot modal; they are dismissible, but the layout should be refined. Actual physical iPad/Safari and audible voice output have not been tested. Viewport screenshots are browser emulation. Confirm final build/preview after this documentation-only commit.

---

# HANDOFF — Dungeon 404

Running log for whoever picks this up next (Claude Code, ChatGPT Work, or the teacher).
Newest milestone first. Dungeon 404 is an independent experiment; **OASIS is read-only reference material and is never modified.**

## Artwork composition refinement (preview only)

Teacher feedback: the Code Caverns and Nexus Heights character looked pasted over distant railings. Their artwork review now has an original generated, textured near-camera landing deck (1152 × 506 transparent WebP, under `public/art/presentation`, provenance in `docs/premium-art/foreground-deck.json`), foot-contact shadow, cyan/violet lighting and a contained H.A.L.L. interface panel. The deck extends to the hero frame so it reads as foreground rather than a floating portrait. Boot Sector keeps its previous composition. Portraits, world paintings and all gameplay remain unchanged. Static and React review sources stay synchronized; the export helper now handles both webpack and Turbopack font URLs. Production build passes. The earlier full-suite result remains recorded below; this presentation-only follow-up does not change database or reward logic.

## Premium artwork pilot — 14 original assets (`feature/premium-artwork`, preview only)

Started from verified remote `feature/cinematic-projector` at `494900770b0bed419c59dce09c6edd71b72d7202`, preserving the full classroom/East Time history. Delivery: three cinematic world panoramas, three major boss portraits and eight appearance portraits (recruit/human/robot/goosefolk, boy/girl). Generated actual original images, then optimized to manifest paths under `public/art/crawl`; no stock imagery or new paid API. Source/output hashes, dimensions, alpha and bytes: `docs/premium-art/assets.json`; prompts: `docs/premium-art/PROMPTS.md`.

- Worlds: 2560 × 1080, 296,706 / 331,222 / 304,174 bytes (all below 350 KB). Bosses: 1024 square with real transparency. Appearances: 768 square with real transparency. Total fourteen WebPs: 2,061,802 bytes. Alpha-bound portraits are centered with transparent safety margins; no stretched proportions.
- `ADDED_PAINTED`: worlds and bosses. `APPEARANCE_PAINTED`: eight portraits. The existing resolver automatically serves them in character selection, profiles, layered Avatar, encounters and map dossiers. Crawler homepage/current-world and map backdrops now prefer the registered panorama and retain week-scene fallbacks. Locked-world and accessibility states are retained. H.A.L.L.'s animated eight-expression component and voice code remain unchanged.
- Rebuilt manifest/prompts: 339 entries, 83 bundled, 10 vector-final, 246 needed. WebP dimensions are parsed from the real files rather than hard-coded placeholders.
- Review: `/art-preview.html`, a database-free export of the React review at `/art-preview`. World/race/appearance/class-emblem/equipment controls work without authentication or student records. `/art-responsive-preview.html` embeds the same review at tablet portrait, tablet landscape and mobile CSS viewport sizes. These are explicitly artwork demonstrations, not authenticated gameplay sessions.
- Hosted previews intentionally have no database and the existing root database guard stays intact. Do not connect production data to view artwork. Static review bypasses only the app shell as an ordinary public art asset, never an authorization/data endpoint. It uses bundled fonts and no framework hydration. Regenerate it after a successful local build via `node --experimental-strip-types scripts/build-art-preview.ts` (without VERCEL, no DB needed). The exported copy is committed, so hosted builds need no DB.
- Build: changed only the build script to supported `next build --webpack` after hosted Turbopack failed inside its Google-font loader. Existing typefaces and root configuration preserved. Both local webpack production build and hosted preview succeeded.
- No database migration, no hosted DB writes, no scheduler activation, no production environment changes, no auth/XP/reward/mechanic changes, no OASIS changes, no main merge or production deployment. Existing AUTO_MIGRATE policy remains unchanged.

Verification and screenshots: `docs/premium-art/VERIFICATION.md`. Full suite: 321 tests, 318 passed, 3 failed,…24702 tokens truncated…tory are per device, not per account.
- A full page reload needs one tap before H.A.L.L. can speak again (browser autoplay policy).
- The dialogue library is a starter set. ChatGPT is building the larger library and visual identity. New lines go into `QUIPS`, `HYPE_OPENERS`, `REVEAL_LEADS`, `INTRO_LEADS` and `GREETING_*` in `src/lib/hall/script.ts`, and the server-side headline/body library stays in `src/lib/content/announcer.ts`. The `SystemFace` art is unchanged.

**Verification**
- `npm test`: 76/76, including 10 new tests in `tests/hall-monitor.test.ts`:
  - reveal ordering with no spoilers;
  - legendary and mythic reactions;
  - race/class introductions;
  - deterministic replays;
  - every stored trigger becoming a segment;
  - speech text clean-up;
  - queue priority, merge, dedupe and cap;
  - greeting variety;
  - a banned-words safety sweep.
- `tsc` and `npm run build` are clean.
- `tests/navigation_browser.py` passes (33 teacher and 24 crawler destinations).
- A local Chromium run against a local fictional database used a recording stand-in for `speechSynthesis`. Results:
  - orientation needs a tap and then speaks all 6 parts with captions;
  - 7 announcements inserted together play in the order level → legendary → achievement (shown "???" first) → race → merged XP → equip, with 0 overlapping utterances;
  - a reload replays nothing;
  - the voice volume slider reaches the utterance (0.4);
  - voice off means silence with the card still shown;
  - reduced motion shows no confetti;
  - Replay works from the System Feed;
  - with two tabs, only one speaks;
  - iPad emulation shows the tap chip and then speaks;
  - no console errors.
- The test rows were deleted afterwards. Nothing was deployed or migrated, `AUTO_MIGRATE` is untouched and OASIS was not touched.

---

## Sprint 4 · Professional interface foundation

The feature branch adds a shared teacher and crawler shell, seven teacher groups, eight crawler groups, a persistent classroom selector and a mobile navigation drawer. See `DESIGN_SYSTEM.md` for component guidance and `src/components/navigation/groups.ts` for the full route map.

- Teacher entry points include Quick Actions, Class Rosters, Recent Activity, Student Accounts, Projects, Student Progress, Rankings and Artwork. Class pages use the staff member’s existing authorized classroom list. Direct classroom links take precedence over the remembered selection. Campaign controls still act at grade level and weekly imports keep their original scope.
- Crawler entry points include My Crawler, Boss Encounters, Quests, Events, Academic Objectives, Projects, Live Checkpoint, Broadcast Room, Class Rankings, Season Progress and device preferences. The dashboard still surfaces live checks during class. Boss Encounters shows only released floors. The rankings view uses the existing teacher visibility setting.
- Content Studio filters, Codex tabs, equipment controls, CFU bank/history and seasonal controls have direct navigation targets. The two existing projector pages remain available. Student Showcase, Weekly Awards, Grade Leaderboards, additional Classroom Display Tools and Mission Timer are labelled Planned.
- Production continues on the Sprint 3 baseline. The preview shares the Dungeon 404 database. Keep `AUTO_MIGRATE=false`. Sprint 4 changes the presentation and route organization. Authentication, scoring and reward actions, migrations, curriculum data and recovered artwork stay on the baseline implementation.

### Verification

The 63 baseline tests and three new navigation tests pass. The production build includes a TypeScript check. The Chromium browser suite enumerates 33 teacher and 24 crawler menu links, checks deep links and fragment targets, and measures horizontal overflow at 1440 × 900, 820 × 1180 and 390 × 844. It exercises touch drawer selection, keyboard disclosure, focus restoration, back/forward navigation, classroom persistence and role isolation. Tablet and phone coverage uses emulated viewports.

Run from the repository root with Node 22 and installed dependencies:

```sh
env -u DATABASE_URL -u TEST_DATABASE_URL AUTO_MIGRATE=false npm test
env -u DATABASE_URL -u TEST_DATABASE_URL AUTO_MIGRATE=false npm run build
python tests/navigation_browser.py
```

The browser suite requires Python Playwright and Chromium. Set `CHROMIUM_PATH` for a separately installed browser. The test starts its own loopback Next.js server with an isolated temporary directory, fresh local PGlite fixtures and an environment that excludes deployment credentials. All signed-in checks run there.

---

## Sprint 3 · Finalization — migrations 003/004 applied, merged to production

### Recovery plan (prepared and rehearsed before anything was applied)
- **Code:** the previous production deployment (`dpl_7NU5Fb1sraeVxwuLG51irgG8EK9S`, commit 78651a5) remains the instant-rollback target in Vercel. The new code also runs safely on a database without 003/004, because those pages show a "not activated" notice.
- **Database:** a rollback script drops the new tables, the two new `students` columns and the sequence, removes the `broadcastSuggestions` key and deletes the two `schema_migrations` rows. Existing rows are untouched.
  - Rehearsed locally: apply → roll back → the student checksum is identical → apply again succeeds.
  - Script (in one transaction with lock 404001):
    `drop table app_secrets, weekly_xp_import_awards, weekly_xp_import_batches; alter table students drop column include_in_weekly_xp, drop column student_code; alter table broadcast_songs drop constraint broadcast_songs_suggestion; drop table broadcast_ratings, broadcast_suggestions, broadcast_songs; update settings set config = config - 'broadcastSuggestions' where id = 1; delete from schema_migrations where name in ('003_broadcast_room.sql','004_weekly_xp_import.sql');`

### Before (hosted Dungeon 404 project `jlcadmjgqupqjjjfajma`, the only connected project; OASIS ref never touched)
- Migrations: 001 and 002.
- Counts: 77 users (all demo), 75 students, total XP 29,302 (= sum of the ledger), 3,433 XP events, keys 41/16/6 (copper/jade/crystal), 5 sessions.
- Checksums:
  - students (core columns) `1f687a8dcea58d92093d83ec5acd9e78`
  - keys `72b30a67307166333f427d4dda44f94e`
  - XP events `540f5bb056ec044fd34fa60ac2767cc8`
  - settings `c593599eb5af35b18649e37bbd7ab2b9`
  - classrooms `1d444fb16da1962c045bf1fbddde9939`

### Applied
- 003 and 004 ran in **one transaction**: migration advisory lock; a guard that the database is at 002 and that 003/004 aren't already recorded; both migrations; both `schema_migrations` rows.
- A built-in check before commit compared students, XP events, settings, classrooms and user count with the values captured inside the transaction, and verified that every student has a unique ID and the signing key exists. Any difference would have rolled the whole thing back.
- The same script was rehearsed first on a local copy, including a refused second run.

### Verified after
- All five checksums are **identical** to before. Migrations: 001–004.
- Students have IDs NEMS-9001 to NEMS-9075 (unique) and all are included in imports.
- The new columns, indexes and constraints match the local reference exactly (checksums `a4e54118…`, `032b8cfb…`, `e2a31b22…`).
- Every public table has RLS. There are 0 table or sequence grants to `anon`/`authenticated`. The Supabase security advisor reports only the expected INFO note "RLS enabled, no policies": these tables are server-only.

### Hosted preview test (commit adc4a0a, fictional demo accounts)
- I signed in with three short-lived test sessions inserted directly into `sessions` (token hashes only; no passcode was used or seen).
- **Broadcast Room:**
  - The teacher created and opened a song.
  - Student NEMS-9005 rated 5★ with a note; student NEMS-9006 rated 3★ and did not see the note. The average was shown (4/5, 2 votes).
  - Teacher statistics: 2 of 75 voted. The private review list showed 2 entries.
  - The teacher closed voting. A student asking for the teacher page was redirected.
  - **No XP was created by voting** (checked in the database).
  - Afterwards I deleted the test song and its 2 ratings; the audit entries remain.
- **Weekly XP Import:**
  - CSV `NEMS-9005,5,2026-08-03,2026-08-07` → preview "1 ready" → posted.
  - Receipt downloaded: 378 → 383, verified.
  - Re-uploading the same file gave "Nothing new to award".
  - History row, ledger entry (`Weekly XP 2026-08-03 to 2026-08-07 | CSV import`), award row and `xp.weekly_import` audit are all present.
  - **This +5 XP for fictional student NEMS-9005 was left in place as the audit trail of the test** (summer test week, so it won't collide with a real week).
- **Authentication** (preview):
  - Wrong demo passcode → refused. Admin card with wrong passcodes → refused.
  - Published admin password, with no admin passcode or a wrong one → refused.
  - Published demo teacher password → refused ("demo cards only").
  - Wrong password → refused. Published student code → refused.
  - Signed-out API → 401.

### Session invalidation (security transition)
- All sessions of demo accounts were deleted **before** the merge: 8, i.e. 5 older sessions plus the 3 test sessions.
- They were deleted **again** right after production switched to the fixed code: 0 found, so none were created through the old login path in between.
- Anyone signed in before has to sign in again through the protected demo cards.

### Merge and production
- `main` was fast-forwarded 78651a5 → adc4a0a (13 commits, including ChatGPT Work's 4 art commits; no merge commit), then to this documentation commit.
- Production deployment `dpl_FaD7nJXiyforaZ2GPzg52bRRevTT` (adc4a0a) is READY.
- `/api/health` reports ok and connected, migrations 001–004, seeded.
- Signed out: `/api/checkpoint` → 401, and `/teacher/xp-import` serves the sign-in page with passcode fields on every demo card.
- No runtime errors in Vercel.
- The browser login checks above ran against the preview of the same commit with the same environment variables. My sandbox can't reach the production host directly; production was checked through Vercel's fetch tool.
- Database after: total XP 29,307 (29,302 + the 5 test XP), keys and settings unchanged, 0 sessions, 0 songs, 1 import batch.
- `AUTO_MIGRATE=false` was not changed.

---

## Sprint 3 · Milestone 3 — Weekly XP CSV import (OASIS Weekly XP // CSV Import)

**Status: live in production. Migration 004 was applied in Sprint 3 finalization (see above).**

### What it does (`/teacher/xp-import`, new nav link "Weekly XP Import")
- **CSV upload**, in the same format as OASIS: `oasis_id,xp,week_start,week_end,keys_to_award` (keys optional; any column order; BOM/CRLF accepted; 500 rows / 256 KB).
  - Templates: blank, or pre-filled with your students' IDs.
- **Preview** of every row before anything is written: student, class, XP before and after, new keys, key bonus.
  - Each row gets a status: ready, no change, already posted, needs review, inactive, or excluded.
  - Duplicate IDs and mixed weeks are rejected.
  - A week overlapping one already posted needs review, including hand-entered "Weekly XP YYYY-MM-DD to YYYY-MM-DD" awards.
  - Any row needing review blocks posting.
- **Posting** requires a confirmation checkbox.
  - It runs as one all-or-nothing transaction, with an idempotent request id: retrying returns the original receipt and never adds twice.
  - The reviewed preview is HMAC-signed and valid for 10 minutes; if anything changed since, posting is refused.
  - Every resulting balance is verified.
  - XP reason: `Weekly XP <start> to <end> | CSV import`. Audit action: `xp.weekly_import`.
- **Optional keycard awards** through the normal keycard rules: one-time bonus per season plus the keycard's loot box.
- **Downloadable receipts**: immediately after posting, and later from the paged Import history.
- **XP history and audit**: a recent imported-XP ledger on the page. Full per-student history and Undo are on the student page. Every import, ID change and inclusion change is in Audit History.
- **Stable student IDs and exclusion controls**:
  - Every student has a unique `NEMS-###` ID; demo IDs start at NEMS-9001 and are fictional.
  - Teachers can edit IDs to match their roster and bulk include/exclude students.
  - Everything is scoped to the teacher's own classes (admins see all).

### Files
- `db/migrations/004_weekly_xp_import.sql`
- `src/lib/xp-import/{model,server}.ts`
- `src/app/actions/weekly-xp.ts`
- `src/app/teacher/xp-import/{page,client}.tsx`
- `tests/weekly-xp.test.ts` (13 tests)

### Migration 004 (approved and applied in finalization)
This migration is additive, but unlike 003 it **adds two columns to the existing `students` table**:
- `student_code text not null unique`, filled automatically from a new sequence `student_code_seq` starting at 9001. On hosted, this gives each existing (fictional) student an ID NEMS-9001, NEMS-9002, … in no particular order. No existing value changes.
- `include_in_weekly_xp boolean not null default true`.

It also creates:
- `weekly_xp_import_batches` and `weekly_xp_import_awards`;
- `app_secrets`, with one row: a random 244-bit preview-signing key generated inside the database and never shown or logged.

All three new tables get RLS enabled and `anon`/`authenticated` privileges revoked.

**What does not change:** XP, levels, keys, settings, users and classrooms. Adding the columns rewrites the `students` table once (75 rows, instant).

**How it would be applied:** the same verified procedure as 002. That means one transaction with the migration lock, then before/after checksums of XP totals, keys and settings, and of student rows with the new columns excluded. `AUTO_MIGRATE` stays `false`.

### Tests run
- `npm test`: **63/63** on PGlite and **63/63** on local Postgres 16, including 3 real concurrent connections posting the same week (exactly one succeeds). `tsc` is clean, and `next build` passes.
- Local browser run (Chromium, fictional data), with no console errors:
  - a duplicate-ID CSV is rejected;
  - an unmatched ID blocks posting;
  - excluding a student shows it as "excluded";
  - a CSV with BOM and reordered columns previews 2 ready / 2 skipped;
  - posting 165 XP and 1 jade key gives a receipt download whose rows match the database;
  - history and ledger rows appear, and the history receipt downloads;
  - re-uploading the same file gives "Nothing new to award";
  - a duplicate ID edit is refused, and a valid ID edit is saved;
  - a student who opens the page is redirected to `/crawler`.
- Not tested on the hosted preview, because the hosted database has no 004.

---

## Sprint 3 · Milestone 2 — The Broadcast Room (OASIS Friday Throwback / Music Time Capsule)

**Status: live in production. Migration 003 was applied in Sprint 3 finalization (see above).**

### What it does
- **Teacher, `/teacher/broadcast`** (new nav link "Broadcast Room"):
  - Add the song of the week (title, artist, year, week, video link) as a draft, published, or open for voting.
  - Controls: publish / unpublish / open voting / close voting / reopen / edit details / delete unused draft. Only one song can be open per season, and opening one closes the other.
  - Live statistics for any song: average, votes out of active students, a 1–5 distribution chart, and tables by grade and by class.
  - Historical archive across seasons: search, season/status/grade filters, five sort orders, 25 per page.
  - Moderated song suggestions (off by default) with an approve → draft / decline queue.
- **Teacher, `/teacher/broadcast/[id]`**: private reviews (name, crawler name, class, rating, note, time), 50 per page, filtered by class, rating, status or written-only. Mark reviewed / hidden / new. Teachers see only their own classes; admins see all.
- **Student, `/crawler`**: the "📻 The Broadcast Room" panel shows the song, year and video link (link only, never embedded).
  - One final 1–5 rating with an optional 200-character note that only teachers read; after voting, the class average and vote count.
  - Optional suggestion form when the teacher turns it on.
- **No XP for music ratings** (policy unchanged; tested).
- OASIS privacy rules kept: comments never reach students or the projector; only active students in the active season can vote; the student id always comes from the session.

### Files
- `db/migrations/003_broadcast_room.sql`
- `src/lib/broadcast.ts`
- `src/app/actions/broadcast.ts`
- `src/app/teacher/broadcast/{page,client}.tsx` and `src/app/teacher/broadcast/[id]/page.tsx`
- `src/components/broadcast/{panel,forms}.tsx`
- `src/components/rating-distribution.tsx`
- `tests/broadcast.test.ts` (9 tests)
- Seed: `seedBroadcast` in `src/lib/seed.ts`. On a fresh demo database it adds 3 closed songs with fictional ratings.
- A new season now closes the previous season's open song (`createSeasonAction`). The suggestion toggle is stored as `broadcastSuggestions` in the settings config.

**Note on commit d1ad9fd:** the Milestone 1 report commit accidentally also included the first versions of `003_broadcast_room.sql`, `src/lib/broadcast.ts` and `tests/broadcast.test.ts`, because untracked files were picked up. They had no runtime effect: nothing imported them, and the hosted database does not have 003. The Milestone 2 commit completes them. History was left as is rather than force-pushed.

### Migration 003 (approved and applied in finalization)
It only **adds**; it changes no existing table or row:
- 3 new tables:
  - `broadcast_songs`, with a unique partial index for one open song per season;
  - `broadcast_ratings`, with primary key (song, student), rating 1–5 and note ≤ 200;
  - `broadcast_suggestions`.
- 6 indexes and 1 foreign key between the new tables.
- Row-level security enabled on all three tables, and `anon`/`authenticated` privileges revoked (the same posture as 001/002: only the server connection reads them).
- No changes to students, XP, settings rows, users or classrooms. The suggestion toggle defaults to off with no settings write.
- The hosted database does not get the 3 demo songs. Seeding only runs on a fresh database; you would add real weekly songs yourself.
- How it would be applied: the same procedure as 002.
  - One transaction with the migration advisory lock, a guard that 003 isn't already recorded, then `insert into schema_migrations`.
  - Before/after checksums of students, XP totals and settings.
  - `AUTO_MIGRATE` stays `false`.

### Tests run
- `npm test`: **50/50** on PGlite and **50/50** on a local Postgres 16. `tsc` is clean, and `next build` passes.
- Local browser run (Chromium, local Postgres, demo mode, fictional data), with no console errors:
  - nav link; archive (3 seeded songs); search "blue" and "highest rated, 7th grade";
  - teacher adds and opens a song; a student rates 4★ with a note and sees the class average; the note is not visible to that student or to another student;
  - a suggestion is sent → approved into a draft; the review is hidden → it shows under the "hidden" filter;
  - voting closed; a student who opens `/teacher/broadcast` is redirected to `/crawler`.
- Not tested on the hosted preview, because the hosted database has no 003.

---

## Sprint 3 · Milestone 1 — Hosted CFU activated

### Vercel environment (verified without reading any secret value)
- `ADMIN_PASSCODE`, `DEMO_PASSCODE` and `DATABASE_URL` are stored as *sensitive* for Production and Preview.
- `AUTO_MIGRATE=false` and `DEMO_MODE=true` apply to Production and Preview.
- On the redeployed preview, the admin demo card is shown *with* a passcode field, which only happens when `ADMIN_PASSCODE` is at least 12 characters. Every demo card asks for the demo passcode, so `DEMO_PASSCODE` is set.

### Database (Supabase `jlcadmjgqupqjjjfajma`, the only connected project; OASIS is untouched)
- **Before:** only `001_dungeon_core.sql`; 75 students, total XP 29,279, 3,426 XP events. Checksums of `students` and `settings` were recorded.
- **Migration `002_live_checkpoint.sql`** was applied in one transaction, holding the same advisory lock the app uses for migrations. It first checks this is the Dungeon 404 database and that 002 isn't already applied. The applied schema (columns, constraints, indexes) matches the locally tested schema exactly.
- **RLS** is on for every public table, and `anon` / `authenticated` have no grants on any of them.
- **Existing data is unchanged:** the `students` and `settings` checksums and the XP totals match the before snapshot.
- **Curriculum:** 115 lessons (G6 37 / G7 38 / G8 40), 464 questions and 468 revision records. The content checksums match a reference import made locally with the same code.
  - The bank was imported by the deployed app itself (`ensureCurriculum`, new). The first staff visit to `/teacher/cfu` runs the tested `seedCurriculum` under the seed lock; it is repeat- and concurrency-safe (regression test).
  - It was not sent through the database tool, because pasting about 760 KB of SQL would have risked transcription errors.
- `AUTO_MIGRATE` is still `false`.

### Deployed test (preview `feature/backend-stability`, real browser)
- **CFU flow passed:**
  - Teacher launched the Q1–Q3 set; a student answered with a server countdown and earned +2/+5 XP.
  - The projector showed no answer key or teaching point, and the student got 404 on the teacher view.
  - End + reveal worked, with a private set result.
  - A reflection earned +7 XP; moderation reached the projector; history showed the checks.
- **Test footprint (fictional data only):**
  - One test student, `QuantumOtter42`, earned 2 + 7 + 7 + 7 XP.
  - 4 checks remain in that class's history.
  - The demo reset clears both.
- **Access protections:**
  - Wrong demo passcode and wrong administrator passcode are refused, on the demo cards and on the ordinary staff form.
  - Signed out, `/teacher/cfu` redirects to sign-in and `/api/checkpoint` returns 401.
- **Gap found and fixed (c111aa1):** ordinary sign-in accepted the README's published demo passwords (`demo.teacher` and student code `4040`), bypassing `DEMO_PASSCODE` and `DEMO_MODE`. Deployed demo accounts now sign in only through the demo cards. Real accounts and local development are unchanged. The fix was re-verified on the preview.
- ⚠️ **Production (`main`) still has that bypass until this branch is merged** with your approval. Production and preview share the database.

### New environment for this work
A personal "Dungeon 404" Claude cloud environment allows exactly one extra host: the branch's stable preview URL. It was created with your approval so the preview could be browser-tested.

---

## Milestone 3 — Check for Understanding restored (Assignment 3)

Teacher-facing name: **Check for Understanding** (`/teacher/cfu`). Student-facing name: **Live Checkpoint** (panel on `/crawler`). Projector: `/display/checkpoint?c=<class>`.
The OASIS implementation was the reference throughout; nothing in OASIS was changed.

### What exists now
- **Curriculum bank.** The OASIS bank (`db/curriculum/OASIS_CFU_Question_Bank_All_Grades.json`, byte-identical, SHA-256 checked on import) plus the Grade 8 Day 15 observation cards and reviewed notes. That is 460 bank questions + 4 observation cards, across 115 lessons (G6 37, G7 38, G8 40). The import is repeat-safe and never overwrites teacher edits.
- **Teacher page.** Class tabs → world group → lesson. Each question card shows the private *When to use* teaching point, the key and per-answer diagnostics. Per-question launch with understanding thresholds; launching Q1–Q3 as an objective set (90 s); editing with stale-edit conflict detection (content edits flag the teaching point for review); a teaching-point editor with *mark reviewed*; archive/restore of questions and lessons; + Recheck / + Alternate / + Extra; ad-hoc Live Check / Live Poll (MC, True/False, short, confidence); and history with a round selector.
- **Live control.** A private roster with each student's answer. Private preview of accuracy and the 🟢/🟡/🔴 recommendation. End, Reveal (only after ending), Hide, Reopen (new attempt), Reset (new round) and Archive, for one question or the whole set. Reflection moderation: edit, approve, update, remove and clear board cards.
- **Rules carried over from OASIS.** Server-clock timers (30 s objective / 10 s confidence / 60 s reflection / 90 s set). Choices are shuffled once per launch, and scoring uses answer *content*. XP is automatic and once per question: +2 participation, +5 correct, and +5 for a reflection within 60 s. Accuracy counts submitted answers only. The projector and student payloads come from an allowlist with no names, no IDs, no teaching points, and no key until the check is ended and revealed.
- **Tests.** `tests/cfu.test.ts` has 10 tests. The full suite is 39/39 on PGlite and 39/39 on real Postgres 16. An end-to-end browser run against Postgres covered launching a set, a student answering Q1–Q3, the projector showing no key or teaching point, end + reveal, a reflection with the +7 XP total, moderation reaching the projector, and history.

### ⚠️ Action needed before CFU works on Vercel
**Migration `002_live_checkpoint.sql` has NOT been applied to the Dungeon 404 Supabase database** (`jlcadmjgqupqjjjfajma`). Production and previews share that database and have `AUTO_MIGRATE=false`, so until it is applied, `/teacher/cfu` and `/api/checkpoint` will return errors on deployments. The rest of the app is unaffected.
To apply it once approved, run `DATABASE_URL=<Dungeon 404 URL> npm run db:setup` from a trusted machine. That command applies 002 under the migration lock and imports the curriculum. It is additive only: new tables, and no changes to existing ones.

### Known gaps (documented in `docs/LIMITATIONS.md` and `FEATURE_PARITY.md` §1)
- Polling (3–4 s) replaces OASIS Realtime.
- History shows the latest 20 rows per class, with no paging controls.
- Lesson selection is kept in the URL, not in local storage.
- The OASIS True/False wording revision is not imported, because it is pending approval in OASIS.
- The UI is deliberately plain; the visual redesign is for ChatGPT Work. The only navigation change is one sidebar link plus a "Checkpoint Projector" link.

---

## Milestone 2 — OASIS feature parity audit (Assignment 2)

- `FEATURE_PARITY.md` compares every OASIS feature (read-only review of `kylegoshorn/theoasis` @ `14f73e6`) with Dungeon 404, with status marks and a recommended build order.
- **Biggest gaps:** CFU / Live Check plus the 460-question curriculum bank (now Assignment 3), weekly XP CSV import, the music rating feature, class display content (bell work and so on), grade leaderboards, weekly awards, and the timer.
- **At parity:** XP thresholds, keycards and their +100 bonus, project-help rules, the 26-seat room layout, and quick points.
- OASIS was not modified in any way: no commits, no database access, no deployments.

---

## Milestone 1 — Backend stability (Assignment 1)

### What was wrong
The Vercel runtime-error history (7 days) showed three error groups on `/`:
1. `password authentication failed` — a wrong `DATABASE_URL` password (fixed by the teacher earlier; none since).
2. `settings_config_check` violation — postgres.js double-encoded jsonb parameters (fixed on `main` in 78651a5; none since).
3. `duplicate key … app_users_username_ci (demo.overseer)` — **two serverless instances cold-started together and both ran migrate + seed.** Reproduced locally against real Postgres 16: with the old code, 2 of 3 simultaneous boots crashed.

The security review also found that **anyone visiting the public site could become administrator**, through the one-click "Enter as Admin" demo card or the admin password published in the README. The admin can wipe the demo and change game rules.

### What changed
- **Concurrency-safe, repeatable migrations and seeding** (`src/lib/db.ts`, `src/lib/seed.ts`):
  - `migrate()` runs in one transaction holding `pg_advisory_xact_lock(404001)`. It applies only files missing from `schema_migrations`. A failed migration rolls back completely, so it can be fixed and rerun.
  - `ensureSeeded()` holds lock 404002, rechecks under the lock and seeds at most once.
  - `syncContent()` (`npm run db:content`) and **Reset demo** take the same seed lock.
  - Multi-statement SQL now goes through `exec` (the simple protocol) on both drivers.
- **Administrator gate** (`src/lib/access-policy.ts`, wired into `src/lib/auth.ts` and `src/app/actions/auth.ts`):
  - On a deployment, admin sign-in (password or demo switch) also requires `ADMIN_PASSCODE` (≥12 characters).
  - With no passcode configured, admin access is **disabled** and the admin demo card is hidden.
  - Admin sessions are bound to the current passcode through an `httpOnly` cookie, so changing or removing the passcode signs every admin out.
  - Locally (`npm run dev`, tests) nothing changes.
- **Demo login hardening:**
  - The rate limit is now checked *before* the passcode.
  - The passcode is compared in constant time.
  - The cookie stores a hash, not the passcode.
  - `DEMO_MODE` now defaults to **off on deployments**; production already sets `DEMO_MODE=true` explicitly.
- **Other sign-in fixes:** staff login is also rate-limited per username, and expired sessions are pruned occasionally.
- **`/api/health`** reports database connectivity, applied migrations and seeded status. It shows no secrets.
- **Docs:** README, docs/SECURITY.md, docs/DEPLOYMENT.md, docs/LIMITATIONS.md and .env.example.

### Verification
- `npx tsc --noEmit` passes.
- `npm test` passes 29/29 on PGlite, and 29/29 against local Postgres 16 (`TEST_DATABASE_URL=…`).
- New tests in `tests/stability.test.ts`:
  - concurrent first boots (3 separate connections on real Postgres) seed exactly once;
  - repeated migrate, seed and content sync are no-ops;
  - a failed migration rolls back and can be retried;
  - demo-mode defaults, admin gate, admin-session binding, and constant-time and hashed secrets.
- Browser end-to-end (Playwright, production build):
  - The local smoke, teacher, loot and authorization scripts pass.
  - In simulated deployment mode without `ADMIN_PASSCODE`: the admin card is hidden and admin password login is refused, while teacher and student demos work.
  - With `ADMIN_PASSCODE`: a wrong or missing passcode is refused; the correct one reaches `/teacher/admin`.
- Supabase (`jlcadmjgqupqjjjfajma`): connected, migration `001_dungeon_core.sql`, seeded, RLS on every table, no `anon`/`authenticated` grants, 0 non-demo accounts.

### Action needed from the teacher before or when merging
1. In Vercel → dungeon-404 → Settings → Environment Variables, add **`ADMIN_PASSCODE`** (12+ characters, Production + Preview). Until then, **admin access is disabled** on deployments running this branch. Teacher and student demos are unaffected.
2. Recommended: set **`DEMO_PASSCODE`** too, so random visitors can't use the demo switcher.
3. Keep `AUTO_MIGRATE=false` on Vercel. Preview deployments share the production database.

### Not changed or still open
- The demo passwords in README stay public by design (fictional demo). On deployments they no longer grant admin.
- Login rate limits are keyed by the first `x-forwarded-for` value (Vercel sets it). That is fine on Vercel but spoofable behind another proxy.

## Sprint 8 automation preview

Branch feature/automated-dungeon begins at verified Sprint 7 commit 696267c74ca9d2e3939987b3752ecf33852e2959. Earlier unfinished Sprint 5 edits remain in their original checkout. Read AUTOMATION_PLAN.md for the audit, correction policy and future calendar and Automation Center requirements.

Delivered centralized academic evaluation on canonical CFU submission, close and expiry and teacher objective verification. Evidence is scoped to the active season. Existing project, quiz and linked recheck improvement IDs are reused. Four CFU badges carry no XP or loot rewards. Academic announcements are private. Teacher revocations block automatic re-award. Weekly import receipts include actual achievement and box grant counts and retain replay behavior. Duplicate/common loot incidents have a private 15-minute category cooldown.

Other incident sources, broader redemption claims and calendar execution remain deferred as documented. No migrations or hosted test writes were applied. Keep AUTO_MIGRATE=false. Production remains on main. Cross-connection Postgres concurrency and hosted signed-in flows require additional verification before production approval.

Sprint 8 verification checkpoint

- All 97 automated tests pass, including all 96 baseline tests.
- Production build and Vercel preview build pass.
- New regression covers verified versus excused objective evidence, first completed scored CFU, current-round reset behavior, repeat evaluation, private academic announcements, teacher revocation suppression and incident cooldown.
- Existing tests continue to cover import replay and concurrent posting, authorization, privacy and H.A.L.L. queue behavior.
- No cross-connection PostgreSQL concurrency test or hosted signed-in test was performed. Local fixtures use embedded Postgres.
- Local Chromium navigation suite passed all 33 teacher and 24 crawler destinations at desktop, iPad and phone viewports, including role guards, sign-out, classroom persistence and keyboard/touch menus. This is browser emulation, not physical iPad hardware testing.

## Sprint 9 · The Self-Running Season

Branch feature/season-automation begins at verified remote Sprint 8 commit 217ab8952a3d02dacdfcf306119d42475579cf23. All earlier contributions are retained. Sprint 8 baseline passed 97/97 tests before these changes.

The academic audit fixed premature improvement eligibility and concurrent XP request checks. New Season Control is available from Administration and Campaigns. It manages per-grade calendars, holidays, nine adjustable weeks, pause/resume, manual week override, dry runs and recent automatic event history. Three major encounters are shown in configured campaigns, using existing content and verified objective completion. Nine story episodes and a staff-only completion summary are delivered transactionally through a durable event ledger. See AUTOMATION_PLAN.md for exact evidence and correction rules.

Migration 005_season_automation.sql is additive and tested locally. It has NOT been applied to the hosted database. The preview's Season Control page explains that the migration is required. Existing gameplay continues on 001–004. Keep AUTO_MIGRATE=false.

External hourly scheduling is prepared as an inert example in docs/season-scheduler.example.yml. The endpoint requires SEASON_SCHEDULER_SECRET. No scheduler secret, workflow, hosted migration or production environment variable was installed. Activation requires explicit teacher approval. Authorized teacher page requests provide server-side reconciliation in the meantime.

The existing administrator season-creation flow remains the next-quarter review entry point. Automatic completion does not delete, reset or archive progress. Remaining optional incident integrations are deferred. No original OASIS resource was modified.

Sprint 9 verification

The original 97 tests passed before development. The expanded suite has 103 tests and passes on isolated local PostgreSQL with independent database connections. Coverage includes canonical comparable rechecks, revised records, duplicate XP requests and rewards, durable scheduled delivery, calendar boundaries, school holidays, daylight saving changes, pause/resume, overrides, verified boss completion and unapproved scheduler requests. All six calendar/audit regressions also run through the standard test command with embedded Postgres.

Local browser checks cover 34 teacher and 24 student destinations at desktop, iPad and phone viewports. Season Control is exercised with fictional data for date editing, holiday generation, manual week override, pause persistence, dry run and unauthenticated scheduler rejection. Tablet coverage is browser emulation. Production builds pass. Hosted signed-in and enabled-scheduler verification remain gated by migration/setup approval.

## Sprint 10 — Premium Command Center (preview only)

Base remote feature/season-automation verified at 03dc84df665141190bdc1021ed54b041edaa2561. New branch feature/premium-command-center. Older teacher-command-center at 3bb9b8c reviewed: persistent selector, navigation shell, roster actions and native dialogs were retained through the newer base. No reversion or cherry-pick from the old codebase.

Delivered: private teacher dashboard with grade/period, configured instructional week/world, boss schedule cue, live CFU, active roster count, weekly net XP ledger, recent loot/achievements, unverified-required-record count and quick classroom links. Existing roster provides bulk XP/keycards and recent activity in an expandable section. Seating adds optional private student-tool modal while preserving immediate XP taps and help-seat mode. Automation Center extends Season Control with infrastructure states, weekly schedule, scoped automatic achievement count and loot history; existing calendar save, pause/resume, dry-run, manual controls and audit retained.

Quiet mode: new additive 006_classroom_quiet.sql, staff scope authorization and audit, authenticated class policy in crawler feed, silent narration/effects, reduced celebration motion and quiet history archival without resume backlog. Preferences remain individual and unchanged when class quiet ends. Rewards, objectives and CFU scoring are untouched. Poll delay: foreground about 8 seconds, background about 30 seconds. Offline devices retain last fetched state; initial audio fails silent until policy loads.

Verification: Sprint 9 baseline 103/103; final expanded suite 105/105, TypeScript and production build pass. Desktop and iPad screenshots and browser evidence in docs/sprint10. Existing tests cover help deduction/exemptions/undo, calendar holidays/DST, world progression, boss requirements, retry idempotency, scheduler auth and migration absence. New test covers quiet-mode staff authorization, cross-class isolation, defaults, toggles and audit. Desktop/iPad browser checks cover class switching persistence, quick tool links, quiet enable/disable and seating dialog. Real iPad Safari and hosted authenticated checks remain unverified.

Approval gates: hosted migration 005 (existing) and 006 (new) have NOT been applied. AUTO_MIGRATE remains false for hosted execution. No external scheduler activation, environment edits, production deployment, main merge, paid service or original OASIS changes. Preview on the older schema intentionally shows unavailable states. Scheduler connection and last successful execution remain explicitly unverified: no durable heartbeat exists. Proposed configurable boss criteria are documented in AUTOMATION_PLAN.md and are NOT implemented or approved. Existing all-active/all-required academic and reward rules remain unchanged.

Remaining: richer inline seating keycards/help without mode navigation; bell work, timers/countdowns, Typing.com reminders, custom weekly awards, showcase, grade boards and export/backup. Prioritized plan in FEATURE_PARITY.md. Reward dashboard history includes all sources, labelled accordingly; academic review counts missing records rather than claiming submissions. Homepage boss cue is scheduled week, not a live eligibility verdict. No new enable flags beyond existing pause controls; future independent automation switches need additive schema and review.

## Sprint 12 — The Hall of Legends (preview only)

Branch `feature/hall-of-legends` from `feature/premium-command-center` @ `4e42c79`. Not merged; production untouched. See PARALLEL_INTEGRATION.md for migration and merge notes.

**Teacher:** Weekly Activities ▸ *Weekly Awards* (`/teacher/awards`): grant to one or many crawlers (category, custom title/description, optional XP bonus capped at the existing custom XP limit, week label, optional publish date), suggestions from verified records, correct, undo with XP reversal, publish due drafts, history by week. *Hall of Legends* (`/teacher/legends`): switches for Hall, Showcase, grade board, schoolwide board, board size; per-student privacy; preview of what students see. *Student Showcase* (`/teacher/showcase`): review queue, approve/feature/edit/archive/remove, add for a student. Analytics ▸ *Grade Leaderboards* (`/teacher/leaderboards`): full-class teacher view with real names (not for projection).

**Crawler:** Collection ▸ *Hall of Legends* (`/crawler/legends`, includes the private trophy shelf and privacy controls) and *Student Showcase* (`/crawler/showcase`); Rankings ▸ *Leaderboards* (`/crawler/leaderboards`, class/grade/school × week/season/lifetime, plus personal progress).

**Defaults:** every public recognition surface is off. The class board still follows the existing `rankings_enabled` switch.

**Requires:** `db/migrations/050_hall_of_legends.sql` (local only; not applied to hosted). Without it, pages show a clear notice. AUTO_MIGRATE stays false. No scheduler; scheduled awards publish when the teacher presses *Publish due awards*.

**Limitations:** no image uploads (links only; screenshots open as links, not embedded); award emblems and the Hall banner are not painted yet (CSS plaques used); scheduled award publishing is teacher-triggered; grade "level" on the Showcase is the class grade; recognition is not shown on the projector display (display untouched by design).

## Sprint 13 — The New Crawler Intake (preview only)

Branch `feature/crawler-intake` from `feature/hall-of-legends` @ `29c2b4d`. Not merged. Production, the hosted database and the production environment variables are untouched. New migration: `db/migrations/060_crawler_intake.sql`, local only.

**Commits:**
- `86981e5` A: audit
- `d940588` B: roster import
- `5373f37` C: Quarterly Setup Wizard
- `6b41f7c` D: student management and orientation
- `c0350e6` E: security audit and migration rehearsal
- F: docs, fixes and screenshots (`docs/sprint13/`)

### What was built
- **Roster Import** (`/teacher/roster-import`): CSV or XLSX upload with a downloadable template.
  - A dry-run preview sorts each row as New, Existing, Transfer, Returning, Needs decision (ambiguous), Outside your classes, or Needs correction.
  - Students are matched only by district ID or email, never by name alone. Ambiguous rows need an explicit skip, accept or create decision.
  - Committing needs the preview's hash. A replay returns the same receipt, and every import is logged.
  - Printable sign-in cards show 6-digit codes once; only a hash is stored.
  - Students missing from the file are deactivated only if the teacher opts in.
- **Quarterly Setup Wizard** (`/teacher/quarter-setup`, admin only), nine steps:
  1. Name and reporting period
  2. Dates and holidays
  3. Grades
  4. Classrooms and periods (with a rollover from the current classes)
  5. Rosters
  6. Returning students
  7. Starting conditions
  8. Preview
  9. Activation, by typing `START <NAME>`

  Activation reuses Season Control through `startSeason` (moved unchanged out of `createSeasonAction`). It writes paused calendars per grade when 005 is present. It never resets the current quarter and never deletes anything. The Intelligent Classroom templates appear only as a marked integration point.
- **Student Management** (`/teacher/students`):
  - Search and filter, transfer with enrollment history, deactivate and restore. Bulk deactivation requires typing `DEACTIVATE <n>`.
  - Returning-student review, replay orientation, and per-student history.
- **Crawler orientation** (`/crawler/welcome`, plus a banner on the crawler home):
  - The student confirms their class and picks a generated gamer tag once, which also becomes their sign-in name.
  - Short original H.A.L.L. lines explain XP, keycards, achievements and objectives, and show where activities are.
  - It can be skipped, and it respects quiet mode and reduced motion. There are no classroom join codes, and a student cannot claim another student's identity.
- **Security audit** (docs/SECURITY_AUDIT.md): 0 Critical findings.
  - S13-1 (High) was **fixed**: teacher-created students were flagged as demo accounts and could not sign in on a real deployment.
  - S13-2 (4-digit codes) and S13-3 (Content Studio editable by every teacher) are Medium and need the teacher's decision.
  - There are four Low and two Info findings.
- **Migration rehearsal** (docs/MIGRATION_REHEARSAL.md, `scripts/rehearse-migrations.ts`, local Postgres 16): every scenario passed.
  - fresh install
  - upgrade from the hosted state (001–004 → 005/006 → 050 → 060)
  - repeat run
  - failure rollback
  - concurrent runs
- **Docs:**
  - LAUNCH_READINESS.md (new).
  - AUTOMATION_PLAN.md: a deferred design for scheduled weekly awards; no scheduler was built.
  - PARALLEL_INTEGRATION.md: the 060 and student/enrollment interface contract and the merge order.
  - FEATURE_PARITY.md: the Sprint 13 table.

### Shared files changed
- `src/app/actions/teacher.ts`: `createStudentAction` sets `is_demo` from `demoModeEnabled()` (the S13-1 fix) and opens an enrollment row. Activate/deactivate and move delegate to `src/lib/intake/students.ts`. `createSeasonAction` now calls `startSeason` (`src/lib/season/rollover.ts`) with unchanged behaviour.
- `src/components/navigation/groups.ts`: new entries Roster Import, Student Management, Quarterly Setup and Orientation.
- `src/app/crawler/page.tsx`: the orientation banner.

### Verification
- **Tests:** 141/141 pass on PGlite and on real Postgres 16. The original 120 tests are preserved, and 21 are new.
- **Checks:** typecheck is clean, and the production build passes.
- **End to end:** Playwright ran against `next start` with local Postgres and fictional data, on desktop at 1440×900 and in iPad emulation. There were 0 console errors and 0 horizontal overflow.
  - Roster import ran through preview → decisions → commit → cards → re-preview showing everything as Existing.
  - Transfer, deactivate and restore worked.
  - A teacher was blocked from the wizard; the admin activated a fictional quarter with 3 calendars.
  - The orientation tag choice and skip worked.
- Screenshots are in `docs/sprint13/`.
- **Hosted preview:** `dungeon-404-git-feature-crawler-intake-degenrates.vercel.app` (deployment `dpl_5DooNdrrasLf74iHfMfFQN11aDFP`, Ready). `/api/health` reports the database connected with 001–004. Signed out, `/teacher/roster-import` and its template redirect to the landing page.

### Limitations
- Hosted is still on 001–004, so the new pages on the preview show "migration 060 required".
- On a `DEMO_MODE=true` deployment, imported students are demo accounts. They can enter only through the demo cards, not with their codes. A real launch needs `DEMO_MODE` off (see LAUNCH_READINESS.md).
- The Intelligent Classroom lesson templates, schedules and rubrics are an integration point only.
- Guardian contacts are stored, but nothing sends messages to them.
- There is no erase or delete tool; the app only deactivates.
- Scheduled awards are a design only.
- The XLSX reader handles plain worksheets only: no formulas evaluated, first sheet only.
- iPad and projector testing on real hardware has not been done.

### Needs teacher approval
1. Hosted migrations 005, 006, 050 and 060, after a backup.
2. Code length (S13-2) and Content Studio roles (S13-3).
3. District approval before any real roster.
4. A non-demo deployment for real students.
5. Merge order across Sprints 5–13 and the Work branches.
6. Any scheduler.

## Sprint 11 — Intelligent Classroom, Milestones A–C

Branch: feature/intelligent-classroom. Base verified against remote feature/premium-command-center at 4e42c79b7897738117084e8bdcaa44d51d2923e8. Original OASIS source was reviewed read-only through GitHub (display API/page and teacher page); no OASIS database, deployment or real student data was accessed or changed.

Delivered: reusable teacher-owned lesson templates, grade/week/world/day organization, existing CFU lesson references, transactional JSON imports, per-class automatic/customized/manual drafts, saved-draft preview and explicit publication. Public display uses an allowlist, five-second refresh and the frozen Bell Work question once a session exists. Private grading guidance and teacher notes never reach projection.

Bell Work: configurable school-local schedules, supplied four classroom defaults, automatic Wednesday schedule, explicit delay/date overrides, holidays and active-season bounds; no sixth-grade schedule guesses. Roster/question/guidance snapshots, server-clock windows and submissions, unique canonical response, immutable first text/time, versioned revisions with their applicable deadline, late-revision status and stale-save rejection. Students use their enrolled class. No new XP or rewards.

Attendance: private seating and attention-first live recap, bulk present/absent, late arrival, correction/undo audit, technical flags, per-student timing exceptions, first self-reported check-in, discrepancy alerts and linked individual makeup windows. Finalize/reopen does not stop late submissions. Missing work never means absent, and student activity never overwrites teacher confirmation. Existing seating XP/help/keycards and crawler navigation are preserved.

New additive migrations: 007_lesson_library.sql, 008_bell_work.sql, 009_bell_attendance.sql. Existing 005/006 remain unapplied hosted dependencies. None were applied to hosted Supabase. AUTO_MIGRATE stays false hosted; no scheduler activation, production environment change, main merge or production deployment. New tables enable RLS and deny direct client access; server operations authenticate and enforce class/student scope. Local validation uses fictional isolated databases only.

Delivery boundary: A–C only. D–G (weekly grading/XLSX/prompt, Gemini results, Canvas grade export, permanent student-profile history, parent PDFs and Bell Work achievements) remain unimplemented. BELL_WORK_WORKFLOW.md documents current workflows, lesson import template, future export/import contracts, grading/report architecture, district approval requirements and remaining limitations. No grading points or late penalty assumed, no AI API integrated, no unfinished feature buttons.

Known limitations: reviewed late-enrollment insertion UI still needed; classroom roster is snapshotted at preparation. Schedule preparation is an explicit step. Advanced custom schedule types use JSON. End-of-class reminders appear only while the workspace is open. Five-second polling requires connectivity. Student histories and parent reports are not available yet. Real iPad Safari and hosted authenticated behavior need separate verification. Recommended next assignment: Milestone D with grading-policy versioning and export-batch evidence, followed by E, F and G.

Sprint 11 verification: production build and signed-in local production HTTP checks passed, including teacher pages, projector privacy allowlist and the student's own Bell Work endpoint. Browser screenshots/layout execution could not complete: Chromium's executable was missing and the attempted download failed. No screenshots are claimed. The reproducible browser and HTTP checks are in docs/sprint11. Visual, touch, keyboard and hosted authenticated verification remain outstanding.

Final regression suite: 109/109 passed, zero failures/skips, using `--test-concurrency=1` and fictional local databases. The original 105 tests remain preserved. Exact final remote commit and Vercel Ready preview are reported in the accompanying sprint response.

## The Convergence — Milestone A checkpoint (integration; see the full Convergence section at the top)

Branch `feature/convergence` = `feature/crawler-intake` @ `90d1f4e` merged with `feature/intelligent-classroom` @ `689d599` (merge base `4e42c79`). No Sprint 14 security branch, local stash or pull request existed, so there was nothing else to preserve.

- **Conflicts:** HANDOFF, FEATURE_PARITY, AUTOMATION_PLAN (both sides kept in full), crawler home (orientation banner **and** Bell Work panel). Navigation, Command Center, seating and display merged cleanly; checked by hand.
- **Identity:** one model. Bell Work rows key on `students.user_id` and freeze the classroom at preparation (`bell_roster.classroom_id`); intake keeps `students.student_code`, `students.classroom_id`, `enrollment_history` and `student_contacts.canvas_user_id`. A transfer, deactivation or return rewrites none of it (`tests/convergence-identity.test.ts`). Bell tables have no cascade, so a student with evidence cannot be deleted.
- **Orientation:** the "Where to go" step now explains Bell Work.
- **Migrations:** 001–004 (hosted) → 005, 006 → 007, 008, 009 (Work) → 050 → 060. No cross-dependencies; the rehearsal script now stages 009.
- **Tests:** 146/146 (shared 105-test baseline counted once: 105 + 36 Claude + 4 Work + 1 convergence).

## Phase III continuation — initial work (2026-12-19)

Branch `feature/premium-loot-experience` begins at `ed37d6022fd67b99ff0686cf3d2135aff693ef11`, confirmed against the GitHub branch listing. Phase III is **not complete**. The existing loot room already opens boxes through the server action and supplies rarity, description, reveal visuals, H.A.L.L. captions, reduced-motion handling and inventory navigation. Preserve that flow and its existing server-side rules.

Focused Phase II and reveal tests: 22 passed. They check all 62 unique 768px transparent portrait files and manifest entries, both appearances, identity behavior, modular equipment and reveal plans. Typecheck and the production build passed after the inventory edit. Browser validation of signed-in behavior and new viewport screenshots remain outstanding; the browser could not connect to the local server. Historical Phase I verification documents describe earlier screenshots and known unrelated suite failures.

Inventory work in progress shows the equipped companion in the character preview, exposes selected state to assistive technology, and displays full descriptions. This does not change unlocks or equipment rules. A single generated Unit 0.9 concept is preserved in `docs/phase-3/drafts/` for review; its antenna/glow reaches the top edge, so it has not been approved, converted, registered, or integrated. Six production-ready companions and 12 equipment icons still need to be delivered. Verify the final inventory changes, complete Phase II browser checks, generate and integrate the approved catalog artwork, update the art manifest and gallery, test the existing reward paths for deduplication, and create a non-production preview. Do not treat this draft as a complete Phase III delivery.

### Recovery checkpoint (2026-12-19)

Recovered local commit `68c7607e095c8dac2aa63ec2a44853c33945250b` and verified its worktree was clean. GitHub branch `feature/premium-loot-experience` was created using the authenticated GitHub API with the identical tree `b3a96bb54c3765bdb75419a4f992e4d419e718af` and parent `ed37d6022fd67b99ff0686cf3d2135aff693ef11`. The GitHub checkpoint commit is `bdd1fae0b3b0cc5c1ac5daee750129e91cc7bfb9`; its commit ID differs because it was recreated by the API. The original PNG, inventory change and handoff were included and the remote branch head verified. No TLS verification was disabled.

The repaired Unit 0.9 source is preserved as `docs/phase-3/drafts/unit-0.9-reframed.png`; it has clear margins, but still requires production normalization, integration and visual approval. The loot room now guards rapid repeat clicks and avoids repeating reward audio/H.A.L.L. nudges when the server reports an already-opened box. The fictional-database engine test confirms retrying a box creates no additional announcement or salvage. The existing server transaction and award rules remain unchanged. Gallery preview of the recovery checkpoint: https://dungeon-404-eorypp8et-degenrates.vercel.app/art-preview.html (a preview, not production). Browser review confirmed Robot/boy selection and Code Caverns switching; physical iPad and authenticated gameplay remain unverified.

### Companion artwork integration in progress

Six existing companion IDs have new painted WebPs registered with `paintedArt` and the manifest, and appear in the artwork review gallery. Source PNGs are in `docs/phase-3/source/`. The images are 768 × 768 transparent WebPs and are associated with Sir Sleeps-a-Lot, Gerald, Quackmire, Unit 0.9, Slimothy and Zorp. The new companion artwork test checks the catalog associations, paths, alpha and dimensions. Review on actual target layouts remains necessary. Equipment icons and authenticated walkthroughs are still outstanding.

### Equipment and verification checkpoint

Twelve catalog equipment IDs now have original painted WebP icons registered with `paintedArt`, manifest entries, retained sources and an artwork-gallery section. Item rules and rarity are unchanged; unpainted entries retain vector fallbacks. The new Phase III art tests verify all 18 catalog associations, paths, dimensions and alpha. The full suite completed with 327 passing tests, 0 failures; it began before the companion and equipment integrations, so the focused art/manifest suite was run again after those changes. A visual gallery review found Unit 0.9 too small; its WebP was reframed from the retained source while keeping transparent margins. Check the latest hosted preview and responsive layouts before approval. Authenticated fictional-student walkthroughs and device screenshots remain outstanding.


### Recovery verification continuation (2026-12-19)

Original local commit `68c7607e095c8dac2aa63ec2a44853c33945250b` was found in `/workspace/scratch/5739895d295c/dungeon-404`. Its content had already been checkpointed on GitHub as `bdd1fae0b3b0cc5c1ac5daee750129e91cc7bfb9`; the subsequent companion, equipment, and retry work was present on the remote at `7098445a5f36b56f38f43008c1c96182460d69a5`. HTTPS Git remains blocked by a self-signed certificate; no certificate verification was disabled. This handoff update uses the authenticated GitHub connector.

Current checkout passed `npm run typecheck`, `npm run build`, and both Phase III artwork tests (18 files: catalog association, WebP dimensions and alpha). Vercel deployment `dpl_Ewj8N1vLXPYuJBU8humAXbUPdxqC` is READY from commit `7098445` and its artwork gallery returned HTTP 200: https://dungeon-404-3t9z3neee-degenrates.vercel.app/art-preview.html. This is a non-production preview. The complete regression and focused character/reward tests were started again; consult the session's final report for their result. Earlier 327-test result above is historical.

Outstanding: authenticated walkthrough with isolated fictional students; actual desktop, iPad portrait/landscape and mobile screenshots and visual checks of all new artwork; browser-level duplicate-claim/reload and audio/reduced-motion verification. Local Chromium executable was missing and the cloud browser timed out. No production records, auth, rewards or OASIS were changed. Phase III must not be represented as fully verified.

Verification update: the focused manifest, character, reveal and Phase III artwork run passed 23/23 tests. The fictional-database engine run passed 12/12, including single box opening, ownership, idempotent XP and equipping restrictions. ImageMagick reported nonzero transparent margins on all 18 new assets; visual approval is still required. The current full regression was interrupted before completion after running slowly with serial execution; do not treat the historical 327-test run as a current full-suite pass. Re-run the full suite to completion.
