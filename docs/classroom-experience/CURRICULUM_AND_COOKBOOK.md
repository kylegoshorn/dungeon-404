# Curriculum import and Cookbook guide

**The Anarchist's Cookbook — Your personal teaching playbook** (Curriculum & Pacing → The Anarchist's Cookbook) replaces the Google Sheets workflow. It sits on the existing curriculum engine, so imports, pacing, Bell Work, CFU links and history keep working exactly as before.

## Importing curriculum
1. **Curriculum & Pacing → Import or Update Pacing Guide** accepts the same CSV/XLSX workbook formats as before; nothing about the format changed.
2. The import shows a preview: new, changed and retired lessons per grade. Apply it with the quarter name and dates.
3. Re-importing keeps lesson identities: the curriculum ID is the stable key. Teacher-edited fields are kept, with their workbook baseline recorded.
4. The OASIS CFU library (115 lessons, 460 questions, plus the 4 Day 15 observation cards) is already installed and verified; nothing needs importing.

## Daily use of the Cookbook
| Task | How |
|---|---|
| Find a lesson | Pick grade, then filter by world, week or status, or search title / curriculum ID |
| Reorder upcoming lessons | Drag the ⠿ handle, or use ↑/↓ (buttons or keyboard on the handle). Taught, skipped and published lessons are locked 🔒. |
| Choose where a new order applies | **This quarter only** (both classes of the grade), **Permanent curriculum only**, or **Both** |
| Save safely | **Preview changes** (per-class date changes; lessons that no longer fit) → **Save new order** |
| Undo | **Recent sequence changes → Undo…** → preview → confirm. Lessons taught since then stay put. |
| Private notes | Top of the lesson editor (and Morning Setup), in seven sections: reminders, demonstration, common mistakes, materials, what worked, improve next quarter, permanent knowledge. Every save keeps the previous version. |
| After teaching | **Quick reflection**: dated, optionally for one class period |
| Edit student-visible content | Title, objective, success criteria, Bell Work question, agenda, Turn In, resources, standards, location. **Private** fields (expected answer, grading guidance, workbook notes) are marked. **Preview classroom display** before saving. |
| Save scope | **Today only**, **Current quarter** or **Permanent curriculum** (same meaning as in Morning Setup). If the lesson already has a this-quarter version, a permanent edit asks: *also use the permanent change this quarter* or *keep this quarter's version*. |
| Back up | **Private JSON backup** (notes, reflections, content) and **shareable sequence CSV** (no notes, answers or guidance). Restoring notes is previewed and idempotent. Format: `COOKBOOK_FORMAT.md`. |

## What is protected
- **Stable identities.** Reordering changes positions and dates, never IDs, so Bell Work, expected answers, grading guidance, CFU links, resources, notes and student history stay attached.
- **History.** Published displays, opened Bell Work, responses and grades keep their own copies. Permanent edits create a new version.
- **Notes stay private.** They never appear on student pages, the projector, student APIs or the CSV.
- **Two classes, one plan.** A grade-wide reorder applies only when both classes of the grade share the same sequence; otherwise it points you to Class Pacing.

## Known limitations
- Drag and drop is off while a filter is active (↑/↓ still work).
- Weeks are counted as five instructional days, as on the Pacing Dashboard.
