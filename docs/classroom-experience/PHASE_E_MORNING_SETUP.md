# Phase E — Morning Setup

**Where:** the Morning Setup quick menu (`/teacher/display`). Everything that worked before still works: grade cards, the lesson dropdown with ‹ Prev / Next ›, the Custom one-off display, Save for Today Only / Save Lesson Permanently inside Custom, Lock in today, Unlock → Save & lock again, Save guidance permanently, the school-day selector (normal, Wednesday, two-hour delay, no school), pacing controls, projector selection and the timer.

## Workflow (one screen per grade)

1. **Open Morning Setup.** One card per grade (6th, 7th, 8th).
2. **Private notes on top.** Each card starts with the selected lesson's Cookbook notes: reminders, demonstration, common mistakes, materials, what worked, improvements, permanent knowledge. Use **Add notes / Update notes** to change them, **After teaching: quick reflection** to record how it went, and **Open in Cookbook** for the full lesson.
3. **Choose the lesson** from the Instructional day dropdown, or with ‹ Prev / Next ›. Today's pacing assignment is preselected. Notes follow the selected lesson.
4. **Edit display content** (optional). The Bell Work question, expected answer (private), grading guidance (private), objective, plan, success criteria, standards, Turn In, location and resources are all editable.
5. **Choose a save scope:** **Today only** (default; today's displays; curriculum unchanged), **Current quarter** (every class of the grade for the rest of the quarter), or **Permanent curriculum**. If a this-quarter version exists, choose explicitly whether it follows the permanent change.
6. **Preview.** The "Selected lesson preview" shows exactly what students will see, edits included. Private notes never appear in it.
7. **Confirm and lock.** The button reads **Save (scope) & lock in today**. It confirms, saves the edit in the chosen scope, then locks and publishes every period of the grade (existing Bell Work rules, schedules, 6th-grade Typing.com).

## Rules preserved

- Lock still refuses when Bell Work already exists today or the day has no instruction. It rechecks the authoritative schedule on the server.
- Today-only edits lock as a customized display of **the same curriculum lesson**: the pacing entry is recorded as published, and the curriculum, quarter version and template are unchanged.
- Current-quarter and permanent edits are saved first, then locked. A permanent save creates a new curriculum version. The lock uses that new version, and an older version is refused ("Lesson changed").
- **Batch "lock all grades":** a card whose edits use Current quarter or Permanent drops out of the batch and must be locked from its own button. That keeps the save-then-lock order explicit.
- Private notes are not part of the display, the Bell Work snapshot, the projector or student pages. Tests and the browser check confirm this.

## Limitation

Save-then-lock runs as two server actions. If the lock fails after a successful quarter or permanent save (for example Bell Work was opened from another device meanwhile), the saved version stays and the screen shows the lock error. Nothing is published twice and no history changes.

## Verification

- `tests/morning-setup-scopes.test.ts`: 4 tests covering the three scopes through `lockGradeDay`, stale-version refusal, note privacy in the display and Bell Work snapshot, and UI ordering.
- `scripts/qa/morning-scopes-browser.mjs`: 6 checks. Passes in Chromium and WebKit at iPad portrait and landscape (**emulation**).
- The existing `scripts/qa/morning-setup-browser.mjs` still passes (Chromium desktop and tablet, WebKit tablet).
