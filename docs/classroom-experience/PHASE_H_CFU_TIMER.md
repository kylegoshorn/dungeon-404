# Phase H — CFU countdown (no redesign)

The CFU workspace, question selection, visualisation, H.A.L.L. and the library are unchanged. This phase adds:

| Requirement | How |
|---|---|
| Default 30 s, presets 15/30/45/60 | A **Countdown** group at the top of CFU (default 30 s, remembered on the device). Applies to single saved questions and Quick Check / Poll. Objective sets keep 90 s for three questions; reflections keep their 60 s bonus window and stay open until the teacher ends them. The server refuses any other value (`timerSeconds`). |
| Server-authoritative, synced, correct after reconnect | The deadline is `live_questions.expires_at` from the database clock (unchanged since migration 002), and the server refuses late submissions. Clients only correct for clock skew, re-measured on every snapshot, so a reconnecting iPad shows the right time. A 250 ms latency allowance stops a 15 s timer from showing 16 s. |
| Visible on teacher view, projector and student iPads | The same `Countdown` component on all three, large, with a red last-5-seconds state. |
| Results hidden until expiry or teacher reveal | Unchanged rule: a scored check cannot be revealed while open (`reveal` still requires ending responses). |
| Automatic reveal on expiry | `expire()` now reveals every scored check (multiple choice / true-false) at the deadline, quick checks included. Previously only saved-bank questions did. |
| Early reveal | New control **Reveal now (ends responses)** (`reveal_now`), for single questions and objective sets: ends responses and reveals in one step. |
| Clear expired state | Each view shows **⏱ Time’s up** at zero, or **Responses ended** when the teacher ended early. The teacher view refreshes itself at zero. |
| No duplicate session or response | Responses were already unique per student, round and attempt (duplicates refused). New: repeating the same launch within 8 seconds (double tap, a retry after a lost response, a second device) returns the running session instead of archiving it and starting a duplicate. A different question still replaces the current one as before. |

## OASIS CFU library
`db/curriculum/OASIS_CFU_Question_Bank_All_Grades.json` is **byte-identical** to the OASIS repository's `curriculum/OASIS_CFU_Question_Bank_All_Grades.json`: same SHA-256 (`b16facd4…4fe1`), 115 lessons, 345 objective questions and 115 reflections = **460**, plus the 4 Day 15 observation cards. `tests/cfu.test.ts` verifies every question against the file. Nothing is missing, so **no import was needed**. The existing `ensureCurriculum` seeding is already idempotent and curriculum-only.

### Exact counts (from the source file, and verified question by question in the database by `tests/cfu.test.ts`)

Each question in the source has a type, a prompt, answer options and the correct answer. The source has **no explanation field**, so there are no explanations to compare. `tests/cfu.test.ts` checks for every one of the 460 questions:
- grade, lesson number, pacing day, world and world group;
- lesson title and objective;
- question order, type and prompt;
- choices and correct choice.

The 4 Day 15 observation cards are separate (`source_key` not `pacing-v1:`). Lessons link to curriculum days through `curriculum_links` (`kind='cfu'`), unchanged.

| Grade | Lessons | Multiple choice | True/False | Reflections (short response) | Total |
|---|---|---|---|---|---|
| 6 | 37 | 74 | 37 | 37 | 148 |
| 7 | 38 | 76 | 38 | 38 | 152 |
| 8 | 40 | 80 | 40 | 40 | 160 |
| **All** | 115 | 230 | 115 | 115 | 460 |

| Grade | World | Lessons | Questions (incl. reflections) |
|---|---|---|---|
| 6 | Boot Sector | 12 (L1–L12) | 48 |
| 6 | Boot Sector — BOSS BATTLE 1 | 1 (L13–L13) | 4 |
| 6 | Code Caverns | 15 (L14–L29) | 60 |
| 6 | Code Caverns — BOSS BATTLE 2 | 1 (L23–L23) | 4 |
| 6 | Nexus Heights | 7 (L30–L36) | 28 |
| 6 | Nexus Heights — BOSS BATTLE 3 | 1 (L37–L37) | 4 |
| 7 | Boot Sector | 12 (L1–L12) | 48 |
| 7 | Boot Sector — BOSS BATTLE 1 | 1 (L13–L13) | 4 |
| 7 | Code Caverns | 14 (L14–L28) | 56 |
| 7 | Code Caverns — Required Assessment | 1 (L21–L21) | 4 |
| 7 | Code Caverns — BOSS BATTLE 2 | 1 (L29–L29) | 4 |
| 7 | Nexus Heights | 8 (L30–L37) | 32 |
| 7 | Nexus Heights — BOSS BATTLE 3 / FINAL EXAM | 1 (L38–L38) | 4 |
| 8 | Boot Sector | 7 (L1–L7) | 28 |
| 8 | Boot Sector — BOSS BATTLE 1 | 1 (L8–L8) | 4 |
| 8 | Code Caverns | 14 (L9–L22) | 56 |
| 8 | Code Caverns — BOSS BATTLE 2 | 1 (L23–L23) | 4 |
| 8 | Nexus Heights | 12 (L24–L35) | 48 |
| 8 | Nexus Heights — REQUIRED SHARED PROJECT | 4 (L36–L39) | 16 |
| 8 | Nexus Heights — BOSS BATTLE 3 | 1 (L40–L40) | 4 |

Per lesson: {'3 objective + 1 reflection': 115}
Types in the file: {'multiple_choice': 230, 'true_false': 115}


## Verification
- `tests/cfu-timer.test.ts` (5 tests):
  - presets, and the server refusing other values;
  - database deadlines of 15 / 30 / 45 s;
  - results hidden while open, duplicate response refused, late answer refused, automatic close and reveal;
  - early reveal;
  - double launch returns the running session, while a different launch still replaces it.
- Existing `tests/cfu.test.ts` and `tests/automation.test.ts` pass unchanged (12/12).
- Browser: `scripts/qa/cfu-timer-browser.mjs` (4 checks):
  - presets and the 30 s default;
  - the 15 s countdown on the teacher view, projector and a student's device;
  - "Time’s up" on all three, with the results revealed;
  - early reveal.

  **Passes in Chromium and WebKit, iPad portrait and landscape (browser emulation).** Classroom Wi-Fi latency and physical iPads are not tested here.
