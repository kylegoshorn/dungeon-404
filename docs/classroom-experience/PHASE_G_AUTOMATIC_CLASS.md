# Phase G — One authoritative schedule for automatic class selection

**Source of truth:** `src/lib/classroom/current-period.ts`.
- `periodWindows` gives each class's start and end today, combining:
  - its saved schedule (standard / Wednesday / two-hour delay / custom types, dated overrides, no-school days);
  - the active season calendar holidays;
  - the quarter's days off;
  - an opened Bell Work session, which keeps the times it was opened with (prepared but unopened Bell Work moves with the schedule).
- All times are America/Indiana/Indianapolis (DST-safe via `schoolInstant`).
- `currentPeriod` (the class in session, or nothing on overlap) and `autoClass` (in session → next class today → none; never a guess on overlap) both read from it.
- Morning Setup's school-day selector writes the same schedule records, so a Wednesday or delay change there moves automatic selection everywhere.

**Where it is used**

| Surface | Behaviour |
|---|---|
| Teach Live | Toolbar link carries no class, so automatic selection applies. The selector above the seating chart shows Automatic / Manual override / Return to automatic. |
| CFU | No class or grade in the URL means CFU picks the scheduled class **and its grade**. The teacher can change the grade or the class (manual override, labelled) and return to automatic. |
| Projector pages (`/display`, `/display/timer`) | An explicit `?c=` from the projector remote always wins. Otherwise the class in session, else the last class. |
| Projector remote (top bar) | CFU on the projector uses the class shown on the CFU / Teach Live page, else the class in session. |
| Broadcast | No class-specific content (the music review is school-wide). The projector remote above it follows the same schedule. |
| Teacher home / scope default | Unchanged: `teacherScope` already defaults to `currentPeriod` when nothing is remembered. |

**Never a silent switch**
- An automatic choice is pinned into the URL (`?c=…&auto=1`). A refresh, or the 15-second Teach Live auto-refresh, never moves an open page to another class.
- When the schedule moves on, the page offers **Switch to P2**. On CFU it also says when a live check is still open.
- A pending action (unsaved seat arrangement, open Bell Work Excused selection, save in progress, or an open CFU) asks before switching. Declining leaves the page as it was.
- Manual overrides are labelled **Manual override** in orange. Automatic is green.

## Verification
- `tests/auto-class.test.ts` (pinned clocks):
  - standard Tuesday in session / passing time → next / after last class → none;
  - Wednesday;
  - two-hour delay override;
  - Saturday;
  - DST (EDT);
  - overlap never guessed;
  - manual vs pinned automatic (offers the switch, never switches), unknown id ignored, fallback.
- `scripts/qa/class-selection-browser.mjs`, against a local server started with `scripts/qa/clock-shift.mjs` at FAKE_NOW=2027-01-05T14:20:00Z (Tue 09:20 ET):
  - Teach Live automatic picks 8th P1, with the selector above the chart and no top-right indicator;
  - manual override and return;
  - a pending seat change asks before switching;
  - CFU automatic grade and class, manual override and return.
- **Passes in Chromium and WebKit, iPad portrait and landscape (browser emulation, not physical iPads).**
- `clock-shift.mjs` is QA-only. It refuses to load if `DATABASE_URL` or `VERCEL` is set or `DEMO_MODE` is not `true`.

Run locally:
```
QA_FIXTURE_LOCAL=1 node --experimental-strip-types scripts/qa/seed-morning-fixtures.ts
FAKE_NOW=2027-01-05T14:20:00Z NODE_ENV=production DEMO_MODE=true node --import ./scripts/qa/clock-shift.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3097
QA_ENGINE=chromium QA_VIEWPORT=landscape node scripts/qa/class-selection-browser.mjs
```

## Limitation
The class-selection browser check needs the clock-shift preload, so it is not in the generic CI browser matrix. It is run locally, and its server logic is covered in CI by `tests/auto-class.test.ts`.
