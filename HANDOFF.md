# Calendar release candidate — handoff (December 29, 2026)

Branch `feature/calendar-release-candidate`. **Waits for independent acceptance.** Not merged, not deployed, no hosted database used, fictional data only.

- **What was corrected, results, failures, findings, recommendation:** `docs/academic-calendar/CANDIDATE.md`
- **Physical checks, not done yet:** `docs/academic-calendar/MAC_AND_IPAD.md`
- **Database upgrade 100 to 105:** separate branch `feature/calendar-upgrade-tooling`, `docs/academic-calendar/UPGRADE_100_105.md`. It needs its own acceptance
- **January fallback:** `e614036bc4b8281ca91621ba7288e48c8c59d66d`, frozen and unchanged. It also runs on a database that already has 103 to 105

**Rules for new code:** take locks in the order written in `CANDIDATE.md` (test `lock-trace` checks it). Closing a day goes through `closePreparedDays`, opening it through `reopenPreparedDays` (`src/lib/bell-work/day-closure.ts`).

**Next:** independent acceptance of the candidate and of the upgrade tool, then Kyle's checks on the real devices, then Kyle decides whether January starts with the calendar or with the fallback.

---

# Academic calendar and visual pacing — handoff (December 29, 2026)

Branch `feature/academic-calendar-and-visual-pacing`, from the frozen January release `afcb4cb5ff0452150713435bc4cc258a86dcef60`. **Both stages wait for independent engineering acceptance.** Not merged, not deployed, no hosted database used, fictional data only. The frozen release branch is unchanged.

- **Stage A, checkpoint `ec74b731b3db08bbb2fc06557dce656f911419c7`:** simplified Academic Calendar (Off, Two-hour delay, Normal, Automatic; all grades, one grade or one class; ranges; preview before saving) and the school year with four quarters. `docs/academic-calendar/STAGE_A.md`
- **Stage B, on top of it:** the Curriculum Pacing Calendar for 6th, 7th and 8th grade: month and quarter, ahead or behind, moving lessons with preview and undo, one class catching up, Morning Setup. `docs/academic-calendar/STAGE_B.md`
- **Test results:** `docs/academic-calendar/TESTS.md`
- **Physical Mac and iPad checks, not done yet:** `docs/academic-calendar/MAC_AND_IPAD.md`
- **Database:** migrations 103 and 104 only add tables and are not applied anywhere hosted. Rollback: `db/ops/rollback-104.sql`, then `rollback-103.sql`; both refuse while they hold data

**January 4 and 5:** run from the frozen release. Its launch script applies exactly migrations 100 to 102, so this branch needs its own approved step.

**Next:** independent acceptance of Stage A and Stage B, then the Mac and iPad checks, then Kyle decides whether and when it is merged. **Open, unchanged, Kyle decides:** 1 in 100 random starting Crawler names ends in 69 and is refused by the name rules (P3 from December 26; it appeared once more in these runs).

---

# Cookbook reorder and schedule changes at the same instant — handoff (December 29, 2026)

Kyle authorized one correction to the frozen January release `afcb4cb5ff0452150713435bc4cc258a86dcef60`, and only that one.

**Corrected in `93d48b11f73b0fc5d82ba392546bbdd0898a31ad`** on `feature/january-cookbook-lock-correction`. **Not reviewed independently yet; the release waits for that.** Not merged, not deployed, no migration.

- Saving a Cookbook order in the same instant as a day change, a calendar change or Confirm All Lessons could end in a database deadlock. Now every one of them locks lessons first, then classes by class ID
- The version on the calendar branch (`35d7549`) is incomplete: see section 3 of `docs/cookbook-lock-order/REPORT.md`. That branch needs this correction
- Permanent tests: `tests/cookbook-lock-order.test.ts`

**Next:** ChatGPT Work's independent acceptance, then the physical Mac, iPad, projector and Wi-Fi checks on the approved commit, then the release runbook.

---

# Preparing Bell Work during a schedule change — handoff (December 28, 2026)

Kyle authorized the correction of the preparation race found on December 27, with a check of every way to prepare Bell Work.

**Corrected in `b0844a8cc0b90cf0fb7dd6665163bf3a22ca5ac0`** on `feature/art-production-and-launch-polish`; it replaces the package for `cb5e17469e42`. **Not reviewed independently yet. The release stays on hold until it is.** Not merged, not deployed, no new migration (100–102 are still the only ones waiting).

- **It was worse than first reported (P2, not P3):** Bell Work could also be created on a day that was being closed
- **Rule now:** preparing Bell Work first waits for the class's schedule lock, then reads the school day. New ways to prepare it must call `openBell`; publishing routes take `lockClassSchedule` before the display lock
- Cause, all six routes, both orders, results, limits: `docs/preparation-race/REPORT.md`
- For the reviewers: `docs/preparation-race/GEMINI_REVIEW_PACKAGE.md`
- Permanent tests: `tests/prepare-order.test.ts` (280 scenarios); real waiting needs a disposable PostgreSQL 17

**Next:** ChatGPT Work's independent acceptance. After approval: the launch package needs the approved commit in place of `e9fe371`, then the iPad, projector and Wi-Fi checks on that version. The older P3 findings are unchanged, as instructed.

---

# Bell Work at the opening moment — handoff (December 27, 2026)

The retest did not approve `e9fe371df6287c3b75f75beb5ca44b6c7d361677`. Kyle authorized two corrections, and only those:

- **P1:** Bell Work could move after it had opened, when a schedule change was waiting at that moment.
- **P2:** the teacher message did not say whether a student with an approved time can still submit late.

**Corrected in `4ee471e26911c9bf8c8e9aa5c8f87cf605a4713e` and `099d292854f54d5f8a61516400497342ad8d9a39`** on `feature/art-production-and-launch-polish`. **Not reviewed independently yet. The release stays on hold until it is.** Not merged, not deployed, no new migration (100–102 are still the only ones waiting).

- **`52f2adefe30b` is replaced.** Kyle asked for every timestamp change to be checked; its last check missed a change of only the closing time or deadline, and an opening-only change was ignored. Both corrected in the second commit
- Cause, correction, results, limits: `docs/opening-boundary/REPORT.md`
- For the reviewers: `docs/opening-boundary/GEMINI_REVIEW_PACKAGE.md`
- Permanent tests: `tests/opening-boundary.test.ts` and `tests/opening-matrix.test.ts` (240 scenarios). Those with a waiting save need a disposable PostgreSQL 17
- Bell Work prepared in the same moment as a schedule change: corrected on December 28, see above

**Next:** ChatGPT Work's independent acceptance. After approval: the launch package needs the approved commit in place of `e9fe371`, then the iPad, projector and Wi-Fi checks on that version. The older P3 findings are unchanged, as instructed.

---

# Approved Bell Work times, P1 correction — handoff (December 26, 2026)

ChatGPT Work tested `912717445dc37c57762bec125be385c0ddb4dcc4` and found one launch-blocking defect: a student's individually approved Bell Work time was overwritten after a two-hour delay was set and undone.

**Corrected in `4407b278750f19f115ebda0adab63fbea4ecc0a5`** on `feature/art-production-and-launch-polish`. Later commits change documents only. **Not reviewed independently yet. The release stays on hold until it is.** Not merged, not deployed, no new migration (100–102 are still the only ones waiting).

- What now decides: the recorded approval, never equal times. Details, results and open findings: `docs/timing-correction/REPORT.md`
- For the reviewers: `docs/timing-correction/GEMINI_REVIEW_PACKAGE.md`
- Permanent tests: `tests/approved-times.test.ts` (tests 9 to 12 need a disposable PostgreSQL 17)
- Browser rehearsal: `FULL_CLASS_STEP=approved bash scripts/full-class/run.sh <results folder>`

**Next:** Gemini's review and ChatGPT Work's retest. **Kyle decides:** whether to correct random starting names that end in 69 (P3, in the report). The rest of the launch steps below are unchanged.

---

# Reliability and launch readiness — handoff (December 25, 2026)

Branch `feature/art-production-and-launch-polish`, continued from `9f1722bddd315a9dd3ab03c528356fe7df68f74f`, which Gemini approved. That commit is untouched and is the fallback for the launch.

**Not merged. Not deployed. No new migration** (100–102 are still the only ones waiting). No hosted database, real student data or image credits used. The final commit is the branch head, recorded in the review package's `PACKAGE_INFO.txt`. **It has not been reviewed independently yet.**

| Commit | What |
|---|---|
| `9f1722bddd315a9dd3ab03c528356fe7df68f74f` | Approved starting point |
| `b16c829e409cb1749a3b7dd81a0fe047421938e8` | Importer: approved artwork cannot be overwritten |
| `03c4b62` | Early taps and typing are kept; Project Help repeat; full-class rehearsal |
| `27ed780` | Error pages; smaller Inventory pictures |
| `e8e8fd2` | Clear words when a sign-in has ended; teacher day rehearsal |
| `34e75b8` | A delay announced after lock-in moves unopened Bell Work; first-week rehearsal |
| `06b8d58`, `5bf9791` | Sign in again button. **Last change to the website itself** |
| after it | One more test, guides, runbook, report |

| What | Where |
|---|---|
| **Corrections, results, limits, findings** | `docs/launch-readiness/REPORT.md` |
| **The release, step by step** | `docs/launch/9_PRODUCTION_PREPARATION.md` |
| January 4 and January 5 | `docs/launch/5_JANUARY_4_REHEARSAL.md`, `6_JANUARY_5_REGISTRATION.md` |
| Snow, delay, paper, going back | `docs/launch/8_FALLBACK.md` |
| Full-class rehearsal | `bash scripts/full-class/run.sh <results folder>`; parts with `FULL_CLASS_STEP=class`, `day`, `looks`, `session` or `outage` |
| Independent review | `docs/launch-readiness/GEMINI_REVIEW_PACKAGE.md` |
| The first painting | `docs/art-production/FIRST_PAINTING.md` |

**Next:** independent review; Kyle's Mac, iPad, projector and Wi-Fi checks; then, each with its own written approval, preparation, migration and deployment. **Artwork: 0 fitted paintings exist; the launch does not depend on them.**

---

# Artwork production and launch polish — handoff (December 24, 2026)

Branch `feature/art-production-and-launch-polish`, continued from the approved checkpoint `7319cb1b24bf4861c923f3060589f520dbc359d0`, which is untouched and stays the launch-ready fallback.

**Independently approved by Gemini at `9f1722bddd315a9dd3ab03c528356fe7df68f74f`.** That commit stays in the branch unchanged. After it comes one focused correction: approved artwork can no longer be overwritten by the importer (`docs/art-production/IMPORTER.md`, "Approved artwork is never overwritten"). The correction itself has not been reviewed yet. Its SHA is the branch head.

**Next step: Kyle uploads the first genuine painting, the Human Viking helmet.** Then follow `docs/art-production/FIRST_PAINTING.md`: import, validate, compare, preview, Kyle's decision, integrate, test. Nothing is integrated without Kyle's yes.

Commit history since the approved starting point, one straight line without merges or rewrites:
| Commit | What |
|---|---|
| `7319cb1b24bf4861c923f3060589f520dbc359d0` | Approved starting point |
| `e46ca59b2c86e8af6b05d029da023197630df8ce` | Importer, queue, Production Center, preview gallery. **Last change to the website itself** |
| `435488231c499ad34d5e19c5d7967d0675e0417a` | Guides, repaint guides, browser checks. **All suites ran here** |
| `e2434092bebfbbf6c32296bc9e9bd056206ac3a1` | Report |
| `9f1722bddd315a9dd3ab03c528356fe7df68f74f` | Review package contents. **Approved by Gemini** |
| the next commit | Overwrite protection, its tests, the equip and unequip check, these instructions |

**Not merged. Not deployed.** No hosted database access, no real student data, no image credits spent. **No new migrations**: 100–102 are still the only ones waiting. No seasonal loot is active. **No fitted painting exists yet, so real painting validation is pending.** The final commit SHA is the branch head, recorded in the review package's `PACKAGE_INFO.txt`.

| What | Where |
|---|---|
| Completed work, test results, limits | `docs/art-production/REPORT.md` |
| **How to make the artwork in ChatGPT** | `docs/art-production/KIT-START-HERE.md`, and the kit ZIP |
| Artwork Production Center | `docs/art-production/ART_CENTER.md` |
| Painting importer | `docs/art-production/IMPORTER.md` |
| **The first painting, step by step** | `docs/art-production/FIRST_PAINTING.md` |
| Compatibility matrix and production queue | `docs/art-production/COMPATIBILITY.md`, `QUEUE.md`, `seasons/` |
| Validation report | `docs/art-production/VALIDATION_REPORT.md` |
| Before and after | `docs/art-production/SCREENSHOTS.md` |
| **Launch guides and checklists, with Miller Bell Work** | `docs/launch/README.md` |
| Independent review | `docs/art-production/GEMINI_REVIEW_PACKAGE.md` |

**Still to do, each needing the teacher:** the first four helmet paintings; the Mac, iPad and projector checks; the choice between this branch and the approved checkpoint for launch; fresh production preparation; written authorization for the backup, migrations and deployment.

---

# Premium art and collections — handoff (December 24, 2026)

Branch `feature/premium-art-and-collections`, continued from the approved checkpoint `96b1a1a0f99994e03341f54dadadb301ba5ff388`, which is untouched and stays the classroom-ready fallback.

**Not merged. Not deployed.** No hosted database access and no real student data. **No new migrations**: 100–102 are still the only ones waiting. No seasonal loot is active. The final commit SHA is the branch head, recorded in the review package's `PACKAGE_INFO.txt`.

| What | Where |
|---|---|
| Completed work, test results, limits | `docs/premium-collections/REPORT.md` |
| Before and after | `docs/premium-collections/SCREENSHOTS.md` |
| **Equipped artwork: new direction, four-character pilot, prompts. Paintings still to be made** | `docs/art-production/README.md` |
| Six-asset pilot (its equipment part was rejected and removed) | `docs/premium-collections/PILOT.md` |
| Catalog preservation and artwork manifest | `docs/premium-collections/CATALOG.md`, `ARTWORK_MANIFEST.md` |
| Image prompts and artwork still to make | `docs/premium-collections/PROMPTS.md`, `REMAINING_ART.md` |
| How the character scene is drawn, and the character measurements | `docs/premium-collections/RENDERING.md`, `ANCHORS.md` |
| Switches | `docs/premium-collections/FLAGS.md` |
| Seasonal roadmap | `docs/premium-collections/SEASONAL_ROADMAP.md` |
| Speed, memory and Safari rules | `docs/premium-collections/PERFORMANCE.md` |
| Physical iPad checklist | `docs/premium-collections/IPAD_CHECKLIST.md` |
| Independent review | `docs/premium-collections/GEMINI_REVIEW_PACKAGE.md` |

**Still to do, each needing the teacher:** independent review; a look through the artwork; the physical iPad check; the choice between this branch and the approved checkpoint for launch; fresh production preparation; written authorization for the backup, migration and deployment.

---

# Final classroom and RPG experience — handoff (December 24, 2026)

Branch `feature/final-classroom-rpg-experience`, continued from the approved checkpoint `b6bdb1545386c668bfbeef021486a08e656cce66`, which is untouched.

**Not merged. Not deployed.** No hosted database access and no real student data. **No new migrations**: 100–102 are still the only ones waiting. The final commit SHA is the branch head, recorded in the review package's `PACKAGE_INFO.txt`.

| What | Where |
|---|---|
| Completed work, causes, test results, limitations | `docs/final-classroom-rpg/REPORT.md` |
| Weekly Bell Work Export: how to use it | `docs/final-classroom-rpg/WEEKLY_EXPORT_GUIDE.md` |
| Race attribute manifest | `docs/final-classroom-rpg/RACE_ATTRIBUTES.md` |
| Mac, iPad and projector checklist | `docs/final-classroom-rpg/ACCEPTANCE_CHECKLIST.md` |
| Before-and-after screenshots | `docs/final-classroom-rpg/SCREENSHOTS.md` |
| Premium Art Studio handoff (nothing activated) | `docs/final-classroom-rpg/PREMIUM_ART_HANDOFF.md` |
| Production steps and rollback | `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`, `docs/classroom-experience/PRODUCTION_MIGRATION_100_102.md` |
| Independent review | `docs/final-classroom-rpg/GEMINI_REVIEW_PACKAGE.md` |

**Still to do, each needing the teacher:** independent review; physical check on this branch; fresh production preparation from the newly approved commit; written authorization for the backup, migration and deployment.

---

# Classroom acceptance and polish — handoff (December 23, 2026)

Branch `feature/classroom-acceptance-polish`, continued from the approved checkpoint `b8ba79e8c4aa128cbe609f5ad0ab5723731714df`, which is untouched.

**Not merged. Not deployed.** No hosted database access and no real student data. **No new migrations**: 100–102 are still the only ones waiting. The final commit SHA is the branch head, recorded in the review package's `PACKAGE_INFO.txt`.

| What | Where |
|---|---|
| Issues, causes, commits, test results, limitations | `docs/classroom-acceptance/ACCEPTANCE_REPORT.md` |
| Mac, iPad and projector checklist | `docs/classroom-acceptance/ACCEPTANCE_CHECKLIST.md` |
| Screenshots | `docs/classroom-acceptance/SCREENSHOTS.md` |
| Cosmetics that need approval or new artwork | `docs/classroom-acceptance/COSMETICS_PROPOSAL.md` |
| Rehearsal clock and the HTTPS address for iPads | `docs/classroom-experience/PHASE_I_REHEARSAL.md` |
| Production steps and rollback | `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`, `docs/classroom-experience/PRODUCTION_MIGRATION_100_102.md` |
| Independent review | `docs/classroom-acceptance/GEMINI_REVIEW_PACKAGE.md` |

**Still to do, each needing the teacher:** independent review; physical check on this branch; refreshed production preparation (the one made for `b8ba79e` no longer counts); written authorization for the backup, migration and deployment.

---

# Final mandatory release corrections — handoff (December 23, 2026)

Branch `feature/premium-unified-experience`, continued from the reviewed checkpoint `c3227fa`. The preserved checkpoints `2471c04` and `ab6e745` are untouched.

**Not merged. Not deployed.** No hosted database access, credentials, real student data or quarantine access. The final commit SHA is the branch head, recorded in the delta package's `PACKAGE_INFO.txt`.

| Closure | Where |
|---|---|
| C1 / C2 / H1 / M1 / M2 closure matrix, exact migration hashes, regression counts, negative tests | `docs/premium-experience/FINAL_CORRECTIONS.md` |
| Mac Terminal runbook (10 steps; production is already converted at 22 migrations; only 100–102 remain) | `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md` |
| Exact read-only hosted preflight | `bash scripts/hosted-upgrade-launch.sh production-preflight` and `psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f db/ops/launch-preflight-readonly.sql` |
| Local acceptance, fictional accounts, physical iPad over home Wi‑Fi | `docs/premium-experience/LOCAL_ACCEPTANCE_MAC_IPAD.md` (`LAN=1 scripts/rehearsal-sandbox.sh …`) |
| Physical checklist (Home before Jan 4 / School Jan 4 / Mandatory before Jan 5) | `docs/premium-experience/PHYSICAL_ACCEPTANCE_CHECKLIST.md` |
| Deployment facts and rollback | `docs/classroom-experience/DEPLOYMENT.md`, `PRODUCTION_MIGRATION_100_102.md` |
| Fresh screenshots (Teach Live desktop/iPad, populated Cookbook, LAN sandbox) | `docs/premium-experience/screenshots/final-corrections/` |

**Gates that still need the teacher's explicit authorization:**
- the hosted preflight, backup and migration;
- the deployment.

---

# Premium Experience Sprint — handoff (December 22, 2026)

Branch `feature/premium-unified-experience`, started from the preserved functional checkpoint
`2471c04bd2e7bc0741aa68eaab0a50d598a9f909` (`feature/classroom-experience-launch`, untouched; its review ZIP
SHA-256 `2884775bb65d82e281e39c4ccbee364f890f6d93d47bf86a07ed46fedc03d3c9`).

- UI/UX only: not merged, not deployed, no migrations (100–102 unchanged), no server or permission changes.
- No credentials, hosted database or real student data were used.
- The phases were first derived from the authorization (`PHASE_PLAN.md`). The authoritative L–R requirements were then verified in `docs/premium-experience/REQUIREMENT_MATRIX.md`: 57 PASS, 3 PARTIAL (cosmetic or physical‑only), 0 FAIL.

| Phase | Commit | Write-up (`docs/premium-experience/`) |
|---|---|---|
| L baseline capture, audit, tokens; M two-group toolbar + projector control | `32b3237` | `DESIGN_SYSTEM.md` §1 |
| N teacher surfaces; O student chrome; P accessibility/motion | `c158e95` | `DESIGN_SYSTEM.md` §1–3 |
| Q/R regression, docs, package | `6788588` |
| Final design specification verification: requirement matrix; dashboard class, calendar and Cookbook strip | branch head | `TEST_RESULTS.md`, `KNOWN_LIMITATIONS.md`, `PHYSICAL_ACCEPTANCE_CHECKLIST.md`, `GEMINI_REVIEW_PACKAGE.md` |

What the teacher sees:
- One horizontal bar (two rows on iPad portrait).
  - Left: Morning Setup · Teach Live · CFU · Broadcast · Timer.
  - Right: preview · On screen ▾ (all seven channels) · Open Display · live status · ⋯ (Reconnect, Full screen, Preview, Display settings) · Sound · account.
- Switching teacher pages never touches the projector.

**All browser verification is emulation** (Playwright Chromium and WebKit at desktop and iPad sizes).
Real iPads, VoiceOver, school Wi-Fi, the projector and audio go through `PHYSICAL_ACCEPTANCE_CHECKLIST.md` at the January 4 rehearsal.

---

# Classroom Experience and January Launch sprint — handoff (December 22, 2026)

Branch `feature/classroom-experience-launch`, built on the approved release candidate `ab6e745` (`origin/main` and `origin/staging` both point there, so this branch fast-forwards with no merge commit).

- Not merged and not deployed.
- No hosted database access, production data or credentials used; no environment variables changed.
- Vercel Git deployments stay disabled for this branch.
- The final commit SHA is the branch head. It is recorded in the review package's `PACKAGE_INFO.txt` and in the final report.

## Phase checkpoints
| Phase | Commit | Write-up |
|---|---|---|
| A Self-registration, Enrollment workspace, character creation | `4794779` (+ `f5aa708` deploy opt-out) | `docs/classroom-experience/PHASE_A_ENROLLMENT.md` |
| B Classroom Management, six-class template, quarter authority | `eec8781` | `PHASE_B_CLASSROOMS_AND_PERMISSIONS.md` |
| C Academic Calendar | `eb74457` | `PHASE_C_ACADEMIC_CALENDAR.md` |
| Deterministic date tests | `ff3e900` | — |
| D The Anarchist's Cookbook | `39f77b3` | `PHASE_D_COOKBOOK.md`, `COOKBOOK_FORMAT.md` |
| E Morning Setup | `55d6118` | `PHASE_E_MORNING_SETUP.md` |
| F Teach Live | `af997b7` | `PHASE_F_TEACH_LIVE.md` |
| G Automatic class selection | `9927b2d`, `54e9e2a` | `PHASE_G_AUTOMATIC_CLASS.md` |
| H CFU countdown and library verification | `61d63e8` | `PHASE_H_CFU_TIMER.md` |
| I Rehearsal mode | `1535f58` | `PHASE_I_REHEARSAL.md` |
| Launch migration procedure (100–102) | `84b07ed` | `PRODUCTION_MIGRATION_100_102.md` |
| K part 1: guides, security review, matrix | `c1abbab` | see below |
| J fixes found by the regression matrix | `4eda0ad` | `TEST_RESULTS.md` |
| J/K: results, screenshots, handoff; checklist layout fix | `7eaff4b` | `TEST_RESULTS.md`, `screenshots/` |
| Review-package scanner fix | `61d6d8e` | `scripts/build-review-package.sh` |
| Final: PostgreSQL 17 results | branch head | this section |

## Where everything is (`docs/classroom-experience/`)
- **Teacher guides:**
  - `TEACHER_QUICK_START.md`
  - `FIRST_DAY_ENROLLMENT.md`
  - `QUARTERLY_TRANSITION.md`
  - `CURRICULUM_AND_COOKBOOK.md`
- **Acceptance:** `ACCEPTANCE_GUIDE.md` has three layers: automated (emulated), teacher, and physical iPad / Wi-Fi / projector.
- **Results:**
  - `TEST_RESULTS.md`
  - `REQUIREMENT_MATRIX.md` (done / partial / blocked / unverified)
  - `screenshots/` (38 images, browser emulation)
- **Security:** `SECURITY_REVIEW.md`.
- **Release:**
  - `PRODUCTION_MIGRATION_100_102.md` (rehearsed 33/0 and 47/0, with repeat-run checks and rollback / forward recovery)
  - `DEPLOYMENT.md` (migrate, staging, then production fast-forward; rollback)
- **Independent review:** `GEMINI_REVIEW_PACKAGE.md` (brief). `bash scripts/build-review-package.sh` builds the sanitized ZIP.

## Verification summary
| Check | Result |
|---|---|
| TypeScript / production build | pass / pass |
| `npm audit` (production and all) | 0 / 0 |
| PGlite full suite | 619 tests: 541 pass, 0 fail, 70 skipped (48 PostgreSQL-only, 22 opt-in benchmarks), 8 physical-only TODO |
| PostgreSQL 17 full suite (file by file) | **619 tests: 589 pass, 0 fail, 22 skipped (opt-in benchmarks only), 8 physical-only TODO**; all 48 PostgreSQL-only tests ran (113 files, one database per test) |
| Launch migration rehearsal / RC rehearsal (PG17) | 33/0 and 47/0 |
| Browser matrix: 15 scripts, Chromium + WebKit, iPad portrait 768×1024 and landscape 1024×768 (+ desktop) | first pass 69/76; after fixing 1 product defect and 1 test race, 76/76; 2 intermittent failures recorded |

**Browser results are emulation, not physical devices.** Physical iPad Safari, VoiceOver, school Wi-Fi, the projector, classroom audio and a real Canvas import are still to be checked at the January 4 rehearsal (`ACCEPTANCE_GUIDE.md` §C).

## Decisions and limitations to know
- **Race selection:** races still unlock at level 3. An administrator can set **Race unlock level** to 1; the setting stays administrator-only, as instructed.
- **Migrations:** `100` and `101` are preserved byte for byte since their phase commits; `102` is new. All three are additive, with row-level security on and no grants.
- **Repeat runs:** a repeat run of the launch script applies nothing (checked in the rehearsal). A database still at the 17-file baseline is refused until the RC upgrade has run.
- **Rollback:** `db/ops/rollback-100-102.sql` refuses while the new tables hold data.
- **Rehearsal:** the read-only preview works anywhere. Live practice with fictional students uses the local sandbox (`scripts/rehearsal-sandbox.sh`); no hosted sandbox was bought.
- **Morning Setup:** save and lock are two actions (reported on screen if the lock fails).
- **Cookbook:** drag is disabled while filtered.

## Operational gates (each needs the teacher's explicit authorization)
1. Verified encrypted backup (`docs/release-candidate/HOSTED_RELEASE_INSTRUCTIONS.md` §A).
2. Run the migration per `PRODUCTION_MIGRATION_100_102.md`: the RC step only if the database still has 17 files, then the launch step.
3. Fast-forward `staging`, run the ★ acceptance checks, then fast-forward `main` (`DEPLOYMENT.md`).
4. The January 4 physical rehearsal (`ACCEPTANCE_GUIDE.md` §C).
5. Send the review ZIP to Gemini and address its findings before step 3.

# January release preparation — FINAL checkpoint and development freeze (December 21, 2026)

Branch `feature/january-release-candidate`, on top of the approved checkpoint `2391243` (Gemini independent review: approved, no mandatory code corrections). **Dungeon 404 development is now frozen.** Not merged into `main`. No deployment or preview. No hosted write or migration.

## What this release preparation did
- **Review polish (Gemini L-1, L-2, I-1):**
  - Student tools toggle has a visible pressed state (contrast checked ≥ 4.5:1 in the browser test).
  - Landscape iPad: the student nav stays on top while scrolling, and H.A.L.L. toasts are held while a Bell Work answer is unsent, so they never cover Submit (`scripts/qa/bell-hall-landscape-browser.mjs`).
  - Singular/plural grammar on the PIN replacement page.
- **Read-only hosted inspection (Supabase `jlcadmjgqupqjjjfajma`, still the demo database):** 17 recorded migrations (`001`–`014`, `050`, `060`, `070`); nothing at or above `071`; no Ascension tables; no PIN column; 85 public tables, all with RLS. No student record, PIN or credential was queried.
- **Hosted baseline confirmed by the teacher:** Phase 2 (`011`+`012`, 16 Dec 00:18 UTC) and Phase 3 (`013`+`014`, 16 Dec 00:20 UTC). Preserved as already applied.
- **`scripts/hosted-upgrade.sh` finalized** for that 17-file baseline. It applies only `015`, `016`, `080_student_pin_policy`, `090_ascension_progression` and `091_ascension_row_security`, after SHA-256 checks of all 22 files, and refuses any other history, extra/missing/edited file, non-demo account or unrecorded object. Details: `docs/MIGRATION_AND_DEPLOYMENT_READINESS.md` §8.
- **Hosted release instructions:** `docs/release-candidate/HOSTED_RELEASE_INSTRUCTIONS.md` (backup, migrate, deploy, staged PIN replacement, recovery).
- **One defect found by CI's pinned browser (Chromium 134, Playwright 1.51.1), fixed:** the Submit button keeps focus while it is disabled during a save. Older Chromium sends no `blur` for that, so the Bell Work typing hold stayed on and H.A.L.L. stayed paused after a successful submission (announcements waited, none were lost). A successful submission now releases that hold (`src/components/bell-work.tsx`, one line). Caught by `scripts/qa/bell-hall-landscape-browser.mjs`.

## Verification (Node 22, fictional data, local)
| Check | Result |
|---|---|
| Hosted-upgrade rehearsal from the exact 17-file state, isolated PostgreSQL 17 (`scripts/rehearse-hosted-upgrade.sh`) | 28 passed, 0 failed (6 checkout refusals, 4 history refusals, exactly 5 applied, none of the 17 re-run, every existing table identical row by row) |
| Full regression, isolated PostgreSQL 16 | 556 tests: 526 pass, 0 fail, 22 skipped (opt-in benchmarks), 8 TODO |
| Full regression, PGlite | 556 tests: 479 pass, 0 fail, 69 skipped (PostgreSQL-only), 8 TODO |
| Migration suite incl. "hosted 21 Dec 2026 (17 files)" upgrade | 10/10 (PG16 and PGlite) |
| Authentication suite, PG16 | 119/119 |
| Authentication mutants | 8/8 caught |
| Starved CPU (1 core) | 6/6 |
| TypeScript / production build (telemetry disabled) | pass / pass |
| `npm audit --omit=dev --audit-level=high` / `npm audit` | 0 / 0 vulnerabilities |
| Browser matrix, Chromium + WebKit (Playwright 1.63) | 26/26 jobs before the Bell Work fix; the 12 student jobs rerun after it: 12/12 |
| Browser matrix, CI's pinned Chromium 134 (Playwright 1.51.1), after the fix | 13/13 jobs |

Not verified: physical iPad Safari, VoiceOver, physical projector, school Wi-Fi, classroom audio, real Canvas import. These are for the January 4 rehearsal.

## Remaining operational gates (each needs the teacher's explicit approval)
1. Authorization for hosted release activity.
2. Verified encrypted backup on the teacher's Mac (`HOSTED_RELEASE_INSTRUCTIONS.md` §A).
3. The teacher runs `bash scripts/hosted-upgrade.sh prepare` then `migrate` (§B). Claude does not run it.
4. `main` / staging fast-forward and deployment authorization (§C).
5. Production conversion (separate database) before any real roster (`docs/PRODUCTION_DATABASE_PLAN.md`).
6. The January 4 physical rehearsal (`docs/release-candidate/JANUARY_4_REHEARSAL_CHECKLIST.md`).
7. Staged replacement of any real legacy PINs (§D); never all at once.
8. `npm audit signatures` on the teacher's Mac (this container cannot reach the signature endpoint).

# January release candidate (December 21, 2026)

Branch `feature/january-release-candidate`. It integrates Unified Teacher Cockpit `b9d49ca` (which already contains Student iPad `4d6b3a8`, Morning Setup `cc14605` and Teach Live `be4e841`), Authentication `b59c065` and Ascension `1806d75`.
- Not merged into `main`. No deployment, no preview, no hosted database access.
- Vercel Git deployments are disabled for all eight feature branches, including this one.
- Full write-up: `docs/JANUARY_RELEASE_CANDIDATE.md`. Migrations: `docs/MIGRATION_AND_DEPLOYMENT_READINESS.md`. Scenario results: `docs/CLASSROOM_ACCEPTANCE_EVIDENCE.md`.
- Checklists: `docs/release-candidate/`.

## Status
- **Release candidate:** ready for independent review.
- **Hosted release:** BLOCKED on:
  1. an authorized read-only migration-history check of the shared hosted database. Ascension `090`/`091` numbering is provisional until then;
  2. the January 4 physical rehearsal;
  3. explicit authorization for hosted activity.
- No new Gemini reviews were attached to this request. Only the earlier authentication review was available.

## Changes beyond the merges
- IPAD-01/18 acceptance test moved to `signInStudent`. Every assertion was kept, and session assertions were added.
- Ascension migrations renamed to `090`/`091` (content unchanged). The runner refuses old-name histories.
- `next` 16.3.0 → 16.4.6. Unused image optimizer disabled.
- Ascension touch targets: 48 px.
- New test: two-grade, two-period grading round trip (`tests/release-candidate-grading-roundtrip.test.ts`).
- New browser scenario: `scripts/qa/lockout-recovery-browser.mjs` (TCHR-06).
- Fixed stale QA scripts:
  - the Morning Setup period lookup;
  - fixture paths for both engines;
  - a WebKit-only navigation race retry.
- 7 of the 14 TODOs were reclassified with behavioral evidence. 8 physical/hosted TODOs remain.
- New CI: `release-candidate-verification.yml` and `release-candidate-browser.yml`.

## Verification (Node 22, fictional data, local)
| Check | Result |
|---|---|
| Full regression, isolated PostgreSQL 16.15 | 552 tests: 522 pass, 0 fail, 22 skipped (opt-in `AUTH_BENCH` benchmarks), 8 TODO |
| New RC grading round trip + migration suite, PG16 | 18 tests: 10 pass, 0 fail, 8 TODO |
| Full regression, PGlite | 554 tests: 477 pass, 0 fail, 69 skipped (PostgreSQL-only), 8 TODO |
| Pre-migration (no Ascension tables) compatibility | 53/53 |
| Authentication suite, PG16 | 119/119 |
| Authentication mutants | 8/8 caught |
| Starved CPU (1 core) | 6/6 |
| Migration fresh install and 4 upgrade paths + old-name refusal | 8/8 (PG16 and PGlite) |
| TypeScript | pass |
| Production build, telemetry disabled | pass (Next.js 16.4.6) |
| `npm audit --omit=dev` / `npm audit` | 0 / 0 vulnerabilities |
| Browser matrix, Chromium + WebKit | 22/22 jobs (student portrait/landscape, teacher desktop/tablet, lockout) |
| Ascension browser e2e | 10/10 scenarios in Chromium and in WebKit |

Not verified: physical iPad Safari, VoiceOver, physical projector, school Wi-Fi, classroom audio, hosted schedule changes, real Canvas import. These are reserved for January 4 or for authorized hosted checks.

# Prompt D — unified cockpit development checkpoint (December 20, 2026)

Branch `feature/unified-teacher-cockpit` descends from approved Teach Live `be4e841b303da3ad9c05a30a6b7a72eaf831786d` and retains the branch-specific Vercel deployment opt-out. The primary workflow now links Morning Setup, Teach Live, Attention, CFU, Broadcast and Timer. The Attention queue reads existing classroom records and routes to the existing private student panel. The shared projector remote uses a named window and existing display routes; its status deliberately distinguishes an open window from an actually verified display connection. The existing classroom timer is scoped to the same browser and is not a server-authoritative cross-device timer. Current-period suggestions use configured schedules and existing sessions; a previously selected manual class remains selected until changed.

Final application regression on Node 22 with isolated PostgreSQL 16: run 50695543556 completed 397 cases: 383 passed, 0 failed, 0 skipped and 14 TODO; duration approximately 7 minutes 46 seconds. This ran at application commit `81bd8ee83730fc0942204ca6d803e69d610de521`; later commits changed documentation and browser test code, not the application.

Subsequent application verification: Node 22 typecheck and telemetry-disabled production build passed; 40 isolated PostgreSQL integrity tests passed in run 50695543552. Chromium desktop and tablet run 50695543625 passed shared projector window reuse and mode switching for grade lesson, music, East Time, timer and CFU. Browser run 50695866877 passed two-window classroom timer start, pause and resume on both viewports. Fictional screenshots were retained as `Dungeon_404_Unified_Cockpit_Desktop.zip` and `Dungeon_404_Unified_Cockpit_Tablet.zip`. These browser checks do not establish an end-to-end live CFU reveal, actual music voting, East Time presentation content, an isolated hosted preview, or physical-device behavior.

The weekly export now collects authorized periods of the selected grade and the Grading Center points to the workbook workflow. An actual fictional XLSX-to-Gemini-CSV-import-to-approval-to-Canvas-export test passed in isolated PostgreSQL run 50694259179; no external Gemini service or real student records were used. A completed Node 22 PostgreSQL full regression at earlier app checkpoint 3a6b311 had 381 passes, 0 failures, 0 skips and 14 TODOs (395 tests); this is not a result for later code. Isolated integrity run 50694837928 passed 39 tests, including actual concurrent calendar/confirmation and stale sixth-grade batch protections, with TypeScript and telemetry-disabled build. Desktop/tablet run 50694645203 passed the then-current private classroom, projector reuse and two-tab calendar tests. Later runs must be checked separately and no incomplete run should be reported as passing.

Review corrections include stale calendar rejection and deterministic pacing locks, sixth-grade per-student version checks and atomic batch undo, nonempty reasons and 100-XP manual limits on legacy actions, and refresh of guidance versions after successful permanent edits. Project help remains manually applied to Canvas; no automatic project-grade sync is claimed. The workbook grading tests cover original and revised guidance and reject stale grading suggestions. The 59 acceptance scenarios remain tracked in `docs/CLASSROOM_ACCEPTANCE_EVIDENCE.md` and are not all accepted. Physical iPad Safari/VoiceOver/keyboard, isolated hosted preview and final integration remain open. See `docs/PROMPT_D_INTEGRATION_PLAN.md` for migration 080 collision, semantic conflicts, deployment opt-outs and final checksum requirements. Do not merge authentication or Ascension, alter hosted databases, or deploy based on this checkpoint.

# Teach Live — implementation checkpoint (December 20, 2026)

Branch `feature/teach-live` is based on the completed Morning Setup checkpoint `cc14605b9866987efd1499346d68349fee83b7b6`. Its Vercel Git deployment is disabled. Prompt C is ready for independent review; it is not yet a classroom release or authorization to start Prompt D.

Teach Live reuses the private seating chart, Bell Work, attendance, XP ledger, help tracking and security actions. It adds class-period switching, a refreshed Bell Work summary and server-clock countdown, private desk response/check-in/attendance/technical/timing/makeup/lockout controls, individual XP, reviewed bulk XP selection and classroom recap. Bulk and individual XP use idempotency keys; attendance and XP undo compare the server state under student locks and reject a newer change, including the older Bell Work, classroom deck and student XP history screens. Multi-student attendance undo is atomic. Sixth-grade attendance is period/date-specific and creates no Bell Work session; additive migration `016_non_bell_attendance.sql` will require an approved future integration/deployment process. Official school attendance is not changed.

Fictional local and independent PostgreSQL tests cover stale attendance/XP corrections, including a return to the same balance, concurrent XP award versus undo, sixth-grade authorization and absence without a Bell Work session. Desktop/tablet browser run 50688809903 passed for the initial live workspace, technical issue, bulk XP correction and sixth-grade attendance; broader desktop/tablet browser run 50689308895 also passed response, check-in, timing accommodation, late arrival, bulk absence and individual XP. Projector privacy passed on the final application version in desktop/tablet run 50690809966. The final live desktop/tablet run 50690676465 passed seating, fictional response and check-in, timing accommodation and makeup, absence selection/correction, sixth-grade attendance, XP award/correction, duplicate-protected retry after a deliberately lost server response, and denial to a student. A subsequent desktop/tablet run 50691542708 passed stale XP-history undo across two teacher tabs, after an earlier test fixture lacked the two required fictional awards. TypeScript and the production build passed with telemetry disabled; the final Node 22 regression on isolated PostgreSQL completed with 377 passed, 0 failed, 0 skipped and 14 TODO (391 total), run 50690676435. No hosted data or deployment was used.

Known gap: project help tracks free requests and subsequent point deductions in the existing system, but the displayed deduction is for the teacher to apply in Canvas; automatic project-grade application is not established. Full classroom acceptance still requires outstanding evidence across the 59 tracked scenarios, physical device rehearsal and the 14 existing TODO cases. Do not mark unexecuted checks as passed.

# Morning Setup — schedule and grading integrity checkpoint (December 20, 2026)

This update supersedes older Morning Setup status notes below. Branch `feature/morning-setup`; latest application checkpoint `c56a6ee7ebeb6f8c85fac674b4a03f14a8149cea`, followed by concurrent override test `14a349a43eaf4d9b10868065d0001224aef24248`. Prompt B verification completed on the latest application code. Prompt C is authorized on a separate branch; classroom release and physical-device acceptance remain outstanding.

- Full schedule and school-day writes compare the loaded schedule under the existing per-class transaction lock. Stale writes are rejected with a reload action, including stale closure restoration. Sixth-grade confirmation locks the authorized school-wide schedule scope when evaluating derived closure; confirmation and closure changes serialize. Isolated fictional-data tests cover simultaneous confirmations, closure versus confirmation, same-schedule writers, and full schedule versus date override.
- Confirmed Bell Work keeps the original question and private guidance snapshot. Today-only revisions are recorded separately from permanent curriculum edits; workbook exports label original and revised criteria. Existing responses and approved grades remain intact; stale grading results cannot silently be accepted after guidance changes. Migration `015_bell_guidance_history.sql` is required when this branch is eventually integrated and deployed through an approved process.
- Browser workflows using fictional data passed on desktop and tablet: actual server-side partial confirmation failure and retry of only the failed grade, applied closure with resulting curriculum state, post-confirmation guidance editing, and stale two-tab conflict and reload. Projector privacy was checked in the authenticated projector response and rendered frame, including fictional student names and IDs, attendance, responses and private guidance. An earlier apparent privacy failure was traced to a redirected demo sign-in page, not a projector payload; the authenticated test passed in run 50685561140.
- TypeScript and production build passed on the final application change with telemetry disabled. The final Node 22 suite passed 374 tests, with 0 failures, 0 skips and 14 TODO (388 total). Independent PostgreSQL runs 50686314602 and 50686422079 passed; final desktop/tablet browser run 50686512002 passed on the latest application code. Do not treat an unfinished run as passed. Physical iPad Safari, VoiceOver and keyboard rehearsal and the broader 59 acceptance scenarios remain tracked.

No production deployment, hosted database, real student data or other active development branch was changed. Automatic Vercel deployment remains disabled for this branch.

# Morning Setup — continuation, still incomplete (December 20, 2026)

Continuation of `feature/morning-setup` after `60f95fd`: grade cards now accept private expected answers and grading guidance and resource links, using versioned curriculum edits or the existing today-only lesson path. The existing grade-wide Curriculum Tracking component is also available inside Morning Setup. Its existing actions, alignment checks and previews remain authoritative. These changes do not complete Prompt B.

Fictional in-memory database checks passed for permanent versus today-only answer/guidance storage and public projector allowlisting, another teacher's rejection, two-period confirmation, repeated confirmation preserving snapshots, and a no-school schedule saved after the original page load. Three-grade confirmation was tested with an intentionally stale seventh-grade version, retry of only that grade, and a real fictional student submission preserved through retry. Confirmation rechecks current schedules and calendar holidays on the server, including a school-wide no-school override when sixth grade has no configured bell times; concurrent schedule writes need further verification. Focused edit/merge and TypeScript checks passed. Confirmed lessons still need a complete editable private-guidance workflow, and grading exports have not been verified to include expected answers. Do not start Prompt C or treat this branch as classroom-ready.

The production build passed with telemetry disabled after the application changes. A Node 24 full-suite run with fictional PGlite data finished with 368 passed, 0 failed, 0 skipped and 14 TODO (382 total); it began while implementation was changing. A subsequent Node 22 run against the completed application changes finished with 369 passed, 0 failed, 0 skipped and 14 TODO (383 total). Isolated GitHub Actions browser run 50675211537 passed in Chromium desktop and tablet, captured fictional screenshots, verified each grade's result after a failed selection and retry, and checked the displayed projector frame excluded fictional private answer, guidance and teacher notes. The partial-failure scenario used an invalid selection, rather than a server-side failure, and its closure screenshot shows the selection without applying it. Student-identifying information and a real server-side failure still need browser verification. Earlier run 50674919522 failed because its privacy test looked in the outer projector page rather than its lesson frame; the corrected test passed in run 50675211537.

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
# Final authentication checkpoint (review corrections) — 2026-12-21

Branch `feature/auth-p2f-implementation`, continuing from `551681b`. **Final authentication checkpoint. Stop here: no
integration until explicitly authorized.** Not deployed (`vercel.json` keeps this branch's Git deployments disabled).
No hosted database, environment variable, hosted migration, credential or merge was touched. Fictional data only.
Other branches untouched: `feature/ascension-release-readiness` `655ebf0`, `feature/unified-teacher-cockpit` `b9d49ca`.
Details: `docs/AUTH_CONCURRENCY_TESTS.md`, section "Final authentication corrections".

- **M-1 CI coverage** (`7bc1580`): `pin-policy` and `name-group-race` run on real PostgreSQL 16 in
  `auth-postgres.yml`; triggers cover intake, East Time, teacher/intake/east-time actions, migration 080 and their tests;
  a gate requires exactly **8** caught mutants (7 contract + name-group); a 1-core step runs the limit tests.
- **M-2 CPU-sensitive tests** (`7bc1580`): root cause verified at 1 CPU (112–116 counted, every "busy" after the 3 s
  wait, late legitimate refunds). The mixed test asserts exact accounting and that any shortfall is all-"busy", then a
  deterministic top-up reaches exactly 120 and the next attempt is refused unverified; new sequential saturation test.
  The 30-pair timing test checks overhead beyond the measured hash floor (< 250 ms) everywhere; the absolute 1.0 s
  target is enforced with `AUTH_PERF_STRICT=1` / workflow input `perf_strict` on a calibrated host. Nothing relaxed in
  production.
- **L-1** (`1133803`): `notePinLength`/`noteStudentCode` update only while `password_hash` equals the verified hash, so
  a stale legacy sign-in cannot overwrite a newer six-digit replacement's status. Behavioral regression test (fails
  without the guard).
- **Integration notes (not resolved):** migration 080 collides with Ascension 080/081 → proposed Ascension **090/091**
  only after verifying persistent migration history (`schema_migrations`, read-only) on every database that ran the
  Ascension branch; `src/app/actions/teacher.ts` and `src/app/teacher/student/[id]/tools.tsx` change on both auth and
  the Unified Teacher Cockpit (different hunks; auto-merge; semantic review needed); cockpit
  `tests/classroom-acceptance-ipad.test.ts` must move from `attemptStudentPin` to `signInStudent`; `vercel.json`
  opt-outs must be unioned (never dropped); `HANDOFF.md` keeps every section.
- **Hosted migrations:** final allowlist and full SHA-256 values for 011–016, 080 and Ascension 080/081 (→ 090/091)
  are in the auth doc; `scripts/hosted-upgrade.sh` is unchanged (still the Sprint 17 set, run from `181190b`).
- **Verification:** PGlite 401/0 fail (65 skipped); PostgreSQL 16 full suite 444/0 fail (22 opt-in benchmarks);
  auth suite 115/115; mutants 8/8; 1-CPU limit tests pass; `tsc`, build exit 0; GitHub Actions run
  [50708896491](https://github.com/kylegoshorn/dungeon-404/actions/runs/50708896491) success.
- **Legacy PINs:** unchanged staged procedure (apply 080 with approval → passive discovery → per-class replacement with
  confirmation → launch gate "all … six-digit"). No credential invalidated.

# P2-H six-digit student PINs and final authentication improvements — 2026-12-20

Branch `feature/auth-p2f-implementation`, continuing from `219d5bc`. **Stop here for independent review before branch
integration or production preparation.** Not deployed (`vercel.json` keeps this branch's Git deployments disabled). No
hosted database, environment variable, hosted migration or merge was touched. Fictional data only. Details, procedures
and measurements: `docs/AUTH_CONCURRENCY_TESTS.md` (section "P2-H").

- **Six-digit PINs** (`3d4dc79`; `security/pin-policy.ts`, `secrets.ts`): every new or reset real student PIN is exactly
  six digits (leading zeros kept; `crypto.randomInt`; trivial patterns such as `123456`/`000000` refused), validated on
  the server for: Add student, individual PIN change, bulk replacement, roster import, East Time member add/reset.
  4–5 digit PINs are refused on creation and reset. Sign-in is unchanged for existing accounts (first name + last
  initial, or crawler name); an existing 4–5 digit PIN keeps working until it is replaced. The fictional demo PIN
  `4040` exists only on seeded `is_demo` accounts and is refused for real accounts (browser-verified). Teacher password
  rules unchanged. No plaintext PIN in the database, audit log or logs.
- **Legacy replacement workflow**: **migration `080_student_pin_policy.sql`** (additive: one nullable column
  `pin_six_digit_at` + partial index; local only, **not applied to hosted Supabase**). Status per account: six-digit /
  legacy 4–5 digit (seen at sign-in) / unknown length (never inferred from the hash; treated as "needs replacement").
  Sign-in Security shows launch readiness and a PIN column; "Select PINs needing replacement" → confirmation dialog →
  new PINs shown once. Bulk replacement requires `confirm: true` on the server (replay without it is refused), ends the
  students' sessions, keeps identity, XP, characters, grades, submissions and attendance, audits without PINs, and is
  scoped to the teacher's own classes (admins: all).
- **Same-name race** (`be355bc`; `security/name-group.ts`): a sign-in by name re-reads the whole active name group under
  a shared advisory group lock before creating the session; every membership change (create, reactivate, rename, roster
  import) takes the exclusive lock. A new, reactivated or renamed same-name student, an identical PIN, or 12→13 during
  verification now prevents the session (refund as before). Lock hierarchy gains level 0 (group locks, sorted).
- **Network recovery** (`b983bff`): clearing a network requires the reviewed failure count; a changed or emptied network
  is refused ("refresh and review again"). Recovery controls are ≥ 48 px on tablets (measured in the browser).
- **Pool benchmark** (`e472a81`): `RESERVE_TX_CONCURRENCY` 2 vs 3 vs 4 on the production pool of 5 → **2** (equal or
  better p95, never fills the pool). **Creation performance** (`3d4dc79`, `50f64d5`): all creation paths hash before
  the transaction (bounded scrypt queue) and revalidate inside it; 150-student roster import transaction 5.4 s → 0.37 s.
- **Before classroom launch:** apply migration 080 (with approval) and replace every real student PIN that is not
  six-digit; the readiness notice must read "all … have six-digit PINs". Procedure: `docs/AUTH_CONCURRENCY_TESTS.md`.
- **Integration (not done):** `vercel.json` and `HANDOFF.md` conflict textually with the QA, iPad and Morning Setup
  branches (Morning Setup is now at `c56a6ee`; its new commits touch only `HANDOFF.md` of this branch's files);
  `tests/classroom-acceptance-ipad.test.ts` must move from `attemptStudentPin` to `signInStudent`. Its account PIN is
  already six digits (`482915`; `111111` is only typed against an empty candidate list), so it needs no PIN change.

# P2-F hardening and P2-G administrator network recovery — 2026-12-20

Branch `feature/auth-p2f-implementation`, continuing from `26a4e1d`. Two commits: P2-F hardening (`39941de`) and P2-G.
**Stop here for independent review before six-digit PIN enforcement.** Not deployed (`vercel.json` keeps this branch's
Git deployments disabled). No hosted database, environment variable, migration or merge was touched. Fictional data only.
Details: `docs/AUTH_CONCURRENCY_TESTS.md` (sections "P2-F hardening", "P2-G", "Reproducing", "Integration conflicts").

- **P2-F hardening** (review findings): expired reservations are locked in id order before conversion (deterministic
  regression reproduced `40P01` on the old statement); hash capacity is claimed after the reservation, so waiting
  same-name attempts hold none (bounded instead by `RESERVE_QUEUE_MAX` 256 attempts and `RESERVE_TX_CONCURRENCY` 4
  reservation transactions per process); a refusal after reserving refunds only the attempt's own live rows; a change to a
  same-name *peer* during verification still prevents the session but no longer charges the matched student's account;
  `tests/weekly-awards.test.ts` fixture fixed.
- **P2-G network recovery** (`clearNetworkLockout`, `lockedNetworks` in `security/accounts.ts`; `networkRecoveryAction`
  in `actions/security.ts`; Account Security page, administrators only): lists student sign-in networks with ≥ 30 counted
  failures (masked, e.g. `198.51.x.x`; counted failures; Locked / Near limit; estimated recovery). Clearing one network
  requires a 5–200 character reason and an explicit confirmation, takes the network's sign-in advisory lock and deletes
  only rows whose bucket is exactly that network. Pending reservations, other networks, student account lockouts and
  staff failures are never touched; limits unchanged; no clear-all. Audited as `security.network.clear` (admin, time,
  masked network, reason, number cleared, result). Teachers keep individual lockout recovery only. **No migration.**
- **Isolated CI**: `.github/workflows/auth-postgres.yml` (Node 22 + PostgreSQL 16 service; manual or on auth changes to
  `feature/auth-*`; no secrets; deploys nothing). Browser verification: `scripts/network-recovery-e2e.cjs`.
- **Integration (not done, other branches untouched):** `vercel.json` and `HANDOFF.md` conflict textually with the
  QA, iPad and Morning Setup branches; `tests/classroom-acceptance-ipad.test.ts` must move from `attemptStudentPin` to
  `signInStudent` when those branches are merged with this one.

# P2-F authentication security, concurrency and performance — 2026-12-20

Branch `feature/auth-p2f-implementation`, started from `bf6dcb4` (= `f627162` + the P2-F regression harness). Implemented
under the P2-F authorization. **Stop here for independent review before P2-G or PIN hardening.** Not deployed: `vercel.json`
disables Git deployments for this branch. No hosted database, environment variable, migration or merge was touched.
Fictional data only. Details and measurements: `docs/AUTH_CONCURRENCY_TESTS.md`.

- **Student sign-in** (`security/student-sign-in.ts`, `security/login-locks.ts`): reserve → verify → finalize. Reservations
  are `pending:` rows in the existing `login_attempts` table (**no migration**). Waiting near a limit happens outside any
  transaction (≤ 3 s, ≤ 200 per process), then "busy", which records nothing. Asynchronous scrypt, at most 2 at once per
  process. Finalize re-reads every candidate `FOR SHARE` in id order (PIN hash, active, role, crawler name), requires the
  reservation to be live (< 30 s), inserts the session and settles by exact row id. Expired reservations are failures
  and can never be refunded or create a session. Refund matrix as authorized (header of `student-sign-in.ts`).
- **Sessions** (`security/sessions.ts`): staff, East Time and demo sessions are created only after an atomic recheck
  (`createVerifiedSession`, `createDemoSession`); `auth.ts` now only sets the cookie (`setSessionCookie`). 12-hour
  sessions unchanged.
- **Credential changes hash first, then a short ordered transaction:** bulk code replacement, individual code change
  (`setStudentCode`), teacher recovery, own password change (`prepareOwnPassword` → `changeOwnPassword`, refused if the
  password changed in between), East Time teacher reset and member code reset. Deactivations (`setStudentActive`, bulk,
  roster import, East Time disable/remove) lock the account row first, in id order. Lockout clear takes the bucket's
  advisory lock and deletes only that account's counted failures.
- **Unchanged:** limits 8/120 in 10 minutes, oversized-group (> 12) network-only rule, identical-PIN refusal, P1-E demo
  passcode accounting, crawler-name path (a deployed demo account is still refused without a recorded failure),
  messages (plus a new "busy, try again" message), Account Security, student and teacher interfaces.
- **Tests:** 38/38 harness tests on real PostgreSQL against production code; 7 new production tests
  (`tests/auth-p2f-production.test.ts`); existing tests migrated to the new signatures with assertions unchanged
  (`student-sign-in`, `account-security`, `east-time`). `npm test`: 409 tests, 378 pass, 30 skipped (PostgreSQL), 1
  pre-existing random fixture failure in `weekly-awards.test.ts` (passes on rerun). TypeScript and `next build` pass.
- **Merge note:** `tests/classroom-acceptance-ipad.test.ts` (QA and student-iPad branches) calls `attemptStudentPin`,
  which P2-F removed; migrate it to `signInStudent` the way `tests/student-sign-in.test.ts` was. `vercel.json` and this
  file will conflict textually with `feature/student-ipad-p2`.
- **Not done (by instruction):** P2-G network-wide recovery, six-digit PIN enforcement and replacement, deployed HTTP
  verification, physical iPad and Safari. Account creation (new students, roster import, East Time accounts) still
  hashes synchronously inside its transaction (~28 ms per account).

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
# Ascension final corrections — 2026-12-21

Branch `feature/ascension-release-readiness` (continues `655ebf0`). **Stop here: awaiting explicit authorization before
final integration.** No merge, no deployment, no hosted database access, no migration renumbering, fictional data only.
Authentication `b59c065` and unified cockpit `b9d49ca` untouched. Full report: `docs/ASCENSION_RELEASE_READINESS.md`
sections 8–10.

- **L-1 idempotency:** allocation and evolution request ids are keyed by (kind, version, canonical payload)
  (`src/lib/ascension/request-keys.ts`). Identical retries after a lost response replay once; changed payloads and new
  versions get new ids; stale versions are refused and the panel reloads current values; controls never wedge.
- **L-2 readiness:** the character page uses `ascensionReady()` (both tables). Either table missing → no panel; XP,
  corrections and season resets keep working.
- **Touch targets:** panel buttons are at least 44 px.
- **Acceptance:** scenarios 1–7 plus lost-response, desktop and tablet layouts pass in tests and in Chromium and
  WebKit 26.6 (10/10 steps each, no browser errors). Screenshots in `docs/ascension/`. Pending integration: Teach Live
  and the cockpit's stale correction refusal (scenario 1), teacher respec screen (scenario 6). Physical iPad / iOS
  Safari **not** tested.
- **Verification (Node 22.23.5, PostgreSQL 16.15):** full suite 366/366 on PostgreSQL 16; PGlite 362 + 4 skipped;
  Ascension suites 35/35; pre-migration compatibility 51/51; `tsc` and production build (telemetry disabled) pass.
- **Integration still required:** `080` collision → `090/091` only after a read-only history check; `engine.ts` order
  with `b9d49ca`; `vercel.json` union; rerun scenario 1 through Teach Live.

---

# Ascension release readiness — 2026-12-21

Branch `feature/ascension-release-readiness` (from `feature/ascension-system` `ee5a6ab`). **Stop here: feature branches
are not combined.** No deployment (Git deployments disabled for this branch), no hosted database access, no merge,
fictional data only. Full report: `docs/ASCENSION_RELEASE_READINESS.md`.

- **Defect fixed (`a9b540d`):** XP awards, corrections and season resets failed wherever migration 080 (Ascension) was
  not applied, because the XP engine called the Ascension tables unconditionally. Hooks are now no-ops until both
  tables exist; the migration's backfill captures current levels when applied later.
- **Tests:** 10 new database-backed behavioral tests (`tests/ascension-integration.test.ts`): rollout without the
  migration, late backfill, XP corrections and regain, duplicate XP requests, unchanged character/inventory/
  equipment/companion/achievement records, isolation, season reset, and three real-PostgreSQL concurrency races.
  Full suite: 350/350 on PostgreSQL 16; 347 + 3 skipped on PGlite; `tsc` and production build pass.
- **Unified cockpit `b9d49ca`:** `engine.ts` merges cleanly with the right order (stale-correction check → lifetime
  sync → XP update); a scratch merge passes the full suite (402 pass, 0 fail, 14 todo placeholders).
- **Migration 080 collision with auth:** runtime-safe (names tracked in full), but the unique-id test fails when both
  branches are combined. Recommended: after a read-only check that no persistent database recorded the Ascension
  files, rename them to `090_/091_`; never rename a recorded migration (renaming an applied one fails the next migrate
  run, reproduced). Details, integration plan, limitations and classroom acceptance scenarios in the report.

---

# Ascension Part II — checkpoint, 2026-12-20

Branch: `feature/ascension-system`. Code checkpoints: `c56ca70dcc142f69951b4d6c52bbb4ec801efdcf` (server and migration), `84b86f21d05485f4c3e51377b69f5cf9638853a2` (student panel). This is **in progress**, not a release-ready completion.

## Implemented

- Migration 080 adds lifetime high-water progress, allocated points, stage choice, versioning and idempotent event history. It backfills the current level only; historical peaks that were already reduced before migration cannot be inferred reliably.
- XP awards and undo synchronize lifetime levels transactionally; season rollover captures existing levels before reset. Points are retained on corrections and season resets, and regained levels do not re-award points.
- Authenticated students can review and allocate points and select previously unlocked evolution stages. Retry IDs, versions, server-side ownership, point limits and level locks are enforced. A scoped, audited teacher reset action exists but has no teacher-facing UI.
- Appearance resolution uses the existing manifest and base-art fallback; no new artwork was generated. The existing identity studio and equipment slots are preserved.

## Verification and safety

- Focused Ascension, Bell Work, CFU, engine and season tests: 41 passed. TypeScript and production build passed. A disposable demo with `DATABASE_URL` and `VERCEL` unset confirmed a fictional student saved +2 Strength and +1 Intelligence, leaving 36 points, and these values persisted on refresh. The unlocked level-10 appearance selection also persisted on refresh; its missing artwork safely fell back to the base portrait.
- The first on-time written Bell Work submission for grades 7 and 8 currently awards 5 XP immediately via the existing shared XP engine; revision/retry is deduplicated. CFU and seating-chart rewards also use that engine where configured. Music review does not itself award XP. Existing reward amounts were not changed.
- Migrations 080 and 081 have **not** been applied to any hosted database. Apply and verify both first in an isolated test database. Migration 081 enables required row-level security on both Ascension tables. Deployment of this code without migration 080 would cause XP/rollover operations that touch Ascension to fail: coordinate a safe migration and rollout before any release. No production migration or deployment was performed.
- The first full regression found one failure: missing row-level security on the Ascension tables (338 passed, one failed, one PDF test skipped). Migration 081 fixes it; 13 focused security, Ascension and Bell Work tests pass. The complete rerun on the corrected code passed all 340 tests, with zero failures and zero skips. Desktop fictional demo was inspected; tablet/Safari and a real multi-connection PostgreSQL concurrency test remain outstanding.

## Remaining work

- Implement configurable seasonal race availability with existing ownership and unlock protections; preserve all 30 races.
- Extend the existing classes with the requested 12 balanced class bonuses and 36 specializations, persistence, selection, authorization and UI. Add compatible equipment modifiers without changing existing slots.
- Add a teacher-facing correction/reset workflow, milestone celebrations and next-milestone presentation. Audit and test announcement deduplication when levels are regained after corrections: existing loot boxes are deduplicated, but repeated H.A.L.L. level notices may still occur.
- Complete authorization and real multi-connection concurrency tests, remaining XP-source verification, artwork fallback and iPad tests; rerun the full suite on future final code. No production rollout or merge is authorized by this work.

---

# Ascension System — foundation in progress, 2026-12-19

Branch `feature/ascension-system` is separate from the January release candidate. See `docs/ASCENSION_CONTINUATION.md` for the verified catalog audit, remaining architecture and safe continuation plan.

- Added pure, unconnected evolution milestone/fallback logic and a manifest reusing all 62 registered base portraits. Four slime-boy evolution proof-of-concept portraits are registered and validated but not connected to the student UI.
- Added pure, unconnected attribute arithmetic. Kyle chose to retain earned points after an XP correction and prevent duplicate points when the level is regained. Persistence, authorization, idempotent transactions, reset audit, classes, specializations, equipment modifiers and student UI are not implemented.
- Kyle also chose to retain points across a season reset and award additional points only when a student exceeds their highest level ever reached. Persist and enforce that lifetime high-water mark transactionally before connecting the calculation to student state.
- Final verification after artwork registration: all 338 automated tests passed with no failures or skips; TypeScript and the production build passed. Seven focused Ascension tests passed. The four images passed pixel checks, and malformed and duplicate images were rejected. No migration or production changes occurred.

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

Verification and screenshots: `docs/premium-art/VERIFICATION.md`. Full suite: 321 tests, 318 passed, 3 failed, 0 skipped; focused art/manifest: 5 passed; TypeScript and production build pass. Preview: https://dungeon-404-git-feature-premium-artwork-degenrates.vercel.app/art-preview.html . Known baseline test issues (full details and reruns in verification): the source-string assertion in `tests/classroom-practicality.test.ts` expects `classGate(` in Today even though the starting branch moved it; reproduced on untouched `4949007`. The unchanged Top Three projector source assertion also fails on the base. A Bell Work recognition test failed in the concurrent run but passed targeted reruns on both branches. Preserve existing tests and teacher behavior for a focused follow-up; do not claim a completely green suite.

Next: obtain the teacher's approval of this fourteen-asset standard, then produce the remaining 54 appearance portraits in paired, consistently framed batches. Higher-resolution class emblems, six weekly bosses, companions, collectibles and achievements follow the existing roadmap. Do not generate the remaining collection before visual approval.

## Teacher layout refinement and East Time display (preview, no migration)

Branch feature/teacher-layout-refinement from 730afd6. Grade/period controls moved below the sticky toolbar; seating XP reason defaults to (none); daily shortcuts enlarged (56px desktop / 50px phone). East Time has a Display tab and separate authenticated projector route. Browser-local prototype stores only instructional slide links, worksheet links and published date/activity snapshots under the signed-in teacher/team key. The 72 original journal prompts are non-repeating across published dates; math library selects last week's links; Friday free choice. Same-browser tabs synchronize via storage events, no server polling or new database schema. No student reports or records are shown on the projector. Use only fictional or approved non-sensitive material; keep Google permissions; embedded school slides may require sign-in or separate tab. PDF files remain in approved Drive/Canvas; no PDF upload or cross-device sync yet. District authorization remains required for real use and integrations. No hosted database changes.

## Pacing Guide & Classroom Display Launch Readiness (`feature/pacing-display-readiness`, preview only)

From `feature/classroom-practicality` @ `8e68527`. Code, tests, screenshots and this section: commit `f94ded2`. Preview of `f94ded2` (Vercel READY): https://dungeon-404-dhviidwz0-degenrates.vercel.app · branch alias https://dungeon-404-git-feature-pacing-display-readiness-degenrates.vercel.app (deployment protection unchanged). **No migration (existing tables and JSON lesson content only), no hosted database change, nothing deployed to production, `staging` and `main` untouched, no email sent, no environment variable changed, no paid service, no new polling. The real workbook was NOT imported anywhere hosted and is not committed; OASIS not modified.** All testing used fictional data.

How the teacher uses it (ready for January 5, 2027):
1. **Curriculum → Quarter setup** (new four-step checklist on the Curriculum page): upload the workbook → review and apply (quarter dates, days off) → create each class’s pacing plan → teach from the display. The order is enforced by the existing flow (plans are built from applied curriculum).
2. **Classroom display** (`/display/lesson`, “Show on projector”): big **6th / 7th / 8th Grade** tabs, an instructional-day dropdown in the workbook’s own order (multi-day projects, Boss days, makeup and flex days included), **‹ ›** arrows, the lesson title, the objective, location and announcement lines, and five sections that never rearrange: **Bell Work / Typing.com · Today’s Plan · Success Looks Like · Standards · Turn In**. Blank stays blank (shown as “—”). Each grade remembers its own day on the device (for that school day; the next day starts on today’s lesson); ⚙ Settings switches between Whole grade and one period. Default day: a choice made today → the day most of the grade’s periods are on in their pacing plans → the workbook date → the next workbook day. A status chip says **Preview · not published to student devices** or **Published to students · Period 1, Period 2**. The Bell Work countdown shows for the period whose window is open; the Mission Timer when one is running; the CFU banner in single-period view. Every existing `/display/lesson?c=…` link still works (period view). A one-off display typed by hand today still shows until a curriculum day is chosen.
3. **Top three** replaces the leaderboard on this display: the displayed grade’s top 3 by **gamer tag, rank and season XP** only. Same rules as every board (`rankRows`: OASIS tie order, zero XP never ranked, “hide me from boards” respected), over the grade’s classes whose **class rankings** switch is on (the switch that already controls the Dungeon display’s “Top crawlers”). Computed during the page’s existing 8-second refresh: no new polling. Never names, grades or private records.
4. **Bell Work & Display → Customize Display** is now the lesson editor for any curriculum day of the grade (Prev / dropdown / Next). Fields: title, objective, the five sections (Turn In starts from Assessment / Assignment; type separate submission instructions to override), location, a today-only announcement, private teacher notes. Three separate actions:
   - **Save for today only:** the checked periods’ display today; the curriculum lesson is unchanged; no Bell Work.
   - **Save Lesson Permanently:** the reusable curriculum lesson (stable `curriculum_key`), a new `curriculum_item_versions` row (`import_id` null = teacher edit), and its Lesson Library template (CFU link kept). Survives navigation, sign-out and reuse. Edited fields are listed (“Your permanent edits: …”).
   - **Publish to students:** for each checked period separately: its display plus its own Bell Work session from that period’s schedule (normal, automatic Wednesday, two-hour-delay override; opens 15 min early, on time until bell + 3, late until class ends; server timestamps). 6th grade = Typing.com, no session. A period with a session already open is **skipped and left untouched** (no duplicates). If the day is that period’s planned entry, the entry is recorded as published (as on the pacing page); periods on a different day are flagged and keep their own pacing. Nothing is marked complete; no XP, rewards or world progress.
   The hand-typed editor from the last sprint stays under “Type a one-off display by hand”. Without an imported curriculum for the grade, the hand-typed editor is shown as before.
5. **Re-importing a workbook keeps teacher edits.** Matching and diffs compare against the workbook values recorded when each edit was made (`content.edited` baseline). Same workbook again → “unchanged”, nothing asked. Workbook changes to unedited fields apply. A workbook change to an edited field is a **conflict**, shown in the review (yours vs. workbook now) and kept as yours by default; the row’s decision **Use the workbook (replace my edits)** reconciles explicitly. Completed lessons, published snapshots, opened sessions, responses and grades are never rewritten.

Data model (no migration): `curriculum_items.content` gains optional `turnIn` and `edited = { fields: {field: workbook value replaced}, at, by }`; lesson bodies gain optional `turnIn` (default blank; projector Turn In falls back to Assessments). New code: `src/lib/curriculum/lesson-edit-model.ts` (pure rules), `src/lib/curriculum/grade-display.ts` (server), `src/app/actions/grade-display.ts`, `src/app/display/lesson/day-nav.tsx`, `src/app/teacher/bell-display/lesson-editor.tsx`; `import.ts` (edit-preserving match/apply, `replace` decision), review UI conflicts, Curriculum setup steps.

Verification:
- `npm test`: **272/272** (265 earlier + 7 new in `tests/pacing-display.test.ts`: five sections, day list/defaults/memory, edit baselines and conflicts, browse-writes-nothing, permanent edit + reload + re-import + replace, today-only vs grade-wide publish with Wednesday deadlines per period, no duplicates, 6th Typing.com, makeup day, top-three privacy, one-off display precedence). `tsc --noEmit` clean. `next build` passes locally.
- Real workbook format, **local only** (file never committed or uploaded): 6th 44 days (43 numbered + flex; makeup ×4, project ×5, Boss ×3), 7th 39 (38 + flex; 2 LGI location days), 8th 40; all five sections populated where the workbook has content; private notes never reach the display; after a permanent edit, re-importing the same workbook = all rows unchanged, 0 conflicts, edit kept.
- Browser (Playwright, production build, fictional fixture): **126/126** new checks at desktop 1366, projector 1920×1080, iPhone 375 / 390 / 430, iPad portrait and landscape (tabs, five sections in order, top three ≤3, preview chip, arrows, dropdown to a makeup day, per-grade memory, period setting, permanent edit after reload and in a new session, today-only on Period 2 only, grade-wide publish with per-period bell times, second publish skipped, no horizontal scroll, no client errors) and the previous sprint’s walkthrough **208/208** (its hand-typed editor checks now open the disclosure). Results: `docs/pacing-display-readiness/browser-walkthrough.txt`; screenshots in `docs/pacing-display-readiness/`.

Remaining launch blockers / decisions (not done here, by design):
- Import the real workbook into the hosted environment (needs your separate approval), then create each class’s pacing plan.
- Hosted database: the earlier approved migrations must already be applied there (011 curriculum, 008 Bell Work, 007 lessons, 050 recognition); this sprint adds none.
- 6th-grade bell times are not configured (Typing.com only; no sessions are created), and class rankings must be switched on per class for the top three to appear (“Rankings are off for this grade” otherwise).
- Production conversion, real enrollment and merging to `main` remain separate approvals.

## Classroom Practicality & Mobile Refinement (`feature/classroom-practicality`, preview only)

From `feature/daily-workflow-polish` @ `8289e16`. Code, tests and screenshots: commit `a37e5f1`. Preview of `a37e5f1`: https://dungeon-404-987iitf4x-degenrates.vercel.app · branch alias https://dungeon-404-git-feature-classroom-practicality-degenrates.vercel.app (deployment protection unchanged). **No migration, no hosted database change, nothing deployed to production, `staging` and `main` untouched, no email sent, no environment variable changed, no paid service, no new polling. OASIS not modified (read only as reference).** Browser testing used fictional data only (the fictional fixture pacing workbook plus two fictional extra class periods in the local demo database).

What changed, and how to use it:
- **Grade-first navigation.** One selector in the toolbar: Grade (6th / 7th / 8th) and Class period ("All 8th classes" or one period). The class is named once (page heading); per-page class bars and class-tab rows are gone. Grade-level work defaults to the whole grade: Customize Display, XP Students (one roster tagged by period), Weekly XP Upload, Bell Work responses summary, CFU library. Class-only tools (Today’s Classroom, timers, seating, attendance, pacing, live CFU launch) show “Choose a period” instead of guessing. Classroom IDs stay the unit of authorization; East Time stays independent. Bulk XP that reaches more than one period asks for confirmation naming each period.
- **Customize Display (OASIS-style).** Type Lesson title, Opening activity / Bell Work, Learning objective, Success criteria, Agenda, and (expandable) Assignments, Announcements, Resources, Standards, then **Save Display**. “Fill from today’s plan” copies a period’s planned lesson. With a whole grade selected it applies to every checked period after a confirmation listing them. Saving only changes the projector: no Bell Work session, template, pacing entry, opened question snapshot or submission changes; hidden fields (lesson numbering, curriculum key, CFU link) are kept so pacing still matches. A separate **Save & open today’s Bell Work** (7th/8th) shows each period’s bell, on-time deadline and close before confirming. Templates, numbering and CFU links stay in the Lesson Library. The projector now also shows Resources and Standards.
- **Timers.** No tabs or headings; the timer is the page. Duration (presets or minutes + seconds) or **End at time** (e.g. 1:30 PM, AM/PM required). The end is computed from the server clock in America/Indiana/Indianapolis and stored exactly; a past time is refused, never moved to tomorrow; more than 180 minutes is refused. Pause keeps the remaining time; the button reads “Resume · ends 1:34 PM” so a moved end time is never silent. One projector link. No migration (existing `mission_timers.ends_at`).
- **CFU** is the fourth toolbar shortcut (Timers · Bell Work & Display · XP · CFU · East Time; phones show Timer · Display · XP · CFU · East). It opens to the question library for the grade; launch buttons stay disabled until a period is chosen.
- **Master sound control** (speaker button in the toolbar): Mute everybody / Projector only (recommended) / Allow student audio, for all classes at once or one class. Student devices are silent unless student audio is allowed; the projector timer chime and H.A.L.L. stay silent only under Mute everybody. Stored as the existing `classroom_presentation.quiet` (migration 006) plus an audited `classroom.audio` event: no migration. Students pick it up on their existing feed poll; muting cancels playing and queued narration with no replay later. Read only when the control is opened.
- **School day control** (Bell Work & Display, collapsed under “School day”): Automatic / Normal / Wednesday late start / Two-hour delay / No school for a date, applied to every authorized class with bell times in one confirmed action, with each class’s bell, on-time deadline and close previewed first. Automatic already uses the Wednesday late start on Wednesdays. Sessions already opened for that date keep their deadlines (listed in the confirmation). 6th grade is reported as Typing.com (no invented times). Stored as the existing per-class date override; audited `bell.school-day`.
- **Schedule verification** (tests): all four configured classes × standard / Wednesday / delay match the table; opens 15 minutes before the bell, on time until exactly 3 minutes after, late until class ends; weekends, holidays and No school have no session; DST keeps school time; an opened session’s deadline does not move when the day type changes; other teachers cannot change your classes; existing wrong-period protection (`students.classroom_id = bell_roster.classroom_id`) unchanged.
- **Mobile.** One header row (menu, brand, sound, preferences, sign out), one-row toolbar with short labels at ≤640px, full-width grade/period selects, smaller single-line headings, breadcrumb hidden on phones, help text in expandable sections, ≥44px targets.

Verification:
- `npm test`: **265/265** (255 earlier + 10 new in `tests/classroom-practicality.test.ts`; `tests/navigation.test.ts` updated for the five-shortcut toolbar, the tab-free timer and the renamed “Students” tab). `tsc --noEmit` clean. `next build` passes locally (cached fonts) and on Vercel.
- Browser walkthrough (Playwright, production build, fictional data): **208/208** at desktop 1366, iPhone 375 / 390 / 430, iPad portrait and landscape: toolbar, selector, timer end-at/past/pause/navigation, grade-wide display save + projector, XP grade roster, seating gate, CFU gate, sound control, school-day preview/apply/revert, East Time, no horizontal scroll, no client errors. Results: `docs/classroom-practicality/browser-walkthrough.txt`; screenshots in `docs/classroom-practicality/`.

Limitations:
- Today’s Classroom, timers, seating, attendance and pacing need one period; with a whole grade selected they ask first (by design).
- Grade-wide Bell Work responses are a summary table; attendance and individual responses open per period.
- The school-day control covers classes with configured bell times; 6th-grade times are not configured (Typing.com).
- The editor changes today’s projector content; reusable templates are still edited in the Lesson Library.
- A clean local `next build` without the `.next` cache still fails in this container because the proxy alters Google Fonts responses (environmental; Vercel builds normally).

## Daily Workflow & Navigation Polish (`feature/daily-workflow-polish`, preview only)

From `feature/simplified-teacher-experience` @ `21a0616`. Code commits `2d8c55d`, `53242f6`, `72c3ae9`; screenshots `e5b4b49`. Preview of `e5b4b49` (Vercel build READY): https://dungeon-404-21ygsew3o-degenrates.vercel.app · branch alias https://dungeon-404-git-feature-daily-workflow-polish-degenrates.vercel.app (deployment protection unchanged). **No migration, nothing hosted touched, no email sent, no environment variable changed, no new polling.** `staging` and `main` untouched.
- **Three navigation layers.**
  - **Top toolbar** (`shell.tsx`, `teacherToolbar` in `groups.ts`): exactly four shortcuts (Timers · Bell Work & Display · XP · East Time) on every teacher page.
    - One row on desktop. On iPad it is a full-width second row; icons are hidden below 640px.
    - The logo returns to Today’s Classroom.
    - East Time links never carry the CS class period.
  - **Left sidebar:** keeps the 7 groups and every destination. It collapses and expands with the panel button; the preference is stored in `localStorage['d404.sidebar']`. On iPad it stays the existing Menu drawer.
  - **Workspace tabs:** `WorkspaceTabs` / `ClassBar` / `WorkspaceHead` in `src/app/teacher/workspace-ui.tsx`.
- **Timers** (`/teacher/timer`):
  - Tabs: Classroom Timer · Projector. Reuses `MissionTimer` unchanged.
  - Timer state is server-stored per class, so navigating away never resets it (verified in the browser).
- **Bell Work & Display** (`/teacher/bell-display`), with tabs Today’s Lesson · Customize Display · Responses:
  - **Today’s Lesson:** the lesson suggested from the class’s own pacing plan (the shared `TodayLesson`: preview → publish → mark complete). Also shows the objective and agenda, a "Move or swap" link into the class pacing plan (existing previewed operations), Live CFU and Coming up.
  - **Customize Display:** the existing Lesson Library editor (`lessons/view.tsx`), scoped to the class. Templates stay unchanged unless "Save template changes" / "Save as new template" is chosen.
  - **Responses:** the existing live Bell Work & attendance view (`bell-work/view.tsx`).
  - 6th grade: Typing.com reminder only. No typing tracking, written Bell Work or 6th-grade Bell Work grading.
- **XP** (`/teacher/xp`), with tabs Weekly Upload · Classes · Seating Chart:
  - The tabs reuse `XpImportView`, `ClassroomDeck` (search, awards/deductions, bulk, history) and `SeatingView`.
  - The Seating Chart tab has two modes: "Award or deduct XP" and "Project help" (3 free, then 1 point each; undo). Picking a project keeps you in the XP workspace.
  - The old routes (`/teacher/seating`, `/teacher/xp-import`, `/teacher/help`) still work and stay in the sidebar.
- **East Time** (`/teacher/east-time`), with tabs Today · History · Manage:
  - **Today:** "What students accomplished" glance table plus full responses.
  - **History:** new name search and subject filter (`et.teamHistory` `q`/`subject`, validated).
  - **Manage:** sections Roster / Core teachers & accounts / Team settings / Email settings. Old `?tab=roster|teachers|settings` links redirect to the matching section.
  - Team selection is independent of the CS class period.
- **Class context:** the remembered period (`?c` + `d404_class` cookie) carries Bell Work & Display → XP → Seating Chart. Every workspace shows the selected classroom in a highlighted bar.
- **Fix A · Gemini:**
  - Primary destination is now `/teacher/grading/gemini`: the school’s nine-column CSV for 7th/8th, which defaults to the current school week.
  - The pseudonymous Excel workflow (`/teacher/grading/export`) is labelled "Advanced alternative" and stays in the sidebar.
  - Local Canvas mapping is unchanged. 6th-grade Typing.com grading stays outside Dungeon 404.
- **Fix B · pacing onboarding:**
  - `pacingSetup(q, user, classes)` now returns planned/total/missing classes and is `complete` only when **every** class period has a plan.
  - The onboarding card shows "X of Y class periods configured · N still need a pacing plan" with a link per class.
  - Planned classes show a slim reminder on Today’s Classroom until all classes are done.
  - The real workbook was **not** imported anywhere.
- **Tests: 255/255** (was 252). Additions:
  - toolbar, tabs and routes;
  - multi-class onboarding with the fictional fixture: one plan ≠ complete; complete only after all;
  - East Time search/subject filters;
  - reminder/Gemini-default checks.
  - Navigation assertions were updated for the moved items.
- **Checks:**
  - `tsc --noEmit`: clean.
  - `next build`: passes with the existing build cache. A clean `.next` build fails in this container only because its proxy alters Google Fonts responses (same on the unchanged baseline commit). The Vercel build is the authority.
- **Browser walkthrough:** desktop 1366×900 + iPad gen 7 portrait and landscape, **127/127**, no page errors, no horizontal scrolling. It used a fictional fixture workbook (dates shifted to this week) on a copy of the local demo database, which was restored afterwards. Covered:
  - import → onboarding 0/3 → 1/3 → 2/3 → done;
  - the four toolbar workspaces;
  - sidebar collapse/expand persisting after reload;
  - class kept across workspaces;
  - lesson preview + publish; customize; responses;
  - timer running after navigating away;
  - fictional XP CSV upload + post;
  - XP award/deduct from Classes; seating XP + undo; project help + undo;
  - East Time Today / History filters / Manage sections;
  - advanced settings via the sidebar;
  - Gemini CSV 7th + 8th (nine headers).
  - Screenshots: `docs/daily-workflow-polish/`.
- **Outstanding limitations:**
  - The sidebar drawer on iPad is the earlier Menu drawer (no persistent collapse needed there).
  - Customize Display uses the existing Lesson Library editor as-is (not redesigned).
  - East Time Manage still holds the full existing forms.
  - Mission Timer and Bell Work keep their existing polling intervals.

## Simplified Teacher Experience (`feature/simplified-teacher-experience`, preview only)

From `feature/east-time` @ `261bef7`. Hosted: all three activation phases complete (17 migrations, teacher-run); **no migration in this sprint**, nothing hosted touched, email sending still off.
- **Navigation** (`src/components/navigation/groups.ts`): six workspaces — Today’s Classroom (landing), My Classes, Curriculum & Pacing, Grading & Reports, East Time, Dungeon Management — plus a smaller **Settings & Administration**. Only the current workspace is expanded. Each workspace has a hub (`/teacher/workspace/{classes,curriculum,grading,dungeon,admin}`): the 3 most-used tools as large links, the rest as a short described list. Every previous destination is still listed (test enforces it); added Local Canvas Mapping and the Pacing Dashboard to the menu; removed only the old "Classroom Display Tools · Planned" placeholder.
- **Today’s Classroom** (`today-classroom.tsx`): date and week, prominent class-period tabs, one action row (Preview classroom display, Open seating chart, Start timer, Launch CFU, Attendance), lesson card now shows the objective (publish and Mark complete stay in the lesson card), "Coming up" list from the class’s own plan, Typing.com panel for 6th grade, Mission Timer, phase; Quick XP, project help, objectives, Broadcast and quiet mode under "More classroom tools". The old class overview/metrics/shortcuts are kept, collapsed, at the bottom.
- **Pacing onboarding** (`pacing-onboarding.tsx`, `src/lib/curriculum/setup.ts`, read-only): "Upload your pacing guide to get started" → upload → review → apply grades → class pacing plans → Today’s Classroom; shown on Today’s Classroom and the Curriculum & Pacing hub until set up. The real workbook has **not** been imported anywhere hosted.
- **East Time** (`teacher/east-time/page.tsx`): five tabs (Today / Roster / Teachers / History / Settings); "Create your first team" when none exists; email connection, district approval, key and notification history are collapsed in Settings, never on Today. New: History tab with date range + student + progress filters (`et.teamHistory`, staff-scoped), and "New access code" for East Time-only students (`et.resetMemberCode`, signs them out; CS students stay in Student Accounts). Shared report view `src/app/east-time/report.tsx`.
- Tests: 252/252 (navigation structure + route existence, East Time history/reset/authorization, pacing onboarding). Browser walkthrough desktop 1366×900 + iPad gen 7 portrait/landscape: 119/119, no page errors, no horizontal scrolling. Screenshots: `docs/simplified-teacher-experience/`.
- Not exercised in the browser: publishing a paced lesson (the local demo database has no applied pacing guide; the publish path is unchanged and covered by the curriculum tests).

## East Time Team Portal (`feature/east-time`, preview only)

From `feature/gemini-csv-integration` @ `34055c0`. Full guide: `docs/EAST_TIME.md`; Apps Script: `apps-script/EastTimeMailer.gs`.
- Teams with four core teachers assigned at the team level; instructional weekdays, holidays/cancelled days, report deadline, email time, copy-to-me.
- New restricted role `team_teacher`: individual accounts, temporary password + forced change, disable/reset; read-only portal limited to assigned teams (server-checked everywhere; redirected away from all staff pages and APIs).
- Students: East Time-only accounts (no classroom/character) sign in with a sign-in name and land on the form; CS students switch workspaces. Seven-question form, review step, one final report per instructional date, server timestamp.
- Daily notification: one per team per day, counts + sign-in link only, via the teacher's own Apps Script MailApp (daily trigger, signed HMAC requests, nonce replay protection, approved domain only, pending/claimed/sent/failed/uncertain, retry only confirmed failures). **Off** until district approval + configuration; demo accounts can only Simulate.
- **Migration 014** (`014_east_time.sql`, additive; widens the `app_users.role` check). Not part of Phase 2; not applied anywhere hosted. Rehearsed on PGlite and PostgreSQL 16 (fresh and upgrade from the current level; existing data unchanged).
- **Retention:** `students:retention` now finds East Time-only accounts by internal ID; preview counts and deletes their reports and memberships (also for dual-enrolled students, who previously hit the foreign-key refusal). Tombstones as before.
- **Production conversion verified with 013 + 014** (`tests/production-minimization.test.ts`): refused while 014 is pending; afterwards the database is minimized, all East Time data is gone, mail is off with a rotated key, no team teacher accounts remain; a fresh production database applies both and is minimized.
- **Phase 3 activation** (`scripts/activate.sh phase3 prepare|migrate`, pinned `b38c650`, 17 files by SHA-256, confirmation `ACTIVATE 013 014 jlcadmjgqupqjjjfajma`) with verified backup, restore check, local rehearsal, rollback rehearsal (`db/ops/rollback-013-014.sql`) and post-migration checks. Mac procedure: `docs/ACTIVATION_PHASE3.md`. Rehearsal `scripts/rehearse-phase3.sh`: 23/23 (on PostgreSQL 16 here via the local-only `D404_REHEARSAL_PG16=1`; the Mac needs 17). Phase 2 is untouched: still `576a381`, 011 + 012 only.
- Remaining by decision: East Time is not in the Quarterly Setup rollover (teams are managed by hand each quarter).

## School Gemini CSV + identity minimization (`feature/gemini-csv-integration`, preview only)

From ChatGPT Work's `48f6357` (which kept 49d2fbb). Claude kept ChatGPT's formatter, button and 8 tests and finished Part 1:
- **CSV**: 7th/8th only (6th = Typing.com, outside Dungeon 404); any configured periods; week or date range; latest revision; make-up On Time/Late from the revision's own deadline; collision 409; demo staff cannot export real students.
- **Migration 013** (`013_student_identity_minimization.sql`, additive, **not applied anywhere hosted**): `students.first_name`, `students.last_initial`, `identity_policy`. New databases are minimized; old tests opt into legacy mode via `legacyIdentity(db)`. Phase 2 is still exactly 011 + 012. 013 needs its own approval; conversion refuses while it is pending.
- **Minimized intake**: roster template `first_name,last_initial,grade,period,dungeon_id`, prohibited columns refused before storage, matching by Dungeon 404 ID only, no contacts written; legacy Canvas export disabled.
- **Local Canvas mapping** `/teacher/grading/canvas-mapping`: browser-only, mapping JSON on the teacher's device, Gemini Markdown paste, approve each grade, Canvas CSV with Points Possible 10.
- **Deletion CLI** accepts internal IDs.
- Destructive cleanup of legacy identity data is documented for review in `docs/SCHOOL_GEMINI_CSV_PLAN.md` and **not built**.

## Branches
| Branch | Purpose |
|---|---|
| `main` | Deployed to production (`dungeon-404.vercel.app`). Fast-forwarded to the verified `feature/backend-stability` in Sprint 3 finalization (teacher-approved). Do not merge into it without the teacher's approval. |
| `staging` | **At `096ced2`** (Sprint 19, fast-forwarded with the teacher's approval, 15 Dec 2026). **Permanent testing address** `https://dungeon-404-staging.vercel.app` (Vercel project domain assigned to this branch, Preview scope: demo database, `DEMO_MODE=true`, `AUTO_MIGRATE=false`, `noindex`). Moves forward only by fast-forwarding to a reviewed `feature/launch-candidate` commit. Never merged into `main`. |
| `feature/pacing-display-readiness` | Grade-based classroom display (tabs, day dropdown, arrows, five fixed sections, top three), today-only vs permanent lesson edits, edit-preserving re-imports, grade-wide publish with per-period Bell Work. From `feature/classroom-practicality` @ `8e68527`. No migration. Preview only. |
| `feature/classroom-practicality` | Grade-first selector, OASIS-style Customize Display, end-at-time timer, CFU shortcut, master sound control, school-day control, mobile compaction. From `feature/daily-workflow-polish` @ `8289e16`. No migration. Preview only. |
| `feature/daily-workflow-polish` | Four-shortcut toolbar, collapsible sidebar, tabbed Timers / Bell Work & Display / XP / East Time workspaces, Gemini CSV primary, multi-class pacing onboarding. From `feature/simplified-teacher-experience` @ `21a0616`. No migration. Preview only. |
| `feature/simplified-teacher-experience` | Teacher navigation regrouped into six workspaces + Settings & Administration, simplified Today’s Classroom, pacing onboarding, East Time tabs. From `feature/east-time` @ `261bef7`. No migration. Preview only. |
| `feature/east-time` | East Time Team Portal (form, read-only team portal, Apps Script notifications), migration 014 (additive, not applied). From `feature/gemini-csv-integration`. Preview only. |
| `feature/gemini-csv-integration` | Weekly school-Gemini CSV (7th/8th), migration 013 (structured names, additive, not applied), minimized intake, local Canvas mapping. From ChatGPT's `48f6357`. Preview only. |
| `feature/final-launch-readiness` | Final launch safety review, from `feature/character-customization` @ `49a5975`. Backup helper, student-deletion procedure, capacity update, final acceptance §19. Preview only, not merged. No migration. |
| `feature/character-customization` | Boy / girl character appearance, from `881af6b`. Preview only, not merged. No migration. |
| `feature/classroom-readiness` | Sprint 19, from `6f27475`: two-phase activation (Phase 1 applied by the teacher 15 Dec 2026), reconciliation, Today's Classroom, projector; then the zero-cost production-readiness work. `staging` = `096ced2`. Not merged. |
| `feature/curriculum-engine` | Sprint 18, The Quarterly Curriculum Engine, from `181190b`. **`staging` fast-forwarded to `576a381`** (teacher-approved, 15 Dec 2026). Not merged into `main`. Adds migrations 011 and 012 (not applied anywhere hosted). |
| `feature/launch-candidate` | Sprint 16, The Launch Candidate: reliability, defects, security and deployment readiness on top of `feature/convergence` @ `0c7641c`. Feature freeze. Preview only, not merged. **Integration point for new work.** |
| `feature/convergence` | The Convergence: `feature/crawler-intake` (Claude, Sprints 5–13) + `feature/intelligent-classroom` (ChatGPT Work, Sprint 11 A–C) in one application, then the remaining Bell Work operations, grading, exports and reports. Preview only, not merged. |
| `feature/crawler-intake` | Sprint 13: roster import, Quarterly Setup Wizard, student management, student orientation, security audit, migration rehearsal, launch readiness. Preview only, not merged. Based on `feature/hall-of-legends` @ `29c2b4d`. |
| `feature/aaa-visual-experience` | Sprint 7: H.A.L.L. mascot and dialogue, artwork manifest, world map, loot and achievement presentation, homepage refinement. Preview only, not merged. Based on the verified Sprint 6 commit `86ad2c24fa565a4fb6cb931688fc08cdabd4ffc3`. |
| `feature/cinematic-crawler` | Sprint 6: OASIS-branded three-world presentation, cinematic crawler home, premium landing, H.A.L.L. visuals, shared-device privacy. Preview only, not merged. Based on `feature/hall-monitor-experience` at `c23b89ce9a728e3ba1e57bcbfe2f6271e88a7762`. |
| `feature/hall-monitor-experience` | H.A.L.L. Monitor upgrade (voice, queue, reveals, controls). Preview only, not merged. Based on `feature/professional-navigation` at `3bb9b8c59ec45775308a8474673435b14f6e863d`. |
| `feature/professional-navigation` | Sprint 4 interface foundation and navigation. Preview only. Based on `bfc6ff41846128600dbcdb4a8356a8b4d7911488`. |
| `feature/recovered-crawler-art` | ChatGPT Work's painted-art integration (4 commits). Preserved unchanged. |
| `feature/backend-stability` | Built on top of the art branch: backend stability → feature-parity audit → CFU → Sprint 3 (Broadcast Room, weekly XP import). Identical to `main` after finalization. Every push gets a Vercel *preview* deployment. |

---

## Final launch safety review (`feature/final-launch-readiness`, preview only)

Branched from `feature/character-customization` @ `49a5975`. Not merged.

**Unchanged:** staging (`096ced2`), production (`bfc6ff4`), environment variables, and the hosted database. The only hosted access was one read-only transaction confirming the public schema has no policies, extensions, triggers or functions (PostgreSQL 17.12). **No migration** was added. Phase 2 (011 + 012) still runs exactly as in ACTIVATION.md, from `~/dungeon404-activate` (`feature/classroom-readiness`). `scripts/activate.sh`, `scripts/hosted-upgrade.sh` and every migration file are untouched.

**1. Backup and recovery: `scripts/d404-backup.sh`** (bash 3.2, Mac). Commands: `backup <label>`, `verify`, `list`, `cleanup`.
- Stops on any unexpected error and keeps nothing (`set -Eeuo pipefail`, ERR/EXIT traps, `pg_restore --exit-on-error`).
- Verifies **contents**: per table, row count plus an MD5 of every row's text, under normalized settings. Production is fingerprinted before and after the dump.
- The decrypted dump and the throwaway database live **inside the encrypted image**. On a Mac it refuses a non-encrypted volume. The passphrase must be `chmod 600`.
- Production isolation: the throwaway cluster has `listen_addresses=''` and a socket in the image. All `PG*`/`DATABASE_URL` variables are removed for local commands, and the data directory is checked.
- Each backup writes a receipt, `.verified.json`, recording: sha256, fingerprint hash, target `supabase:<ref>`, tables, rows, `predates_deletions`.
- `scripts/rehearse-backup.sh` (fictional data, local PG17): **42/42**.
- docs/BACKUP_AND_RECOVERY.md was rewritten around the helper: secure-cleanup rules, restore with the mandatory deletion reapply, and §6 now points to the retention procedure.

**2. Student-data retention: `src/lib/retention.ts` + `scripts/student-records.ts`** (`npm run students:retention -- target|preview|delete|reapply|ledger-check`).
- Administrator only: an active, non-demo admin account. Demo admins are allowed only with `D404_REHEARSAL=1`.
- Preview is read-only. `delete` requires a `CONFIRM` phrase bound to a hash of the plan, and a verified-backup receipt that is under 24 h old and of the same database.
- One transaction under advisory lock 404077. Deletes every `student_id` row, then sessions, the student and the account. Redacts mentions in every text and JSON column: seats nulled, list entries dropped, names, IDs and crawler names replaced with `[deleted student]`.
- **Tombstones** (salted SHA-256 of the school ID) are kept in `app_secrets` as `tombstone:student:*`. Reasons: `normalizeConfig` would drop them from settings, and app_secrets avoids a migration. `rotateAppSecrets` skips them.
- `buildPlan` in the roster import refuses a tombstoned ID.
- Ledger in the vault: `deletions/*.json` plus `tombstones.txt`, with no names. `ledger-check` exits with status 3 if a restored database contains deleted students; `reapply` removes them again.
- docs/STUDENT_DATA_RETENTION.md covers the procedure, what is deleted and redacted, and the **retention values needing district approval** (§6).

**3. Capacity (docs/FREE_TIER_CAPACITY.md §0).**
- Actual whole-account usage over 30 days, all projects: 63K invocations, 1 h 12 m Active CPU, 80K CDN requests, 3.09 GB function storage, 564 MB transfer.
- These are kept separate from the Dungeon 404 projection, and both are combined in §0.3.
- Measured locally on a production build: feed poll 5.5 ms CPU, Bell Work 6.3 ms, checkpoint 10.2 ms, `/crawler` 35 ms, cold start about 1.4 s.
- **Active CPU is the likely binding limit:** combined about 3.7–4.2 h of 4 h. The levers lengthen refresh intervals and remove no feature. The largest item is the projector `router.refresh` every 8 s.
- Function storage: delete old previews, which also strengthens preview isolation.

**4. Acceptance.** CLASSROOM_ACCEPTANCE_TEST.md §19 covers:
- 19A boy/girl selection and changes;
- 19B free-tier performance;
- 19C backup and recovery;
- 19D production initialization and conversion;
- 19E historical preview database isolation;
- 19F physical iPads.

LAUNCH_READINESS.md and PRODUCTION_DATABASE_PLAN.md §10–11 are updated.

**Verification.**
- 213/213 tests: 208 plus 5 in `tests/student-deletion.test.ts`. They cover preview immutability, refusals, deletion and redaction with unrelated rows unchanged, the import block, restore detection and reapply, and rotation keeping tombstones.
- TypeScript clean; `next build` OK; backup and deletion rehearsal 42/42.

**Remaining blockers before real students** (none is code):
- Phase 2 tonight.
- Acceptance §18 (approval) and §19 on real devices.
- Conversion approval and the steps in PRODUCTION_DATABASE_PLAN §5.
- District approval of the student-data workflows and the retention values.
- IT allow-listing.
- Vercel's written Hobby answer.
- Week-1 Active CPU measurement.

---

## Character customization (`feature/character-customization`, preview only)

Branched from `881af6b` (Sprint 19 finalization). Not merged. Staging (`096ced2`) and production (`bfc6ff4`) are unchanged. **No migration. No hosted change. No environment-variable change.**

**What students see.**
- New Crawler Orientation, step 3 "Your look": a Boy / Girl choice with two static previews. Nothing is preselected, and orientation can still be skipped.
- The Character page has an "Appearance" panel at the top. It works at any level, including before races unlock, and changes are unlimited, free and have no cooldown.

**How it is stored.**
- `students.prefs.avatarAppearance` = `'boy' | 'girl'` (absent = not chosen). This uses the existing `prefs jsonb` column, so **no migration is needed**. Phase 2 still applies only 011 and 012.
- It is an avatar art preference. Nothing infers it from names or rosters, and seed, roster import and student creation never set it.

**Server side.**
- `chooseAppearance` (`src/lib/intake/onboarding.ts`) accepts only the two values and writes only `prefs`.
- `chooseAppearanceAction` (`src/app/actions/onboarding.ts`) is student-only, takes the id from the session, and is rate-limited.

**Fairness.**
- Game, loot, content, grading, XP-import, season and recognition code never reads the appearance; a test enforces this.
- Both appearances get identical race and class availability, identity rules and progression.

**Art.**
- `src/lib/art/appearance.ts` holds the vector recruit portraits for both appearances.
- `crawlerPortraitPath` and `APPEARANCE_PAINTED` in `src/lib/art/painted.ts` resolve the portrait. Fallback order: appearance race art → existing shared race art → recruit art → vector.
- `Avatar`, `Portrait` and `ContentArt` take an optional `appearance`. They are used on the dashboard hero, top bar, identity card, inventory, character select, and the teacher roster and student page.
- The manifest adds 62 "Appearance portraits" slots with prompts for ChatGPT Work. See ART_MANIFEST.md.

**Free tier.**
- No new polling.
- Previews are inline SVG; premium files would be static CDN assets.
- One server action and one refresh per change.
- Storage is about 25 bytes per student.

**Verification.**
- 208/208 tests: the 200 existing plus 8 in `tests/character-appearance.test.ts`. They cover orientation, both appearances, later changes, rejected values and authorization, race and class parity, unchanged XP, items, keycards and achievements, fallbacks, and the manifest.
- TypeScript clean; `next build` OK.
- Browser runs on a local production build, desktop 1440×900 and iPad (gen 7): 22/22 checks. Screenshots are in `docs/character-customization/`.

---

## Sprint 19 finalization · Zero-cost production readiness (`feature/classroom-readiness`)

**Budget rule: $0 recurring.** Nothing was upgraded, purchased, created or enabled. No account was created. No hosted migration, conversion or environment-variable change was made. `main` and production remain `bfc6ff4`.

**Staging.**
- `staging` was fast-forwarded `576a381..096ced2`: a true fast-forward, no force, with the teacher's approval.
- The Vercel deployment is READY at `dungeon-404-staging.vercel.app`.
- `/api/health` reports connected with 13 migrations.
- Signed-out `/teacher/today` redirects to `/`.

**Hosting decision** (docs/PRODUCTION_DATABASE_PLAN.md):
- **Option A:** the existing free Supabase project becomes production.
- **Option C:** previews and staging run with *no* database; development uses local PostgreSQL 17.
- Option B (Neon, for fictional staging) is optional and needs approval before any account is made.
- Vercel Hobby is for non-commercial personal use. Ask Vercel Support in writing whether teacher-funded classroom use qualifies; free alternatives are listed in the plan.

**New tools.**

`src/lib/production.ts` and `scripts/production-db.ts` add `npm run prod:check | prod:plan | prod:init | prod:convert`:
- A production marker is stored as a comment on `settings`. It survives `TRUNCATE` and dump/restore.
- Demonstration seeding and wiping refuse any marked database, and any database with a real account.
- `init` works on an empty database only. It runs all 15 migrations and creates settings and the content library, the admin and the teacher (temporary passwords, password change on first sign-in). It hardens RLS and Data API grants and rotates app secrets.
- `convert` (Option A):
  - needs `DEMO_MODE=false`, no `AUTO_MIGRATE`, and `CONFIRM="CONVERT <name>"`;
  - **refuses while any migration is pending** (Phase 2 first) and refuses any database holding a real account;
  - removes all fictional records, then runs `init`.
- OASIS's database is refused outright.

**Previews without a database.** On Vercel with no `DATABASE_URL`, pages show "Database not connected" and `/api/health` returns 503. Nothing ever falls back to another database.

**Polling, for free-tier capacity** (docs/FREE_TIER_CAPACITY.md):
- A shared `usePoll` hook pauses in hidden tabs and refreshes immediately on return.
- The student feed is 15 s, or 5 s during a CFU phase until the checkpoint appears.
- Bell Work polls at its next deadline boundary instead of every few seconds.
- Measured: student 5 requests/min (0 when hidden), teacher 7/min, projector 7/min.
- Estimated about 0.4–1.2M function invocations/month for 150 students, versus about 4.5M before. That is near the Hobby 1M limit, so monitor every Friday.

**Backups** (docs/BACKUP_AND_RECOVERY.md): encrypted `pg_dump` on the Mac with PostgreSQL 17, verified by a test restore, on a schedule (weekly, pre-release, quarter-end, holiday). It covers paused-project recovery and the retention rules.

**Verification.**
- 200/200 tests; TypeScript clean; `next build` OK.
- **PG17 production rehearsal 35/35** (`scripts/rehearse-production.sh`):
  - encrypted backup and verified restore;
  - conversion and every refusal;
  - empty init;
  - a restored production dump stays protected.

**Hosted read-only check (15 Dec 2026):**
- 18 MB, 13 migrations;
- 77 accounts, all demo, 0 real;
- no production marker.

**Next steps, all the teacher's:**
1. Phase 2.
2. Hosted acceptance §18, with its own approval.
3. The Vercel Support question.
4. The Option A conversion, with approval, a verified backup, and the steps in the plan §5.

## Sprint 19 · Classroom readiness (`feature/classroom-readiness`, preview only)

Built from `6f27475`. Not merged; staging not advanced (`576a381`); production unchanged (`bfc6ff4`).

**Hosted database: Phase 1 complete (15 Dec 2026, by the teacher).**
- The teacher ran `activate.sh phase1 prepare` and `phase1 migrate` on their Mac. They reported:
  - backup and restore verified;
  - 9 migrations applied, 13 recorded, 29 new tables;
  - RLS on, 0 Data API grants;
  - 75/75 enrollment backfill;
  - records and sign-ins unchanged;
  - a repeat run applies nothing;
  - `AUTO_MIGRATE` unchanged; no content sync.
- Claude re-checked read-only (one read-only transaction plus the security advisor):
  - exactly 001–010, 050, 060, 070;
  - 68 tables, all RLS; 0 anon/authenticated grants;
  - 75 students / 75 with enrollment history / 77 accounts / 3 classrooms;
  - Phase 2 tables absent;
  - advisor: only "RLS enabled, no policy".
- **Phase 2 (011 + 012) is ready and awaits approval.**

| Milestone | Commit | What |
|---|---|---|
| Activation helper | `8eea58d` and earlier | `scripts/activate.sh` two-phase activation; Phase 1 runs `181190b`'s unchanged `hosted-upgrade.sh`; Phase 2 runs from `576a381` with SHA-256-pinned 011/012; `db/ops/rollback-curriculum-011-012.sql` |
| A · rehearsal gap closed | `7d16094`, `c4e7db5` | Fictional classroom fixture before Phase 2 (`scripts/activation-fixture.ts`, using the app's own functions): published curriculum lesson and Bell Work; on-time, late and revised answers; attendance; approved daily ×3 and weekly grades; XP +25/−5; a transfer. Per-table **content** fingerprint (md5 of every row) instead of counts. A content-only Bell Work edit is caught. History identical after Phase 2 and after rollback. **26/26 on PG17**, re-run from a fresh GitHub clone of `b2e5763`. Mac instructions: clone into `~/dungeon404-activate`, update with `git pull --ff-only`. |
| B · curriculum reconciliation | `115b61c` | Revised workbook → change summary (new, updated and retired lessons; Bell Work; durations; locations; capacity) → per-class proposals with checkboxes → preview → "Confirm: apply N changes to <class> only". Completed, published, frozen entries, responses, grades and deadlines are never changed. Idempotent; stale selections refused. `/teacher/curriculum/reconcile`. |
| C · Today's Classroom + seating | `552ab71` | `/teacher` (also `/teacher/today`) opens on **Today's Classroom** for the remembered period: workflow steps; shared `TodayLesson` card (preview → publish display + Bell Work → mark complete with date preview, also used by Class Pacing); previous/next; live Bell Work counts and attendance; classroom phase; Mission Timer; quiet mode; tools. Seating chart student tools: XP, today's Bell Work, attendance, project help (3 free, then 1-point private deduction; exempt; undo), student info. |
| D · projector + transitions | `b2e5763` | `/display/lesson` follows the teacher's phase (Before class … Cleanup). It shows a large Bell Work question or Typing.com, a server-time countdown (waiting / open / late window / closed), the objective, Success Looks Like, the plan, reminders and the location. It also has the Mission Timer, an OASIS-style clock, text size and full screen. Long text steps down in size; public fields only. Phases are stored as audited events, so no new migration. |
| E/F · docs and verification | this commit | Hosted acceptance plan with an R/M split and a separate approval request (CLASSROOM_ACCEPTANCE_TEST.md §18); `docs/PRODUCTION_DATABASE_PLAN.md`; final launch checklist (LAUNCH_READINESS.md); district/IT status; Jan 5, 2027 target. |

**Verification (this branch):**
- 192/192 tests (188 earlier + reconcile ×2 + classroom phase + Bell Work clock);
- `tsc` clean; production build OK;
- PG17 activation rehearsal 26/26;
- Playwright (local Postgres, fictional data):
  - Today's Classroom publish → monitor → phase, and seating actions;
  - period memory;
  - iPad Pro 11 emulation (no horizontal overflow);
  - projector 1920×1080 in every phase for 8th and 6th, including long content (no overflow, no private text).
- Screenshots are kept outside the repository.

**No new migrations.** 011/012 and every approved file are unchanged. `AUTO_MIGRATE=false`. The scheduler is inactive. The 6 Bell Work achievements are still unpublished at 0 XP.

**Known limitations:**
- Classroom phase and Bell Work counts refresh by polling: the projector every 5 s, Today's Classroom every 20 s.
- The phase resets to "Before class" each school day.
- Help deductions remain suggestions for Canvas.
- Not tested on physical devices.
- The Mac activation steps were reviewed for bash 3.2 / BSD tools but not run on a Mac by Claude. The teacher's successful Phase 1 run is the evidence.

## Sprint 18 — The Quarterly Curriculum Engine (`feature/curriculum-engine`, preview only)

Built from `181190b`. With the teacher's approval, `staging` was fast-forwarded from `181190b` to `576a381`, so `dungeon-404-staging.vercel.app` now serves Sprint 18. `main` and production are untouched. Staging uses the demo database, which only has migrations 001–004, so the curriculum and timer pages show the "migration requires approval" notice until activation. **Read CURRICULUM_WORKFLOW.md first.**

| Milestone | Commit | What |
|---|---|---|
| A+B | `8a58347` | Safe read-only XLSX reader; workbook validation and review; stable curriculum IDs; reviewed re-import; receipts and audit; original file kept |
| C+D | `85e0690` | Separate pacing plan for each class (complete, repeat, postpone, skip, insert, move, to-flex, closure, all previewed first); Publish Display + Bell Work from the plan; opening types; location |
| E | `a8e00b1` | Quarterly Pacing Dashboard; Boss checkpoint alignment preview; links to CFU and resources reviewed by the teacher |
| F | `463fa59` | Mission Timer (`/teacher/timer`, `/display/timer`), migration 012 |
| G | this commit | Activation rehearsal scenario, docs |

**Real workbook: verified (follow-up commit).** The teacher uploaded `Computer_Science_Pacing_Guide_Final.xlsx` after the sprint. The workbook is not committed, because the repository is public.
- The first attempt failed. The file uses prefixed XML, "Day N" text, "N/A —" openings, a column-based days-off list, and open-date flex days.
- All of those are fixed and covered by `tests/curriculum-real-format.test.ts`, which uses fictional content.
- Real results:
  - 6th 43, 7th 38, 8th 40; 121 numbered; 44 instructional days; 123 items.
  - 7th: 35 written, 3 no-response, optional wrap-up (suggested for Mar 3), LGI on Feb 12 and Feb 16.
  - Open flex days: 7th 6, 8th 4.
  - 0 warnings.
- Browser flow on the real file: 12/12 steps, 0 errors (screenshots kept outside the repository).
- Details are in CURRICULUM_WORKFLOW.md §1.

The teacher should upload the real file and compare.

**Migrations.**
- New, additive: `011_curriculum_engine.sql` (7 tables) and `012_mission_timer.sql` (1 table). Both have RLS on and Data API grants revoked.
- **Not applied to any hosted database.**
- The nine Sprint 17 files and `scripts/hosted-upgrade.sh` are byte-identical to `181190b`. That script refuses this branch on purpose. Run the Sprint 17 upgrade from commit **`181190b`**. `staging` now contains 011 and 012, so the script refuses it. then the separately approved 011/012 activation (CURRICULUM_WORKFLOW.md §6).
- Next free migration numbers: **013** and **071**.

**Verification.**
- Tests: full suite (PGlite) **188/188 pass** (after the real-workbook follow-up): the original 176, plus 10 new for curriculum import, pacing, Boss alignment and the Mission Timer. The navigation test now expects Mission Timer to be a working route.
- tsc: OK. `next build`: OK.
- `scripts/rehearse-migrations.ts` on local PostgreSQL 16: **6/6 PASS**, including the new `curriculum_activation` scenario. It starts from the Sprint 17 state with Bell Work history and applies only 011+012; records, the Bell Work checksum and the published snapshot are unchanged.
- Browser: `scripts/curriculum-e2e.cjs` on a local production build in Chromium, **12/12 steps PASS, 0 console errors**. Screenshots are in `docs/curriculum-engine/`.
- iPad checks used Playwright *iPad Pro 11* emulation, **not a physical device**.

**Preview.** https://dungeon-404-git-feature-curriculum-engine-degenrates.vercel.app (READY at `463fa59`). It uses the hosted demo database (001–004), so the curriculum and timer pages there show the "migration requires approval" notice. A full demonstration needs the approved activation, or a local run.

**Known limitations.**
- Re-import does not add new items to existing class plans. *(Fixed in Sprint 19: Update class plans / reconciliation.)*
- 6th-grade bell times have not been provided.
- The Boss alignment is a preview only; no progression policy changed.

Unchanged: Bell Work achievements are unpublished (0 XP), the scheduler is disabled, no environment variable or protection setting changed, the repository stays public, and no OASIS or Miller code was touched.

---

## Sprint 17 — Activation and hosted acceptance (in progress)

Approved by the teacher: the nine migrations on the demo project `jlcadmjgqupqjjjfajma`, conditional on a verified backup and restore; and a free permanent staging address.

| Step | State |
|---|---|
| Remote branch verified | `feature/launch-candidate` was at `83c7172`; all nine migration hashes match the approval |
| Hosted pre-check (read-only) | 001–004 only · 77 accounts, **all `is_demo`**, 0 non-demo staff · 0 new tables or columns · RLS on, 0 Data API grants · Postgres 17.12 · no active queries |
| Backup / restore / rehearsal | **Waiting for the teacher.** The database password stays on the teacher's computer, so the backup runs there: `bash scripts/hosted-upgrade.sh prepare` (commit `0b2d1d5`). Script tested end to end on PostgreSQL 17.12 against a 001–004 stand-in |
| Hosted migration | Not applied. Runs only after `prepare` passes: `bash scripts/hosted-upgrade.sh migrate` |
| Content sync (`db:content`) | **Needs separate approval.** It would add the 6 Bell Work achievements (`ach-bell-*`) in *review* status, with 0 XP and no reward; nothing else is missing (hosted 367 vs 373) |
| Staging | `staging` branch created; `dungeon-404-staging.vercel.app` added and assigned to it (free `vercel.app` name; no DNS, no purchase). Deployment READY at `0b2d1d5`; `/api/health` ok; `X-Robots-Tag: noindex, nofollow`. Whether it asks school devices for a Vercel login must be checked in a private window (Claude's fetch tool bypasses protection). Protection unchanged |
| Repository privacy | **Not changed. Stopped to report a likely deployment consequence** (see LAUNCH_READINESS §1) |
| Hosted acceptance tests | Waiting for the migration |

**Repository privacy: why it was not changed.** Every commit Claude pushes is authored as `Dungeon 404 Builder <noreply@anthropic.com>`. On a free (Hobby) Vercel account, deployments from a **private** repository are expected to be blocked unless the commit author is the account owner. Collaboration on private repositories is a paid-plan feature. So making the repository private would most likely stop the staging and preview builds the next time Claude pushes. This could not be confirmed in Vercel's documentation from this environment. Options:
1. Keep the repository public for the fictional demo, and make it private before real student work. Safe now, because the repo holds no secrets or student data.
2. Make it private, and have the teacher push or redeploy each change from their own account. This needs the teacher's own commits or a manual "Redeploy" in Vercel.
3. A paid Vercel plan. Excluded by the no-paid-services rule.

---

## Sprint 16 — The Launch Candidate (`feature/launch-candidate`)

Preview only. Not merged into `main`, no production deploy, **nothing written to the hosted database**, no production environment variable or deployment-protection change, external scheduler inactive, `AUTO_MIGRATE=false`. No OASIS, Miller Bell Work, Miller Derby or Miller Compass code was touched. Unrelated feature work was frozen.

| Milestone | Commit | What it does |
|---|---|---|
| Multilingual PDFs | `87cc22b` | Family-report PDFs embed subsets of bundled Noto fonts (OFL, `assets/fonts/`, 17 MB) through `fontkit` (MIT), with a per-character font fallback and a ToUnicode map. English, Spanish/accents, Traditional and Simplified Chinese, Korean, Greek, Cyrillic, math, emoji and code are kept. Long answers wrap and break across pages with "page i of n". Unsupported scripts (RTL, Devanagari…) print as `[U+XXXX]` with a visible note. **Nothing is silently replaced with "?"** |
| Unavailable states | `ff19179` | `scripts/legacy-schema-db.ts` and `tests/legacy_schema_browser.py`: a production build against a 001–004 database (the hosted state). 46 admin, 45 teacher and 23 student pages: no 5xx and no crashes; new features show "Unavailable · migration … requires approval" |
| Stale grades + Friday E2E | `837a2c0` | **Defect fixed:** a weekly grade approved before a student's revision stayed approved and could go to Canvas or a family report. Now the week is flagged *re-approve*, Canvas says `needs re-approval` and leaves the cell, reports say "Being re-reviewed", and weekly re-approval is refused until revised days are re-approved. `scripts/friday-e2e.cjs` runs the 11-step Friday workflow in a browser (docs/launch-candidate/FRIDAY_E2E_RESULTS.md) |
| Hosted upgrade runbook | `b138dc2` | docs/HOSTED_UPGRADE_RUNBOOK.md and `db/ops/` (read-only pre/post checks, last-resort rollback). Hosted state verified read-only. The runbook was dress-rehearsed end to end locally |
| Launch docs | final | `CLASSROOM_ACCEPTANCE_TEST.md`, docs/DEMO_SCENARIO.md, docs/IT_TECHNICAL_SUMMARY.md, docs/RELEASE_DOMAINS.md (stable testing address proposal), and updates to LAUNCH_READINESS, BELL_WORK_WORKFLOW, SECURITY_AUDIT, MIGRATION_REHEARSAL, FEATURE_PARITY, PARALLEL_INTEGRATION and the Convergence E2E notes |

**Verification** (fictional data, local databases only)
- **Tests:** 176/176 on PGlite and on local Postgres 16 (`TEST_DATABASE_URL`): the 168 from the Convergence plus 5 `pdf-unicode` and 3 `friday-grading`. `tsc --noEmit` is clean and `next build` succeeds.
- **Migration rehearsal:** `scripts/rehearse-migrations.ts` 5/5 PASS. The runbook dress rehearsal passed: pre-check → `pg_dump` → `pg_restore` → migrate (0.3 s) → post-check → `db:content` → rollback → re-migrate, with identical student/XP checksums.
- **Browser:** the Friday workflow (all steps, no browser errors) and the legacy-schema crawl (0 errors).
- **Hosted, read-only:** 001–004, Postgres 17.12, 77 accounts, all demo. RLS on everywhere, 0 Data API grants. The advisor shows INFO only.

**Defects fixed:**
- Multilingual text in PDFs became "?".
- Stale weekly grades could reach Canvas or family reports.
- Weekly approval was possible while a daily evaluation predated the student's latest revision (now refused).

Already correct, now covered by regression tests: Gemini bulk approval skips a suggestion for a response revised after the export. Duplicate, incomplete, malformed, wrong-batch and unauthorized results are rejected.

**Hosted migration approval request:** apply 005, 006, 007, 008, 009, 010, 050, 060 and 070 (hashes in the runbook §2) to the Dungeon 404 project, following the runbook (backup → restore check → `npm run db:migrate` from the teacher's terminal → post-check). **Waiting for explicit approval.**

**Remaining limitations**
- No physical iPad, Chromebook, Safari, projector or printer has been tested. See `CLASSROOM_ACCEPTANCE_TEST.md` (📱 items).
- PDF: right-to-left scripts and scripts without a bundled font print as codes. The fake bold for CJK is a stroke effect. The bundled fonts add 17 MB to the report function.
- Production and Preview probably share one database (S16-1), which is fine for the demo only. The repository is public (S16-2).
- The excused-day maximum can differ from a fixed Canvas point value (`points mismatch`; guidance in BELL_WORK_WORKFLOW.md).
- The stable testing address is only a proposal (docs/RELEASE_DOMAINS.md). The Mission Timer is still missing.
- The rehearsals ran on Postgres 16; hosted is 17.12.

---

## The Convergence — integration and classroom readiness (`feature/convergence`)

Preview only. Not merged into `main`, nothing applied to the hosted database, and no production environment variable changed. `AUTO_MIGRATE=false` throughout.

| Milestone | Commit | What it does |
|---|---|---|
| A Integrate | `bd0d889` | `feature/crawler-intake` @ `90d1f4e` + `feature/intelligent-classroom` @ `689d599`. One student identity, details at the bottom of this file |
| B Daily operations | `2050e08` | **Publish display + Bell Work** in one step from the reviewed draft. Late enrollment is a reviewed add to an open session, never silent |
| C Grading Center | `b2d0972` | Migration `010_bell_grading.sql`. Weekly policy (late, makeup and excused rules, stated explicitly), daily then weekly approval, flags, and a ledger. Nothing is published to an official gradebook automatically |
| D Gemini | `a8f3558` | Weekly workbook (`.xlsx`, written in-house, **no student names**: pseudonymous row keys), a copyable prompt, and a validated CSV import that stages suggestions for teacher approval. Requires district approval before real use; no AI API is called |
| E Canvas | `5f29087` | Upload the teacher's own Canvas gradebook export, choose a column, download the filled CSV. Only approved weekly grades, matched by Canvas ID or SIS ID. Unmatched rows and students without a grade are reported, never guessed. Nothing is sent to Canvas |
| F Reports | `3e92046` | Bell Work history on the student page. Family report as preview, print, PDF, CSV, or a zip for several students. Excludes private guidance and other students. Exports are audited |
| G Recognition | `48eff7c` | Six Bell Work achievements, created as **review drafts with 0 XP and no reward**, so nothing is awarded until an administrator publishes them. Awarded only from approved grading. No new XP bonuses; existing reward rules unchanged |
| H Security | `350f96b` | Migration `070_account_security.sql`. New and reset student codes are 6–10 digits and not trivially weak. Existing shorter codes **still work** and are listed for replacement on **Sign-in Security**. Teachers can clear lockouts (with a reason, audited). An administrator can recover a teacher account (temporary password, forced change). Studio approval and publishing are admin only. Report-only CSP |
| Rehearsal and docs | `fe38dc1` + final | Migration rehearsal including 010/070 and a Bell Work history backup and restore. `docs/RELEASE_DOMAINS.md`. E2E fixes and evidence |

**Final verification** (fictional data, local databases only)
- **Tests:** 168/168 on PGlite, and 168/168 with `TEST_DATABASE_URL` on local Postgres 16. The shared 105-test baseline is counted once. `tsc --noEmit` is clean and `next build` succeeds.
- **Rehearsal** (`scripts/rehearse-migrations.ts`, real Postgres): PASS for fresh (13 migrations), staged upgrade 006→009→010→050→060→070, injected failure with rollback, Bell Work history with `pg_dump`/`pg_restore`, and concurrent start.
- **Browser** (`tests/navigation_browser.py`): PASS. 48 teacher destinations, 28 crawler destinations, Season Control, 390 px and iPad layouts.
- **End-to-end fictional week:** enrollment through the family report, on desktop and the iPad viewport. See `docs/convergence/E2E_RESULTS.md`, the screenshots in that folder, and `scripts/convergence-e2e.cjs`.
- **Bugs found and fixed:**
  - The Gemini Workflow page used a function that does not exist in Postgres (`jsonb_object_length`). It now has a test.
  - The Sign-in Security tables overflowed at 390 px.

**Hosted migrations waiting for teacher approval** (in order, all additive): `005`, `006`, `007`, `008`, `009`, `010`, `050`, `060`, `070`. Back up first and follow `docs/MIGRATION_REHEARSAL.md`. Next free numbers: `011` (classroom block) and `071` (security block).

**Limitations**
- **Devices:** no physical iPad, Chromebook, Safari or printer has been tested. iPad results come from Chromium emulation.
- **PDF text:** the PDF writer is Latin-1, so other characters print as `?`. The CSV and the on-screen report keep the full text.
- **Reports:** limited to the teacher's own classes. An administrator sees all classes.
- **Bell Work achievements:** stay invisible until an administrator publishes them in Studio.
- **CSP:** report-only until it has been watched on the hosted preview.
- **District approvals still needed:** Gemini use with student work, family report distribution, and the Canvas export workflow. See `BELL_WORK_WORKFLOW.md` and `LAUNCH_READINESS.md`.
- **Domain:** `dungeon-404.vercel.app` is the only domain. Nothing was purchased and DNS was not changed (`docs/RELEASE_DOMAINS.md`).

**Next assignment**
1. The teacher approves and applies the hosted migrations, with a backup taken first.
2. Smoke-test the preview against the hosted database.
3. Get the district approvals.
4. Do a real-device pass: iPad, Chromebook and a printer.
5. Watch the CSP reports, then enforce the policy.

---

## Sprint 7 · The AAA Visual Experience (`feature/aaa-visual-experience`)

Presentation work only: no schema change, no migration, `AUTO_MIGRATE=false`, XP thresholds and academic calendar unchanged, teacher dashboard untouched.

### Phase 1 · Release verification of Sprint 6 (`86ad2c2`)
- **Branch state:** `feature/cinematic-crawler` = `86ad2c2` locally and on origin; 12 commits ahead of `main`, 0 behind.
- **Hosted preview** (`dungeon-404-git-feature-cinematic-crawler-degenrates.vercel.app`, deployment `dpl_ERivhvQQNzb9LpLvgWfiJxYd3gER`, Ready):
  - landing renders with the new branding and passcode-protected demo access;
  - signed out, `/api/feed` and `/api/checkpoint` return 401 and `/teacher` redirects to the landing page;
  - no runtime errors from any Sprint 6 deployment (the only errors in the last 24 h are seeding errors from earlier-sprint deployments, already fixed).
- **Hosted sign-in was not tested:** it needs the demo passcode, and this sandbox cannot reach the preview host in a browser. Signed-in flows were run locally against the identical commit.
- **Hosted database** (read-only query on Supabase `jlcadmjgqupqjjjfajma`):
  - 77 accounts, all `is_demo`; 0 non-demo accounts or students; 3 classrooms; 1 active season.
  - No production student information exists for a demo account to reach.
- **Local, signed in:**
  - Access rules: signed-out visitors are sent to the landing page and the feeds return 401; students are sent away from teacher pages (and get 404 for a classroom checkpoint view); teachers are sent away from crawler pages and get 401 from the student feed.
  - Shared-device privacy E2E: no cross-crawler leaks, hashed keys, CFU hold and resume (about 5 s), quiet mode, sign-out wipe.
  - H.A.L.L. E2E: priority order, suspense, confetti, 0 overlaps, voice off, one speaker across tabs, iPad tap.
  - 84/84 unit tests; navigation suite clean (33 teacher, 24 crawler).
- **Rollback target:** current production is `dpl_DnC3sRbfFV6xo399yoqSqqNaGg6p` (`bfc6ff4`, `isRollbackCandidate: true`). If a future merge misbehaves, promote or roll back to it in Vercel. Sprint 6 needs no database rollback, because it changed no schema.
- **Production merge:** not done. Waiting for the teacher's approval.

### M1 · H.A.L.L. visual identity and dialogue
- **Mascot** (`src/components/hall-avatar.tsx` + `hall-avatar.css`): an original vector character with a CRT face, antenna, side vents, Glimmerdyne badge and floating base.
  - Eight moods: neutral, amused, excited, disappointed, suspicious, shocked, malfunctioning, dramatic (with a spotlight).
  - Idle motion: blink, float, antenna pulse. While speaking, the mouth becomes a voice meter.
  - Malfunction jitter and dramatic spotlight; mood-coloured halo.
  - All motion stops with reduced motion and in quiet mode. Vector, so it is sharp at every size.
- **Mood rules** (pure, unit-tested `hallMood` in `src/lib/hall/look.ts`):
  - achievements: suspicious, then excited on reveal;
  - legendary loot: shocked, then excited;
  - boss, new week, season and orientation: dramatic;
  - greetings and XP: amused;
  - signal glitch: malfunctioning before the first line;
  - older stored expressions are mapped as well (for example, sleepy becomes disappointed).
- **Where it appears:** transmission panel (96, 80 or 60 px by tier), crawler home console, landing welcome strip. `HALL_PORTRAIT` still overrides it if a painted portrait is ever added. Teacher pages are unchanged.
- **Dialogue:** `src/lib/hall/lines.ts` adds **258 new original lines** (about 330 in total with the existing ones), merged into the existing tables. Coverage:
  - greetings for each time of day;
  - lines for each weekday (six for Friday);
  - returning crawlers (3+ days and 7+ days away, measured on the device under the hashed crawler scope);
  - tips; level-ups; achievements; academic objectives (including "A perfect score? Please remain calm while we investigate this statistical anomaly."); improvement;
  - loot for each rarity (common, uncommon, rare, epic, legendary);
  - bosses, keycards, new weeks, race/class registration, companions, collections, events, seasons, celebrations, XP, equipment;
  - sixteen rare lines (about one announcement in 25, the same on every replay);
  - malfunction lines.
- **Tests:** the 200-line minimum, required categories, a wider list of banned words, caption length, returning-crawler openings, and rare-line frequency and determinism.
- **Unchanged:** queue rules, priorities, dedupe, privacy scoping, CFU hold and audio controls. The H.A.L.L. E2E still passes (no overlaps, suspense, one speaker, iPad tap).
- The last-visit timestamp (`d404-hall-visit-v2:<scope>`, no content) is kept on sign-out so a returning crawler can still be welcomed back.

---

### M2 · Artwork: keycards, loot containers, manifest and prompts

No image was generated: the available image tools are paid, and this sprint forbids paid services and low-quality placeholders. Art that can be made well in code is finished as vector art; everything that needs painting is documented with a prompt.

- **`src/components/game-art.tsx`** (and `game-art.css`):
  - `Keycard`: Copper I, Jade II, Crystal III. Earned cards are metallic with a holographic sweep; unearned cards are a dashed silhouette with a lock, still visible so the goal shows.
  - `LootCrate`: six tier designs, in the states closed, shaking and open.
  - SVG ids are unique per instance and look, so separate render trees never share a gradient.
- **Crawler home:** the keycard instrument shows the three cards; the loot cache shows a crate, dimmed when no box is ready.
- **Loot room:** box buttons and the opening animation use `LootCrate` instead of the old box glyph.
- **Painted-art hook:** `ADDED_PAINTED` in `src/lib/art/painted.ts`. Adding an id there, once `public/art/crawl/<id>.webp` exists, makes `ContentArt` show the painting for companions, items, bosses and achievements. Race, class and week art already worked this way.
- **`ART_MANIFEST.md`:** the inventory with paths, sizes, usage, status, the style bible and how to add files.
- **`docs/art-manifest.json`** (268 entries) and **`docs/art-prompts.md`:** one original, family-friendly prompt per asset plus a shared Avoid line. Both are generated by `node --experimental-strip-types scripts/art-prompts.ts`; re-run it after content changes.
  - Of the 268 entries: 69 are bundled (higher-resolution replacements wanted), 10 are final vector art and 189 are needed.
- **Tests:** `tests/art-manifest.test.ts` checks that every content id is covered, that bundled status matches the files on disk, and that every prompt is original and family-friendly. It caught icon prompts missing the family-friendly framing, which are now fixed.
- **Verified:** npm test 92/92; build OK; authz, privacy and H.A.L.L. E2E pass; navigation suite 33 teacher / 24 crawler destinations with no errors; no horizontal overflow at desktop, iPad and phone.
- **Not done:** painted bosses, companions, items, achievement art and world panoramas. They need the user to generate them; prompts are ready.

### M3 · World map (`/crawler/map`)

Presentation only: the same `floor_states` and `objectives` queries. The calendar, XP thresholds and schema are unchanged.

- **Season route:**
  - Each world is a cinematic panel showing its scene, accent colour and summary, with a trail through its three weeks.
  - **Node states:** cleared (check), current (pulsing pin with a "You are here" tag), open, and locked (dashed outline with a lock).
  - **Boss weeks** 3, 6 and 9 are diamond nodes marked "World boss".
  - Trail segments light up as weeks are reached.
- **World gates** sit between worlds, open or sealed. On iPad portrait and phones the worlds stack and the gates turn horizontal.
- **Entrance motion:** the world panels slide in one after another, which is the cinematic transition. Reduced motion removes it and the pulse; checked with Playwright, the animation computes to `none`.
- **Week dossiers** follow, grouped by world:
  - each shows its state chip, the scene art, the description and objectives (with screen-reader status text), and the boss encounter;
  - the current week links to its objectives on the crawler home.
- **Accessibility:**
  - Every node is a link with a full description, such as "Week 4: … You are here. 2 of 3 objectives done."
  - Enter jumps to that week's dossier, which gets a focus ring.
  - Locked weeks keep "Sealed by Management" and do not reveal their names.
- **Files:** `src/app/crawler/map/page.tsx` and the new `map.css`.
- **Verified:**
  - Playwright checked node states, lit segments per world [2, 0, 0], keyboard Tab and Enter to `#week-1`, and reduced motion;
  - no overflow at desktop, iPad or phone;
  - npm test 92/92; navigation suite clean; authz unchanged.
- **Limitation:** world panels use the existing 416 px week scenes, blurred, as backdrops. The 21:9 world panoramas are listed in ART_MANIFEST.md with prompts.

### M4 · Loot reveals and collectible achievement cards

- **Loot reveal** (`src/app/crawler/loot/room.tsx`, `reveal.css`). Each rarity's timing and effects come from one table, `REVEAL` in `src/lib/loot/reveal.ts`, plus `tests/loot-reveal.test.ts`. The sequence is:
  1. Crate shake: the existing 1.1 s, skippable.
  2. A "signal" beat, for epic (0.55 s) and legendary or mythic (0.95 s) only: H.A.L.L. turns suspicious or shocked and a short sting plays. It can be skipped.
  3. The reveal: the crate opens and the item rises in a rarity-framed card.

  | Rarity | Reveal effects | Sound |
  |---|---|---|
  | Common, uncommon | beam | `reveal` |
  | Rare | adds a flare | `chime` |
  | Epic | adds sparkles and confetti | `fanfare` |
  | Legendary, mythic | adds god-rays, a holographic foil sweep, a gold or pink backdrop, more confetti and a gold item name | `legendary` |

  - **H.A.L.L. commentary:** each reveal shows H.A.L.L. in its after-reveal mood with a line from the M1 loot banks. The line is chosen deterministically per item.
- **Fairness:**
  - The server rolls the item before any animation plays.
  - The signal beat is under a second and skippable, and reduced motion removes it.
  - There are no reels, near misses, "so close" or purchase language; a test bans these words. Published odds are unchanged.
- **Fixed bug:** the old flow ran inside an async `useTransition`. React holds back state updates in an async transition until the whole action ends, so the "Unsealing…" stage never actually appeared. A plain busy flag now shows each stage; confirmed with Playwright.
- **Achievement cards** (`src/components/collectible-card.tsx` and `.css`), used in the Codex achievements tab and the detail panel:
  - Each is a 5:7 trading card: category and rarity text at the top, a rarity-lit art window, then the name and the earned date.
  - Locked cards are dashed and desaturated, show "???" and say "Not yet earned".
  - Earned legendary and mythic cards get a foil sweep, which reduced motion turns off.
- **Verified:**
  - Every box was opened through the UI on desktop and on iPad with reduced motion; mythic, legendary, epic, rare and common all revealed correctly.
  - Test data was changed on the local test database only and restored from a snapshot afterwards.
  - With reduced motion there is no signal beat, and the card animation computes to `none`.
  - Keyboard: focus lands on "Next box" or "Done", and Enter continues.
  - Codex: 57 cards (26 earned), no overflow on desktop or iPad, and Enter opens the large card.
  - npm test 96/96; navigation, privacy and H.A.L.L. E2E pass.

### M5 · Crawler home refinement and final verification

- **Home** (`/crawler`): refined, not rebuilt.
  - **Next objective:** a cue under the level bar shows the earliest-due open required objective, with its category, due date and how many more are open. It links to the objectives list.
  - **Objectives list:** open objectives come first, sorted by due date. Verified ones fold into a "Verified (n)" disclosure, so the list holds only what is left to do.
  - **Instrument tiles** align to the top. This fixes floating content on iPad landscape, which was already there in Sprint 6.
  - **The page now answers five questions:**

    | Question | Where it is answered |
    |---|---|
    | Who am I | name, title, race and class |
    | Where am I | world and week chips |
    | What to accomplish | the next-objective cue and the Objectives list |
    | What I've earned | keycards, loot cache, achievements |
    | What's next | upcoming unlocks and the map link |
- **Quiet mode** now also suppresses loot-reveal confetti, matching transmissions. Sound effects already respected it.
- **Final verification** ran on a local production build, `next start` against the local test database (fictional data):

  | Check | Result |
  |---|---|
  | npm test | 96/96 |
  | Navigation suite | 33 teacher and 24 crawler destinations, no errors |
  | authz | anonymous users redirected and APIs return 401; students blocked from teacher pages and other checkpoints; teachers blocked from crawler pages |
  | privacy | crawler B never sees A's history; timed CFU holds announcements (0 spoken) and resumes 5 s after it closes; quiet mode shows the card with no confetti and no speech; sign-out removes the per-user H.A.L.L. keys |
  | H.A.L.L. E2E | order, suspense, one speaker across tabs, the iPad tap-to-hear chip |
  | Map keyboard and reduced motion | pass |
  | Loot reveal at every rarity | pass, on desktop and on iPad with reduced motion |
  | Home keyboard | Tab reaches the next-objective cue; Enter goes to `#cx-obj` |

- **Screens:** desktop 1440×900, iPad Pro 11 portrait and landscape, and iPhone 13, across home, map, loot and achievements, for both Sprint 6 and Sprint 7.
  - No horizontal overflow, no console errors, and every `<img>` has a width and height.
  - **Image weight:** the map adds about 50 KB for its three world backdrops (existing scene files). Keycards, crates and H.A.L.L. are inline SVG with no downloads.
  - Screenshots and before/after comparisons are in `docs/sprint7/` (see its README).
- **Unchanged:** teacher dashboard files, schema and migrations, env files and `scripts/db.ts`. Confirmed with `git diff 86ad2c2`.

### Sprint 7 known limitations

- **No painted art was generated.** The only image tools are paid, and the sprint forbids paid services.
  - The asset list has 268 entries: 69 bundled (higher-resolution versions wanted), 10 final vector and 189 needed. `docs/art-prompts.md` has a prompt for each.
  - Until painted files exist, bosses, companions, items and achievements keep their original vector glyphs.
- **Hosted signed-in testing was not possible from this sandbox.** The preview host is outside the sandbox network allowlist, and signing in needs `DEMO_PASSCODE`, which was deliberately not requested.
  - Hosted checks were limited to anonymous GETs and Vercel build status.
  - Every signed-in check ran locally against the identical commit.
- **World panels reuse the existing 416 px week scenes**, blurred. They look soft on very large screens until the 21:9 panoramas exist.
- **Sound effects are synthesized tones** (Web Audio), not recorded audio. The loot sequence uses the existing `sting`, `chime`, `fanfare` and `legendary` cues.
- **The Codex detail panel** shows both "Earned" (on the card) and "Acquired" (in the text) for achievements. This is minor duplication.

### Sprint 8 recommendations

1. Generate the painted assets from `docs/art-prompts.md`, highest impact first:
   - the 3 world panoramas;
   - the 9 bosses;
   - the 20 companions;
   - the 57 achievement-card artworks;
   - the 100 item icons.

   Add each id to `ADDED_PAINTED`; no other code change is needed.
2. Run the hosted preview checklist yourself, signed in with the demo passcode, on a real classroom iPad:
   - sign in as JellyNinja94, then as a second crawler on the same device;
   - open a box;
   - run a timed CFU from the teacher view;
   - toggle quiet mode.
3. Optional recorded or licensed sound for the legendary reveal and boss intros. Free sources only, or your approval for anything paid.
4. A world-transition cinematic when a teacher opens Week 4 or Week 7: a one-time full-screen card, reusing the transmission queue so CFU holds still apply.
5. Merge Sprint 7 to production only after your approval. The rollback target stays `dpl_DnC3sRbfFV6xo399yoqSqqNaGg6p`, which is `bfc6ff4`.

## Sprint 6 · The OASIS Crawler Experience (`feature/cinematic-crawler`)

Branding: **THE OASIS PRESENTS · DUNGEON 404 · THE CLASSROOM CRAWL**, "Education is mandatory. Escape not found." Glimmerdyne and H.A.L.L. Monitor are kept. The premise is in `BRAND.premise` (`src/lib/worlds.ts`). No migrations, `AUTO_MIGRATE=false`, no XP, achievement or authentication rule changes.

### A · Three-world presentation (commit `c8329c6`)
See **WORLD_STRUCTURE.md**. Stored floors 1–9 are Weeks 1–9:
- Boot Sector: Weeks 1–3, world boss Week 3.
- Code Caverns: Weeks 4–6, world boss Week 6.
- Nexus Heights: Weeks 7–9, world boss Week 9.

The world names come from the CFU `WORLD_GROUPS`. The other weeks' bosses become weekly encounters. The 20 XP levels and thresholds are unchanged (tested).

Student pages, the projector and the teacher campaign/objectives labels now say World/Week. Week-release announcements read "WEEK n NOW OPEN · WORLD". Future schema changes are listed in WORLD_STRUCTURE.md and are not applied.

### B · Cinematic crawler home (`/crawler`)
`src/app/crawler/page.tsx` + `src/app/crawler/cinematic.css` (all classes prefixed `cx-`).

- **Stage:** the current week's painted scene as a blurred, darkened backdrop, lit in the world's accent colour.
  - Left: identity — OASIS Presents line, World/Week tags, crawler name, title, race / class, combo line.
  - Centre: the large transparent race portrait on a holographic pedestal, with the class emblem and the equipped companion and its quip.
  - Right: instrument column — keycards, loot cache (glows when boxes are waiting), the upcoming-unlocks track, and the loadout linking to Inventory.
- **XP HUD:** a hexagonal level badge and a segmented bar that fills on load with one sheen pass.
- **Below the stage:**
  - race/class selection callout;
  - **Live Checkpoint** (only renders while a check is active);
  - a five-way **mission deck**: Objectives, Live Checkpoint, Quests, Broadcast Room, current world;
  - classroom events;
  - one "operations plane" with Academic Objectives, Current Quests and Recent Achievements, separated by hairlines rather than separate cards;
  - side column: H.A.L.L.'s transmission console (latest line with Replay), the Broadcast Room panel, and rankings when the teacher enables them;
  - fictional sponsor line.
- **Responsive:**
  - wide desktop: three stage columns;
  - ≤1280 px: two columns, with the instruments in a row beneath;
  - ≤900 px: the operations area becomes one column;
  - ≤700 px (phone): everything stacks.
  - No horizontal overflow at 1440, iPad Pro 11 or iPhone 13.
- **Motion:** idle float, companion bob, pedestal ring and XP fill. All are disabled by reduced motion (OS setting or the in-app toggle). High contrast darkens the backdrop.
- **Art:** existing painted assets only (`/art/crawl/race-*`, `class-*`, `floor-*`). Race portraits are 208 px, so they are slightly soft at showcase size. Higher-resolution portraits from ChatGPT will drop in at the same paths. Studio-made races without painted art fall back to the layered SVG `Avatar`.

### C · Landing and login (`/`)
`src/app/page.tsx`, `src/app/landing.css` (classes prefixed `ld-`) and `src/components/landing/landing-client.tsx`.

- **Gate:** full-width World 1 painting. On the left, the lockup: THE OASIS PRESENTS / DUNGEON 404 / THE CLASSROOM CRAWL, the tagline, the Glimmerdyne premise, the three worlds and the Glimmerdyne identity line. On the right, the login console with **Crawler login** and **Staff login** tabs.
- **Login forms are unchanged:** the same `StudentLogin` and `StaffLogin` components post to the same server actions.
- **H.A.L.L. welcome:** a transmission strip with original lines that rotate every 9 s. All lines share one grid cell, so the strip never changes height.
- **Demonstration access** (only when demo mode is on), labelled "Fictional classes and students only":
  - one shared passcode field;
  - staff cards (an administrator passcode field when deployed);
  - four featured crawlers with portraits;
  - a full roster dropdown.
- **Entry sequence:** about 3.5 s, once per browser session. It can be skipped by click, Escape, Enter or Space. It never plays with reduced motion.
- **Auth protections preserved:**
  - `DEMO_PASSCODE` is still checked on the server for every switch: the typed value, or the existing 7-day cookie.
  - The passcode is copied into each card's form at submit time and never rendered into the HTML.
  - `ADMIN_PASSCODE` handling and the hidden-admin-when-unset rule are unchanged.
  - Checked locally with a test passcode: a wrong passcode returns `?error=passcode`; the correct one enters `/crawler`; the passcode does not appear in the page HTML.
- **Fixed on the way:** the roster dropdown's long option labels used to widen the demo column on phones and cover the Enter button. The grid columns are now `minmax(0, 1fr)`.
- **Verified:** no horizontal overflow at 1440, iPad Pro 11 or iPhone 13; no console errors; 81/81 tests; the navigation suite passes (33 teacher and 24 crawler destinations).

### D · H.A.L.L. visual presentation
Presentation only. The queue, speech, priority and replay engine (`src/lib/client/hall.ts`, `src/lib/hall/script.ts`) is unchanged; only a few original lines of dialogue were added.

- **Transmission panel** (`src/components/hall-transmission.css`, classes prefixed `tx-`):
  - a header bar with a label for each kind of moment and an on-air indicator (five bars that move only while H.A.L.L. is speaking);
  - a one-pass incoming-transmission sweep, a halo behind the face, and captions with an accent rule.
- **Distinct reveals** (rules in the pure `src/lib/hall/look.ts`, which has a unit test):
  - **Achievement:** the name is held as "???" and then lands with a violet ring.
  - **Level up:** a cyan ring burst and a gradient headline, with confetti as before.
  - **Legendary or mythic loot:** one gold glare across the panel.
  - **Race/class registration** and **dungeon bulletins** (week, boss, keycard) have their own accents.
- **Personality:** roughly one transmission in seven shows a short "signal glitch" on its header label. It is chosen deterministically from the announcement, so replays match. Two new original malfunction lines were added to the default commentary. No joke targets a student.
- **Art:** `HALL_PORTRAIT` in `src/lib/art/painted.ts` is the drop-in slot for a painted H.A.L.L. portrait. It is `null` because no painted H.A.L.L. art exists yet, so the expressive SVG `SystemFace` is used everywhere.
- **Phones:** a compact bottom sheet, at most 42% of the screen, with a 48 px face and inline controls.
- **Accessibility:** all motion is off with reduced motion (OS or in-app). High contrast uses a solid panel with a 2 px accent outline. The `role=status` live region is unchanged.
- **Verified with the H.A.L.L. E2E (fake speech recorder):**
  - priority order and achievement suspense correct;
  - confetti shown; 0 overlapping utterances;
  - voice off silences speech and hides captions;
  - two tabs give one speaker;
  - the iPad tap-to-enable chip works;
  - no console errors.

### E · Shared-device privacy and classroom audio
Client-side only: no schema change, no migration. Engine edits are limited to storage scoping and a pause hook.

- **Per crawler and per season.** H.A.L.L. history and played-memory are stored as `d404-hall-history-v2:<scope>` and `d404-hall-played-v2:<scope>`.
  - `<scope>` = `scopeFor(userId, activeSeasonId)` in `src/lib/hall/scope.ts`: two hashes, so no raw ID appears in key names (unit-tested).
  - The orientation flag is hashed the same way. The old raw-ID key is migrated once.
  - The old shared `-v1` buckets are deleted on first load.
  - Nothing is read or written until the crawler layout names the signed-in crawler (`hall.setIdentity`).
- **Account switching.** A different crawler on the same browser stops speech, empties the queue and clears the panel before its own history loads.
  - A segment that was playing during the switch is never filed under the new crawler.
- **Sign-out.** Both Exit buttons (the top bar `SignOutButton` and the navigation menu) call `hall.signOut()`. This deletes that crawler's history and played-memory from the device and stops everything, then the server signs out as before.
  - If a session simply expires without Exit, the previous crawler's cache stays on the device under its own scope. The next crawler cannot see it through the app.
- **Pause for timed CFUs** (`hall.hold`):
  - `/api/feed` now also returns `cfuActive`: true while the class has an open Live Checkpoint whose timer has not expired.
  - The Live Checkpoint panel also holds narration while the student has an open, timed, unanswered question.
  - Anything playing stops and goes back, unheard, to the front of the queue. The queue resumes when the checkpoint closes.
- **Quiet mode** (H.A.L.L. button → sound settings, and Preferences): no voice, sound effects, confetti or suspense. Announcements appear as a calm static card and are still kept in Recent announcements. Separate voice/effects/volume/subtitle controls are unchanged.
- **Unchanged:** reduced motion is respected throughout. Browser speech only; no paid voice.
- **Verified with E2E (fake speech recorder, local database):**
  - crawler B never sees crawler A's announcement, on screen or in history;
  - no raw IDs in key names; legacy keys removed;
  - during a timed CFU nothing was shown or spoken, and the held announcement played about 5 s after the CFU closed;
  - quiet mode showed the card with 0 speech and no confetti;
  - Exit removed that crawler's two keys;
  - the earlier H.A.L.L. E2E still passes; no console errors.
- **Future (needs a database change, not done):** teacher-controlled classroom audio. A `classrooms.audio_policy` column (`normal` / `quiet` / `projector-only`) would let a teacher silence every student device or route the voice to the projector only. The feed would return it the same way as `cfuActive`. See WORLD_STRUCTURE.md item 6.

---

## H.A.L.L. Monitor upgrade (`feature/hall-monitor-experience`)

H.A.L.L. Monitor now delivers whole announcements as spoken, captioned segments, with comedy aimed at Glimmerdyne's bureaucracy and never at students. It uses only the browser's built-in, free speech synthesis. There are **no database, XP, achievement or academic changes**: the announcer reads the same `announcements` rows the engine already writes. Every new behaviour is on the client.

**Where things live**
- `src/lib/hall/script.ts` (pure, unit-tested) is the writers' room plus the rules.
  - `buildSegment()` turns a stored announcement into lines (subtitle text plus a speech-friendly version), a mood, a sound cue, a tier (toast / stage / spotlight) and a priority.
  - Commentary is chosen deterministically from the announcement id, so a replay says the same thing.
  - `greeting()` builds the daily check-in and `orientation()` the first-time briefing.
  - `enqueue()` applies the queue rules; `speechify()` and `sentenceCase()` prepare text for speech.
- `src/lib/client/hall.ts` is the single on-air engine shared by the whole page.
  - It runs one segment at a time, speaks one utterance per line, and has a watchdog for browsers that never fire `end`.
  - It handles iPad/Safari activation and voice selection.
  - A localStorage lease keeps two open tabs from talking at once.
  - It remembers played moments (2 days) and keeps a recent history (20).
- `src/components/announcer.tsx`:
  - `Announcer`: polls `/api/feed`, renders the card with captions, Skip and a voice toggle, and fires confetti.
  - `HallButton`: the top-bar "H.A.L.L." button, opening a panel with sound controls, recent announcements, Replay orientation and a link to the full feed.
  - `ReplayButton`: used on the System Feed.
- `src/components/prefs.tsx` → `AudioControls`. `src/lib/client/sfx.ts` gains the new preferences and sound cues.

**Behaviour**
- **Full spoken announcements.** Headline and body are spoken sentence by sentence, followed by a quip for stage-sized moments. Headlines are sentence-cased so voices don't spell them out. "XP", "+25", "404" and "H.A.L.L." are rewritten so they read naturally.
- **Daily greeting.** Varies by time of day, weekday and a tip, and names the crawler. It plays once per day per crawler per device.
- **First-time orientation.** Six parts, shown one at a time. It repeats on each visit until it has played or been skipped once on that device, and can be replayed from the H.A.L.L. panel.
- **Priority queue:** orientation 100, level 90, legendary loot 88, achievement 85, race/class 80, boss 75 … XP 20, equip 15.
  - Several XP deposits merge into one ("+42 XP received, in 2 separate deposits").
  - At most 6 segments wait; the lowest-priority items are dropped first and stay in the System Feed.
- **No repeats or overlaps.** A moment is never played twice: it is matched by row id, or by achievement / level / race / class / boss / keycard / floor id. Only one utterance is spoken at a time, and across tabs only one tab speaks.
  - The loot room and character select no longer speak by themselves. They call `nudge()`, so H.A.L.L. picks up the stored announcement straight away, through one voice with no duplicates.
- **Big moments:**
  - Achievements: drumroll, the name hidden as "???" until the reveal line, then confetti.
  - Level-ups: hype opener, fanfare sound and a corporate quip.
  - Legendary and mythic loot: a "code gold" reaction, its own sound and a glowing card.
  - Race and class choices: a stage introduction.
- **Controls** (top-bar H.A.L.L. button, Settings, and the teacher settings dialog):
  - master mute;
  - voice on/off with volume;
  - sound effects on/off with volume;
  - subtitles on/off;
  - "Test H.A.L.L.'s voice";
  - Skip and Voice toggle on every card.
- **Replayable history.** A Replay button on every System Feed row, and the last 8 announcements in the H.A.L.L. panel.
- **iPad and phones.** Browsers block speech until the first tap. The card shows "Tap anywhere to hear H.A.L.L."; the first tap anywhere unlocks speech and audio, and the line on screen is then spoken.
- **Accessibility.**
  - Reduced motion (the OS setting or the Settings toggle) removes confetti and animations.
  - Screen readers get one polite live-region summary per announcement, not the captions.
  - Long segments show one part at a time so the card never covers a phone screen.

**Defaults:** voice on (silent until the first tap on each full page load; client-side navigation keeps it unlocked), effects on, voice 90 %, effects 70 %, subtitles on. Settings are saved per device (localStorage `d404-prefs-v1`).

**Limitations (documented, not hidden)**
- Voice quality depends on the device's built-in voices. Pitch and rate vary by mood, but cheap voices still sound robotic. Browsers without speech synthesis show the text only.
- Greeting, orientation, played-moment memory and history are per device, not per account.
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
