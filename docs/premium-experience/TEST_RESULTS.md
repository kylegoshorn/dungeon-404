# Final release corrections: test results (December 23, 2026)
The full post-correction regression, the counts and the negative tests are in **`FINAL_CORRECTIONS.md` § Regression results**.
- PGlite: 621 tests, 543 / 0 / 70 / 8.
- PostgreSQL 17: 621 tests, 591 / 0 / 22 / 8.
- Browser matrix: 76 / 76 on the first pass.
- Launch rehearsal: 104 / 104.
- Backup rehearsal: 53 / 53.
- tsc clean, build success, audit 0.

Every browser result is emulation, not a physical iPad.

---

# Premium Experience Sprint: test results (December 22, 2026)

**Emulation vs physical:**
- Every browser result below is Playwright emulation (Chromium 158 and WebKit 26.6 on Linux) at desktop 1440×900, iPad portrait 768×1024 and iPad landscape 1024×768.
- WebKit runs through a local HTTPS proxy so that Secure cookies work.
- None of this is a physical iPad, iPad Safari, VoiceOver, school Wi‑Fi, the projector or classroom audio. Those are in `PHYSICAL_ACCEPTANCE_CHECKLIST.md` and remain **unverified**.

| Check | Result | Baseline at 2471c04 |
|---|---|---|
| TypeScript `tsc --noEmit` | clean | clean |
| `next build` | success | success |
| `npm audit` (all and `--omit=dev`) | 0 vulnerabilities | 0 |
| PGlite full suite (`npm test`, 114 files) | **621 tests: 543 pass, 0 fail, 70 skipped, 8 todo** | 619: 541 / 0 / 70 / 8 |
| PostgreSQL 17 full suite (file by file, one database per test) | **621 tests: 591 pass, 0 fail, 22 skipped (opt‑in benchmarks), 8 todo** | 619: 589 / 0 / 22 / 8 |
| Browser matrix (15 scripts × engines × viewports) | **76 / 76 after rerun; 75 / 76 on first pass (1 intermittent, below)** | 76 / 76 after fixes |
| Before/after capture (20 views × 4 configurations) | 80 / 80 before, 80 / 80 after | — |

The 2 new tests are in `tests/premium-toolbar.test.ts`: the display‑link states; and toolbar structure with all channels kept.
Skips and TODOs are unchanged: PostgreSQL‑only tests on PGlite, opt‑in benchmarks, and physical‑only TODOs.

## Test changes (none weakened)
- **TCHR‑03** (`tests/classroom-acceptance-teacher-grading.test.ts`).
  - Before: a regex for the literal `onClick={()=>show('music')}>Music</button>`.
  - After: the Music control is an entry of the channel list (`['music','Music',`), and the list renders `onClick={()=>{show(id)`.
  - It checks the same control with the same strength.
- **`scripts/qa/unified-cockpit-browser.mjs`.**
  - Channels are chosen through the "On screen" popover; "Open Projector" became "Open Display".
  - All assertions are kept: one reused window, correct display route per channel, no extra window, the toolbar shows the current channel, and closed‑window detection.
  - **Strengthened:** after reloading the teacher page with the display open, the status must now read "Display live". The old check accepted "Projector connection unknown".

## Intermittent failures (investigated)
| Where | Symptom | Investigation | Conclusion |
|---|---|---|---|
| `morning-setup-browser`, Chromium desktop (matrix first pass) | `Confirm All Lessons` click (line 79, right after a reload) timed out at 30 s. Playwright had found the button visible, enabled and stable and dispatched the click. | Solo reruns: 3 / 3 pass. The other 5 configurations of this script passed in the same matrix. The matrix ran concurrently with the PG17 suite, so CPU was saturated. No overlay intercepted the click, which Playwright would have reported. The page under test (Morning Setup) has no premium change apart from shared CSS. | Load‑related server‑action latency, not a UI defect. The test was not changed. |
| `unified-cockpit-browser`, WebKit desktop (during development) | `waitForFunction` timeout at the timer step (line 48). | An identical rerun passed, and the full matrix run passed in all 6 configurations. | Intermittent timing under load. Watch it; the test was not changed. |

## Files
- Matrix summary and per‑run logs, PGlite and PG17 summaries: in the review package under `evidence/`.
- Before/after: `evidence/screenshots/{before,after}/<config>/*.jpg`; curated side‑by‑sides in `docs/premium-experience/screenshots/`.

## Final design specification verification (December 23, 2026)
After the authoritative Phase L–R requirements arrived (`REQUIREMENT_MATRIX.md`), one correction was made: the dashboard "at a glance" strip in `src/app/teacher/page.tsx` and `home.css`. One attempted change, moving the Teach Live selector inside the seating component, was reverted rather than editing a test.

| Check after the correction | Result |
|---|---|
| `tsc --noEmit`, `next build` | clean, success |
| PGlite full suite | **621 tests: 543 pass, 0 fail, 70 skipped, 8 todo** |
| Unit tests touching the dashboard, Teach Live and navigation (`teach-live-excuse`, `navigation`, `premium-toolbar`, `classroom-acceptance-teacher-grading`, `classroom-practicality`, `east-time`) | 40 / 40 pass |
| Browser: `teach-live-browser` ×6, `unified-cockpit-browser` ×6, `enrollment-browser` ×4, `class-selection-browser` ×4, `morning-setup-browser` ×6 | **26 / 26 pass** on the final code |
| After capture (80 views) re‑taken | PASS |
| H.A.L.L. hit test (`/crawler/preferences`, WebKit 1024×768) | The point under the card resolves to the page's fieldset, so taps pass through |
| PostgreSQL 17 | Not re‑run. No database, query‑semantics or migration change; the one new query is a read‑only `select` on `curriculum_quarters`, with a fallback when the table is missing. The last full PG17 run (621 / 591 / 0) stands. |

**Morning Setup intermittent, revisited.** The script passed 6 / 6 on the final code with no concurrent load, plus 3 / 3 solo reruns earlier. The single failure occurred only while the PG17 suite saturated the CPU. Conclusion: test‑environment load causing server‑action latency; **not an application defect**. The test is unchanged.
