# Premium Experience: final design specification verification matrix

The implementation at `feature/premium-unified-experience` was checked against the authoritative Phase L–R requirements, received on December 22, 2026, after the sprint.
The preserved functional baseline is `2471c04bd2e7…`.

**Evidence key:**
- **S:** rendered screenshot in `evidence/screenshots/after/<config>/` (Playwright emulation), side‑by‑sides in `screenshots/`.
- **T:** automated test file in `tests/`.
- **B:** browser script in `scripts/qa/`.
- **C:** code inspection.

**Status key:**
- **PASS:** meets the requirement.
- **PARTIAL:** substantially met, with a documented gap.
- **DEFERRED:** consciously postponed as non‑launch‑critical.
- **FAIL:** not met. There are no FAIL rows.

**Physical devices:** every S and B is browser emulation. Physical iPads, the projector, Wi‑Fi and audio are in `PHYSICAL_ACCEPTANCE_CHECKLIST.md` and are not verified here.

## Corrections made during this verification
| # | Gap found | Change | Re‑verified by |
|---|---|---|---|
| 1 | The dashboard had no current or upcoming class, no academic calendar status, and no direct Cookbook link | `src/app/teacher/page.tsx` and `home.css` gain an "at a glance" strip: **Class** (in session, or next today, using the same `autoClass` rule as Teach Live), **Academic calendar** (the quarter covering today, or "No quarter covers today"), and **Cookbook** (a direct link). It shows real data only; on no‑school days the Class tile reads "No classes today". | S `t01-command-center` (4 configurations); T `classroom-practicality`, `east-time`, `navigation`; B `enrollment-browser` ×4; PGlite full suite |
| 2 | Teach Live class selector placement. **History:** tried and reverted at `c3227fa` because the old test pinned the selector above the outer seating wrapper. The independent review rated that layout **FAIL** (four control bands between the selector and the seats). **Corrected (H1, final release corrections):** the selector is now the element immediately before the 26-seat room | `seating/view.tsx` passes the selector into `seating.tsx`, which renders it directly above `.oasis-room-scroll`. The seat layout, auto-selection, manual override, pending-action guard, the three actions, 6th-grade behaviour and isolation are unchanged. `class-selection-browser` now measures the real room (`.oasis-room`): selector bottom ≤ room top, gap ≤ 48 px, horizontal overlap, immediate sibling, no control in between, 26 seats + desk/board/door. Functional assertions unchanged | **PASS** (4/4: Chromium + WebKit, iPad portrait + landscape, gap 32–37 px) |

## Phase L: shared premium design system
| Requirement | Implementation | Evidence | Status | Notes |
|---|---|---|---|---|
| Shared reusable tokens and components | `system.css` tokens; `premium.css` layers; `components/ui/core.tsx` (PageHeader, Panel, StateMessage, Skeleton, Toast); `usePopover` | C; `DESIGN_SYSTEM.md` | PASS | |
| Separate teacher and student themes | `src/app/teacher/premium.css` (`.workspace.staff`), `src/app/crawler/premium.css` (`.workspace.player`) | C, S | PASS | |
| Consistent typography, spacing, colour, borders, elevation | Teacher type, space, radius, surface and lift tokens; student `--p-*` tokens | S (teacher pages t01–t12) | PASS | |
| Consistent buttons, cards, navigation, dialogs, forms, popovers | Shared `.btn`, `.panel`, field and `.tabs` rules; `.pc-pop` popovers; `components/ui/dialog` Modal | S | PASS | Some older pages (Morning Setup, Teach Live) keep their own inner layouts and now inherit the shared surfaces |
| Loading, empty, error, confirmation states | `loading.tsx` → Skeleton (shimmer); `.empty-state`; `.notice.err` with `role=alert`; existing confirmations (Morning confirm, enrollment approval, CFU end) | S `s03-activities` (empty state); T `morning-confirm`, `student-registration` | PASS | There is no route‑level `error.tsx`. Pages handle their errors inline, as before. |
| Accessible focus, contrast, reduced motion | One `:focus-visible` ring; amber on graphite and text tokens unchanged from the audited `system.css`; all new motion gated by `prefers-reduced-motion` | C; T `premium-toolbar` | PASS | Contrast of the new pill and status text was checked by eye in renders. No automated contrast audit was run. |
| Efficient on school iPads | CSS‑only layers; no new JS libraries; the live thumbnail iframe is limited to ≥ 1200 px and visible pages; `backdrop-filter` only on the two bars | C | PASS (emulation) | Physical iPad performance is in checklist C2 |

## Phase M: Apple‑inspired teacher experience
| Requirement | Implementation | Evidence | Status | Notes |
|---|---|---|---|---|
| Dark graphite, refined type, restrained colour, consistent icons, subtle depth, hierarchy | `premium.css`; `navigation/icon.tsx` (one stroke icon set) | S t00–t12 × 4 configurations | PASS | |
| Efficient density, minimal clicks and clutter | Toolbar compressed from 2–3 rows to 1 (2 on portrait); demo notice shrunk to a pill; duplicate CFU projector link removed | S `*--t00-toolbar` side‑by‑sides | PARTIAL | The Dashboard and Morning Setup still carry their own in‑page projector buttons alongside the toolbar. They were kept because `morning-setup-browser` and teachers' existing habits use them. Removing them is cosmetic and **DEFERRED**. |
| Consistent across Dashboard, Morning Setup, Teach Live, CFU, Broadcast, Timer, Calendar, Cookbook, Classroom Management, Enrollment, Quarterly Setup, Weekly Grading, Settings and Administration | One layer for all `/teacher/*` pages, loaded in `teacher/layout.tsx` | S t01–t12 (dashboard, morning, teach‑live, cfu, broadcast, timer, enrollment, classrooms, cookbook, calendar, seating, grading) | PASS | Quarterly Setup, Settings and Administration share the layer but were not in the capture set |
| **Horizontal toolbar kept; no sidebar and no three‑column layout** | `shell.tsx` `header.tb` → `tb-left` / `tb-right` | T `premium-toolbar`; S | PASS | The pre‑existing collapsible rail stays collapsed by default; nothing new was added |
| Top left: the five quick links, smaller and refined | `cockpitToolbar` → segmented control | S; T `navigation` | PASS | |
| Top right: preview, channel selector, Open Display, status, settings, reconnect and full screen | `projector-remote.tsx` | T `premium-toolbar`; B `unified-cockpit-browser` ×6 | PASS | Full screen needs one click on the display (browser rule) |
| Workspace keeps full width | `.workspace.staff .main{max-width:none}` | S | PASS | The dashboard keeps its own readable column (about 960 px) by design |
| Navigation and projector independent; switching does not interrupt | Separate named window plus per‑teacher `localStorage` | B `unified-cockpit-browser` (asserts no new window, correct route per channel, status after reload) | PASS | |
| **Dashboard:** date, calendar status, current or upcoming class, schedule type, Morning readiness, lessons for 3 grades, reminders, Cookbook | `teacher/page.tsx`, `home-schedule.tsx` | S `t01`; correction 1 | PASS (after correction) | Adapts to instructional days, weekends, holidays and closures ("No school" and day‑type overrides). No fabricated statistics. |
| **Morning Setup:** private notes, grade dropdowns, expected answer and grading guidance, display editing, preview, confirm and lock, scopes | `teacher/display/center.tsx` (`MorningNotes`, "Private lesson guidance", editor with Private teacher notes), `morning-setup-scopes` | T `morning-setup-scopes`, `morning-confirm`, `cookbook`; B `morning-setup-browser` ×6 | PASS | Notes appear once a lesson is selected; the capture fixture has none selected. "Prominently displayed" holds in the editor flow (browser script screenshots). |
| **Teach Live:** exact 26‑seat arrangement | `SEAT_LAYOUT` unchanged | S `t03`/`t11` (26 seats, teacher desk, door); T `teach-live-excuse` | PASS | |
| Classroom selector directly above the seating chart | `seating/view.tsx` passes `picker` to `seating.tsx`, which renders it as the element immediately before the 26-seat room (`.oasis-room-scroll`) | B `class-selection-browser`: measured against `.oasis-room` (bottom ≤ room top, gap ≤ 48 px, horizontal overlap, immediate sibling, no control between, 26 seats + desk/board/door) | PASS (corrected) | **At `c3227fa` this row was marked PASS against the outer wrapper; the independent review rated it FAIL, which was correct.** Corrected in H1 (see correction 2). Gap measured 32–37 px on iPad portrait and landscape. |
| 7th/8th: Award XP, Bell Work Excused, Project Help; 6th: Award XP, Project Help | `seating.tsx` `modeList` | T `teach-live-excuse` (asserts both sets); B `teach-live-browser` | PASS | |
| No duplicate attendance; check‑ins integrated; no Attention workspace | "Needs attention" panel inside Teach Live; no Mark Attendance mode in live | T `teach-live-excuse` ("no Mark Attendance") | PASS | The legacy `/teacher/seating` page keeps an optional Attendance mode, which is not required |
| **Cookbook:** grade, world and week navigation; sequencing; accessible drag and drop; dates; import and export; search and filter; notes and reflections; scopes; history; stable IDs; notes never student‑facing | `teacher/cookbook/*`, `lib/cookbook/*` | T `cookbook` ("private notes … never in student or projector output", backup and restore), `curriculum-pacing`, `curriculum-reconcile`; B `cookbook-browser` ×6 (drag plus ↑/↓) | PASS | The capture fixture has no pacing plan, so the after screenshot shows the empty state |
| Remaining workspaces keep functionality | No server or data changes | Full PGlite and PG17 suites; matrix 76/76 | PASS | |
| Routine operations for teachers; security, deletion, retention and race unlock admin‑only | `lib/security/accounts.ts` `admin()`; `requireRole('admin')`; `SECURITY_REVIEW.md` rows 19–20 | T `student-deletion`, `classroom-management`, `network-recovery`, `security` | PASS | Unchanged by this sprint |

## Phase N: premium student experience
| Requirement | Implementation | Evidence | Status | Notes |
|---|---|---|---|---|
| Preserve branding, Glimmerdyne satire, H.A.L.L. personality, artwork, races, equipment, companions, inventory, Ascension, achievements, Hall of Legends, rankings, progression | CSS‑only student layer; no content, art or mechanics files changed | `git diff 2471c04 -- public src/lib/hall src/lib/game` is empty; T `hall-dialogue`, `ascension-*`, `hall-of-legends`, `leaderboards`, `premium-art` | PASS | |
| Worlds: Boot Sector (amber), Code Caverns (cyan), Nexus Heights (violet) | `src/lib/worlds.ts`: accents `#f2a93b`, `#3fd6c4`, `#b98cff` | C; T `worlds` | PASS | The names match the approved catalog; nothing was renamed |
| Dashboard: required learning first | `crawler/page.tsx` renders `<BellWork/>` and `<LiveCheckpoint/>` **above** the character stage; the hero shows Next Objective; the academic quick‑access deck follows | C; S `s01-today` | PASS | Bell Work and Checkpoint appear only when active, so the fixture's after shot shows the hero first |
| Character, XP, level, world, adventure, achievements, rewards, inventory and entertainment access | Character stage, XP bar, world chip, keycards, loot, loadout, deck | S `s01`, `s02`, `s04` | PASS | |
| Character and inventory: presentation, slots, companions, rarity, collections | Existing inventory UI with premium surfaces | S `s04-collection` (portrait and landscape) | PASS | No new reward rules or artwork |
| Registration and onboarding (first name and last initial, join code, six‑digit PIN and confirm, approval, locks, race and appearance, resumable, duplicate prevention, isolation, no extra PII) | Unchanged Phase A code | T `student-registration`, `pin-policy`, `identity-minimization`, `name-group-race`, `character-phase-two`; B `enrollment-browser` ×4 | PASS | Visual layer unchanged for `/join`, which uses the landing styles |
| Navigation: Overview, Character, Adventure, Learning, Entertainment, Collection, Rankings, Profile | `studentGroups` (`navigation/groups.ts`) in the Menu drawer; the five primary tabs are shortcuts | T `navigation`; S | PASS | |
| H.A.L.L. must not obstruct controls or interrupt typing and assessments | `hall.hold` during Bell Work typing, unsent and submission, CFU answering, and music review; `.toasts{pointer-events:none}` except its buttons; compact tablet card | C; hit test on `/crawler/preferences` at 1024×768 (point under the card resolves to the page's fieldset, not the card) | PARTIAL | Taps pass through, but during the 6‑part first‑login orientation the card visually covers part of the lower page. A minimizable card is **DEFERRED** (KNOWN_LIMITATIONS #3). |

## Phase O: responsive experience
| Requirement | Evidence | Status | Notes |
|---|---|---|---|
| Desktop, iPad portrait and landscape layouts | S: 20 views × 4 configurations | PASS (emulation) | |
| Touch targets | `--hit` 44 px on coarse pointers (teacher); the existing 44 px student rule | PASS | |
| Navigation accessible; no horizontal overflow; no overlap or clipping | B `student-ipad-browser` and `prompt-a-interface` (overflow checks) ×4; S toolbar at 768, 1024 and 1440 | PASS | One known visual overlap: the H.A.L.L. card (above) |
| Keyboard‑related layout | `scroll-padding`, 16 px inputs (no iOS zoom) | PARTIAL | The on‑screen keyboard cannot be emulated; checklist P1 and C2 |
| Artwork scaling; inventory layouts | S `s02` and `s04` portrait and landscape | PASS | |
| Seating‑chart usability | B `teach-live-browser` ×6; S `t03` and `t11` | PASS | |
| Toolbar responsiveness | S `t00` × 4 configurations; B `unified-cockpit-browser` ×6 | PASS | |
| Accessible drag‑and‑drop alternatives | B `cookbook-browser` (↑/↓), `calendar-browser` (keyboard range) | PASS | |

## Phase P: classroom readiness (Phases A–K preserved)
| Area | Evidence | Status |
|---|---|---|
| Enrollment; six‑class quarterly setup; calendar; deterministic dates; pacing; automatic class selection | T `student-registration`, `classroom-management`, `quarter-setup`, `academic-calendar`, `school-dates`, `curriculum-pacing`, `auto-class`, `current-period`; B `enrollment`, `classrooms`, `calendar`, `class-selection` | PASS |
| CFU sync and the original OASIS library; rehearsal mode | T `cfu`, `cfu-timer`, `rehearsal`; B `cfu-timer-browser`, `rehearsal-browser` | PASS |
| Weekly grading, Excel export, school Gemini workflow, Canvas export | T `grading`, `friday-grading`, `gemini`, `school-gemini-csv`, `canvas`, `canvas-local`, `release-candidate-grading-roundtrip` | PASS |
| XP and Ascension rules; Bell Work timing; privacy and retention | T `weekly-xp`, `ascension-*`, `bell-work`, `bell-clock`, `hall-privacy`, `student-deletion`, `production-minimization` | PASS |
| Classroom policies unchanged | No server, policy or migration changes (`git diff 2471c04 -- db src/lib` is limited to `shared-projector.ts` display‑link helpers) | PASS |

## Phase Q: verification
| Requirement | Evidence | Status |
|---|---|---|
| Matrix against every requirement | This document | PASS |
| Inspect rendered screenshots | 160 before/after renders reviewed. Findings are folded into this matrix: toolbar, dashboard strip, H.A.L.L. overlap, the CFU duplicate link, the brand wrap fix. | PASS |
| Investigate intermittent failure | `TEST_RESULTS.md` § Intermittent failures. The Morning Setup click under concurrent PG17 load passed 3/3 solo and 6/6 in the post‑correction runs. Conclusion: test‑environment load, not an application defect. Not weakened. | PASS |
| No weakened tests | TCHR‑03 selector equivalent; cockpit test strengthened; the class‑selection placement test was **strengthened** in H1 (it now measures the seat room itself, not the outer wrapper) and its functional assertions are unchanged | PASS |

## Phase R: handoff contents
| Item | Location in package | Status |
|---|---|---|
| Functional baseline and final SHA | `PACKAGE_INFO.txt`, `HANDOFF.md` | PASS |
| Before/after; teacher desktop; student iPad portrait and landscape | `evidence/screenshots/{before,after}/{chromium-desktop,webkit-desktop,ipad-portrait,ipad-landscape}/` | PASS |
| Design system | `docs/premium-experience/DESIGN_SYSTEM.md` | PASS |
| Requirements matrix | this file | PASS |
| Regression results | `docs/premium-experience/TEST_RESULTS.md`, `evidence/` | PASS |
| Security assessment | `docs/classroom-experience/SECURITY_REVIEW.md` (this sprint adds no server surface; see GEMINI_REVIEW_PACKAGE) | PASS |
| Migration requirements | `docs/classroom-experience/PRODUCTION_MIGRATION_100_102.md`. This sprint needs no new migrations. | PASS |
| Deployment and recovery | `docs/classroom-experience/DEPLOYMENT.md` (deploy and rollback), `docs/BACKUP_AND_RECOVERY.md`, `docs/HOSTED_UPGRADE_RUNBOOK.md` §8 (added to the package now) | PASS |
| Physical acceptance checklist | `docs/premium-experience/PHYSICAL_ACCEPTANCE_CHECKLIST.md` plus `ACCEPTANCE_GUIDE.md` §C | PASS |
| Teacher quick‑start; student enrollment; quarterly transition; Cookbook guide | `TEACHER_QUICK_START.md`, `FIRST_DAY_ENROLLMENT.md`, `QUARTERLY_TRANSITION.md`, `CURRICULUM_AND_COOKBOOK.md` and `COOKBOOK_FORMAT.md` (all in `docs/classroom-experience/`) | PASS |
| Known limitations | `docs/premium-experience/KNOWN_LIMITATIONS.md` | PASS |

## Summary
- **Rows with a status:** 60. **PASS** 57, **PARTIAL** 3, **FAIL** 0 (after the final release corrections).
- **Disputed row (independent review of `c3227fa`):** "Classroom selector directly above the seating chart" was marked PASS here but measured against the wrong element. The review's FAIL was correct. It is now corrected and re-verified (H1); the count above reflects the corrected state.
- **The 3 PARTIAL rows:**
  1. Duplicate in‑page projector buttons on the Dashboard and Morning Setup (cosmetic; removal DEFERRED).
  2. The H.A.L.L. orientation card overlaps part of the page visually while taps pass through (cosmetic; minimizable card DEFERRED).
  3. Keyboard‑related layout can't be emulated (physical check P1 and C2).
- **No launch‑critical gaps were found.** One small necessary gap, the dashboard's class, calendar and Cookbook information, was corrected.
