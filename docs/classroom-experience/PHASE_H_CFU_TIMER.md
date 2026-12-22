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
