# Phase D — The Anarchist's Cookbook ("Your personal teaching playbook")

**Where:** Curriculum & Pacing → The Anarchist's Cookbook (`/teacher/cookbook`). Teachers and administrators only.

The Cookbook replaces the Google Sheets pacing and planning workflow. It reuses the existing curriculum engine: the workbook import (CSV/XLSX formats unchanged), curriculum items and their versions, class pacing plans (`pacing_entries` with `previewOp`/`relay`), the grade display services, and the Phase C academic calendar.

## What a teacher can do

| Need | How |
|---|---|
| See a grade's sequence | Choose a grade (6th/7th/8th). The list shows position, curriculum ID, instructional date, week (W1–W9), status (Planned / Published / Taught / Skipped), and markers for private notes and this-quarter edits. |
| Find a lesson | Filter by world (1–3), week (1–9) and status, or search by title or curriculum ID. |
| Reorder | Drag the ⠿ handle (mouse or touch). Alternatives: focus the handle and press ↑/↓, or use the ↑/↓ buttons. Only upcoming lessons move: taught, skipped and published lessons are locked (🔒). |
| Choose where an order applies | **This quarter only** (every class plan of the grade), **Permanent curriculum only** (future quarters and years), or **Both**. |
| Check before saving | **Preview changes** lists each class's date changes and any lessons that no longer fit before the quarter ends. **Save new order** needs that preview (server token). |
| Undo | Recent sequence changes → **Undo…** → preview → **Confirm undo**. Lessons taught since then stay in their place. |
| Private notes (top of the editor) | Seven sections: teaching reminders, demonstration instructions, common mistakes, materials, what worked, improve next quarter, permanent knowledge. Every save keeps the previous version. Saves are conflict-checked across devices. |
| After teaching | Quick dated reflection, optionally tied to a class period. |
| Edit what students see | Title, objective, success criteria, Bell Work question, agenda, Turn In, resources, standards, location. Expected answer, grading guidance and workbook teacher notes are marked **Private**. **Preview classroom display** shows the projector view. |
| Choose a save scope | **Today only** (chosen classes' display today; curriculum unchanged; reuses `saveToday`). **Current quarter** (stored per quarter in `cookbook_quarter_lessons`; used when displays are built for the rest of the quarter). **Permanent curriculum** (reuses `saveLessonPermanently`: a new curriculum version plus the template). If the lesson has a this-quarter version, the teacher must choose: *also use the permanent change this quarter* or *keep this quarter's version*. |
| Back up / export | Private JSON backup (notes, reflections, curriculum content). Shareable sequence CSV (no notes, answers or guidance; formula cells are neutralised). Restoring notes from a backup is previewed first and is idempotent. Format: `COOKBOOK_FORMAT.md`. |

## Guarantees

- **Stable identities.** Reordering changes `pacing_entries.position` and `planned_date`, and for permanent changes `curriculum_items.sequence`. It never changes ids. Bell Work sessions, expected answers, grading guidance, CFU links (`curriculum_links`), resources, notes (keyed by the curriculum key) and student records stay attached.
- **History is never rewritten.** Completed, skipped and published entries are frozen (`movableFrom`). Permanent edits create a new version: published displays, opened Bell Work snapshots, responses and grades keep their own copies.
- **Consistency.** A grade-wide reorder applies only when every class plan of the grade has the same sequence. Otherwise it is refused, with a pointer to Class Pacing.
- **Privacy.** Cookbook notes and reflections are read only by `src/lib/cookbook/server.ts` for the owning teacher. They are never part of `publicLesson`, the projector, student pages, student APIs or the CSV. Tests check this, and the browser check confirms it on `/display` and in the CSV.
- **Permissions.** Teacher/admin only (`assertRole`). Grade access uses `assertGrade`. Another teacher cannot read or change your notes. Writes are rate-limited and audited (`cookbook.*`).

## Database (migration 102, additive)

`cookbook_notes`, `cookbook_note_versions`, `cookbook_reflections`, `cookbook_quarter_lessons`, `cookbook_sequence_changes`. Row-level security is enabled and `anon`/`authenticated` have no grants. No existing table is altered. Without migration 102 the page shows a "pending review" notice, and Pacing and the Lesson Library keep working.

## Verification

- `tests/cookbook.test.ts`: 9 tests covering the pure reorder model and helpers, view, quarter reorder plus undo, refusals (history, differing plans, other teacher), permanent/both plus undo, private-note privacy and versioning, the three save scopes including the quarter choice and display overlay, and backup/restore.
- `scripts/qa/cookbook-browser.mjs`: 12 checks. Passes in Chromium and WebKit at iPad portrait 768×1024 and landscape 1024×768. **This is browser emulation, not a physical iPad.**

## Known limitations

- Drag and drop is disabled while a filter is active (the up/down buttons still work), so a filtered view cannot drop a lesson into a hidden position.
- Week and world come from the pacing dates (five instructional days per week), like the existing Pacing Dashboard.
- Undoing a permanent reorder restores the master sequence numbers recorded at that time. Lessons imported afterwards keep their own numbers.
