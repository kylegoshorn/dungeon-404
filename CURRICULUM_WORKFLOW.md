# CURRICULUM_WORKFLOW — the quarterly curriculum engine (Sprint 18)

The pacing guide drives the school day. Choose a class period, see today's suggested lesson, review it, make temporary edits if needed, then **Publish Display + Bell Work**. Each class period moves at its own pace.

> **Status: preview only** (branch `feature/curriculum-engine`). This needs two migrations, `011_curriculum_engine.sql` and `012_mission_timer.sql`, which are **not applied** to the hosted database. Until they are, every page in this guide shows an "Unavailable · migration … requires approval" notice. Nothing else changes.

> **Verified on the teacher's real workbook** (`Computer_Science_Pacing_Guide_Final.xlsx`, SHA-256 `f5e1b19e…0e430`), on a local throwaway database. The workbook itself is not in this repository, which is public. The first attempt found format differences that the synthetic fixture did not have; see §1, "What the real workbook needed". Those are fixed and covered by `tests/curriculum-real-format.test.ts`, which uses fictional content.

| Where | What |
|---|---|
| Learning → **Pacing Guide & Curriculum** `/teacher/curriculum` | Upload the workbook, review, apply, see import history, download the original |
| Learning → **Class Pacing & Today** `/teacher/pacing` | One class at a time: today's lesson, publish, and pacing changes |
| `/teacher/curriculum/dashboard` | Quarterly Pacing Dashboard: every class side by side, plus the Boss alignment preview |
| `/teacher/curriculum/item?id=…` | One curriculum item: content, version history and linked resources (CFU, Code.org, slides, and so on) |
| Administration → **Mission Timer** `/teacher/timer`, projector `/display/timer` | Classroom countdown timer (separate from Bell Work) |

---

## 1. Upload or update the pacing guide

1. Open **Pacing Guide & Curriculum** and choose the `.xlsx` file. The app reads the file **as data only**:
   - Formulas, macros, scripts and external links are never run. A formula cell uses its saved value, and you get a warning.
   - Limits: 4 MB file, 24 worksheets, 3,000 rows, 80 columns, plus ZIP-size and compression limits. Encrypted workbooks are refused.
   - The original file is kept unchanged. **Original file** downloads it again.
2. **Review** (nothing is saved yet). The review screen shows:
   - Quarter: start, end, days off, the instructional-day count, and the count the workbook states.
   - Each grade: numbered days, flex, makeup, optional project, wrap-up, and Bell Work counts by opening type.
   - Warnings: duplicates; weekend, day-off or out-of-quarter dates; dates out of order; Bell Work with no question; missing content; calendar conflicts.
   - Every row marked **New**, **Unchanged** or **Updated**, with a field-by-field comparison for updates.
   - Existing items that are not in this workbook. These are never deleted. You choose whether to retire them.
3. Choose the grades to apply. For each row, you can:
   - Change the **opening type**: required written Bell Work, optional written, Typing.com, other activity, or none.
   - Choose a decision: *Create*, *Update the matched item (keeps its history)*, *Keep the existing version*, *Treat as a new item*, or *Skip this row*.
4. **Apply**. You get a receipt, and an entry is written to the audit history.

**Stable IDs and re-importing.** Each item gets a curriculum ID that does not depend on its date, day number, title or row. On re-import, rows are matched in this order:
1. Same ID
2. Identical content
3. Same title
4. Nearest same title
5. Similar title within one position

Weaker matches are flagged for review. Re-uploading the same workbook gives *all unchanged, 0 new*. An update creates a new item version; **published snapshots, Bell Work questions and student responses are never changed**.

**Columns read:** Done, Date, Day #, World, Lesson / Activity, Opening Routine, Bell Work, Success Looks Like, Learning Objective, Main Lesson, Assessment / Assignment, Standards — What This Means for Me, and Teacher Notes (private).
- Optional columns are accepted when present: Location / Room, Materials, Slides, Vocabulary and similar.
- Blank cells stay blank; nothing is made up.
- **Teacher Notes never reach the projector or student devices.**
- A location can come from a Location/Room column or from "Location:" / "LGI" in the notes. It appears in large type on Today's Lesson, the Command Center and the projector.

**Opening types**
- **6th grade:** Typing.com. Never counted as missing Bell Work.
- **7th grade:** 35 written Bell Work days. Orientation, midterm and final are "other" (no required response). The wrap-up is optional.
- **8th grade:** 40 written days.
- Non-response days create no required records and never increase the grading denominator.

**Real workbook results** (preview, then apply, on a local database)

| | Numbered days | Flex | Opening |
|---|---|---|---|
| Quarter | Jan 5 – Mar 10, 2027; days off Jan 18 (MLK Day), Feb 3, Feb 15; **44 instructional days** (the workbook states 44) | | |
| 6th | 43 (makeups 18, 25, 32, 33; Day 42 "if needed"; Day 43 on Mar 10) | Mar 9 flex row | Typing.com 41, N/A 3 (Days 1–3) |
| 7th | 38 (Day 38 Final Exam + Boss Battle 3 on Mar 2) | 6 open days (Mar 3–10); the undated wrap-up row is suggested for Mar 3 | 35 written, 3 no-response (orientation, midterm, final), wrap-up optional |
| 8th | 40 (Day 40 Boss Battle 3 on Mar 4) | 4 open days (Mar 5–10) | 40 written |
| Total | **121** | 123 items saved | 246 formula cells read as stored values; none evaluated |

Warnings on the real file: none. Notes only:
- the formula cells were read as stored values;
- the empty "Additional Flex / Schedule Buffer" label row was skipped;
- each grade's open flex days are listed.

LGI room is detected from Teacher Notes on 7th Days 27 (Feb 12) and 28 (Feb 16).

**What the real workbook needed.** These are fixed in the importer:
- Its XML uses namespace prefixes (`<x:sheet>`), a byte-order mark and absolute part paths. Excel Online and the Open XML SDK save files this way. The first upload was refused with "no worksheets".
- Day # is text: `Day 1`.
- No-response openings are written `N/A`, `N/A — orientation` or `N/A — exam day`.
- Days off are a column under "DAYS OFF THIS QUARTER", and "January 18 · MLK Day" is noted elsewhere on the sheet.
- 7th and 8th flex days are open dates, not rows. The pacing plan and dashboard now count them, and the pacing page labels them **Open flex day**.
- Location notes read `LOCATION: LGI room — Podcast Day 2…`; the badge shows just "LGI room".
- A flex row listing "Makeup, Review or Extension" is a flex day, not a makeup day.
- An unchecked Done box no longer counts as row content.

Sixth-grade pacing preserved:
- Makeup days: 18, 25, 32, 33.
- Feb 24: Day 34, Design Process L14. Feb 25: Day 35, L16.
- Feb 26 and Mar 1: Days 36–37, Intro App Lab. Mar 2: Day 38, App Planning.
- Mar 3–5: Days 39–41, App Creation. Mar 8: Day 42, App Creation Day 4 (if needed).
- Mar 9: flex. Mar 10: Day 43, Boss Battle 3 + wrap-up.

Seventh-grade podcast: Day 26 (listen and plan); Day 27 on Feb 12 and Day 28 on Feb 16 are in the **LGI room**.

### Revised workbook → update class plans (Sprint 19)

When you upload a revised pacing guide, the review page first shows **What this revised workbook changes**, per grade:
- new lessons and updated lessons (with the changed fields);
- lessons no longer in the guide, which you may retire;
- changed Bell Work questions and changed classroom locations;
- changed project lengths, for example *App Creation: 4 → 3 days*;
- whether the guide uses more dates than the quarter has;
- which class plans are affected.

**Applying updates the curriculum only.** Class plans change afterwards, class by class, on **Pacing Guide & Curriculum → Update class plans** (`/teacher/curriculum/reconcile`). The pacing page also shows a notice when a class has changes waiting.

For each class period you see the suggested changes:
- **New lesson**, placed in guide order;
- **Retired from guide**, which becomes *skipped* and stays in the history;
- **Renamed / changed**;
- **Guide order**, for upcoming lessons the guide has moved.

Tick the changes you want for that class and press **Preview**. The preview shows every future date that moves, the open instructional days and planned flex days left, and any lessons that no longer fit before the quarter ends. Then press **Confirm** to apply.

Each class is separate. For example, a new sixth-grade makeup day can go to Period 5 now and to Period 7 later, or never. Reconciliation follows these rules:
- **History is fixed.** Completed, skipped and published lessons, published displays, Bell Work questions and snapshots, student responses, grades and deadlines are never changed. A new lesson that belongs before the class's current progress is placed next, never in the past.
- **Confirmation and version checks.** Applying needs the preview's plan version and your confirmation. If the plan changed in between, it asks you to preview again.
- **Idempotent.** Re-importing the same workbook proposes nothing. Once a change is applied, it is not proposed again.

Checked against your real workbook, in a throwaway database (the file is not in the repository):
- Re-importing it unchanged: 123 / 123 rows unchanged, 0 proposals for any class.
- A simulated revision (one more sixth-grade makeup day and a changed seventh-grade question) was detected.
- Applying it to one of two sixth-grade classes re-dated 25 upcoming lessons. It warned that 1 lesson no longer fits but could fit by converting the planned flex day. The other class and the completed days were unchanged.
- Automated test: `tests/curriculum-reconcile.test.ts`.

## 2. Daily use: today's lesson

**Sprint 19: start in Today's Classroom (`/teacher`).** It shows the same lesson card as Class Pacing, with the same Preview → Publish → Mark complete actions. Next to it you get the live Bell Work counts, attendance, the classroom phase buttons, the Mission Timer and quiet mode. Every confirmation names the class it applied to. Class Pacing below is still where you change the plan (postpone, skip, insert, move).

1. Open **Class Pacing & Today** and choose the class tab. The class you pick is remembered. The first time, select **Create this class’s pacing plan**.
2. **Today** shows the suggested lesson: day label, location badge, opening type, Bell Work question, objective and assessment. **Previous** and **Next** sit beside it.
3. Choose **Preview display** to see exactly what students will see, or **Customize first (temporary edits)** to change today's display only. The curriculum is not changed.
4. Choose **Publish Display + Bell Work**. For Typing.com or other non-written days, the button reads **Publish display (no written Bell Work)**.
   - The projector and student devices show the **same snapshot**.
   - Bell Work opens 15 minutes before the bell. The on-time deadline is bell + 3 minutes, and late work is accepted until class ends.
   - Times use the school clock (America/Indiana/Indianapolis). The standard, Wednesday and two-hour-delay schedules for periods 8.1, 8.2, 7.3 and 7.4 are built in.
   - **6th-grade bell times have not been provided. Set them in the Bell Work schedule before publishing sixth-grade Bell Work.**
5. After class, choose **Mark complete…**. It previews any date changes and asks you to confirm. **Nothing is ever completed automatically by date.**
6. **Classroom phases (Sprint 19).** Before class → Bell Work → Instruction → Independent work → Check for understanding → Project work → Cleanup.
   - The projector changes its layout when you press a phase, and only then.
   - Phases never change Bell Work deadlines or the Mission Timer.
   - Each change is audited.
   - A new school day starts at "Before class".

Display modes:
- **Automatic:** the lesson as written.
- **Customized:** your temporary edits for today.
- **Manual:** inserted days, such as flex or review, that have no curriculum lesson.

## 3. Independent pacing and flex days

Each class period has its own plan. Moving one class never moves another. In the plan table, pick an action for a row, then **Preview**.

| Action | What it does |
|---|---|
| Mark complete | Records the completion date |
| Repeat next day | Teaches the lesson again tomorrow; later lessons shift |
| Postpone one day | Later lessons shift by one instructional day |
| Skip… | Requires confirmation; history keeps a record of the skip |
| Insert makeup / review / flex day after | Adds a day; later lessons shift |
| Move to a date… | Moves the lesson to a date and re-flows the rest |
| Not needed → flex day | For example, the optional project day or App Creation Day 4. Becomes flex time; **no dates move** |
| Closure / snow day | Adds a day off for this class and shifts the plan |

**Preview shift** lists every date that would change before you choose **Apply**.
- If lessons run past the end of the quarter, they keep their order with no date, and a warning says *no longer fits*.
- Completed, skipped and published days are frozen, so history is never rewritten.
- If two screens change the same plan, the second change is refused and asks you to refresh.

## 4. Dashboard, Boss checkpoints and connections

**Quarterly Pacing Dashboard**
- One card per class period: lessons, flexible time, pace (days behind or ahead of the plan), conflicts, upcoming assignments and Boss Battles.
- "Behind" counts past planned days not yet marked complete.

**Boss checkpoint alignment** (preview only)
- Curriculum days: 6th 13/24/43, 7th 13/29/38, 8th 8/23/40.
- These are compared with the game's encounters in weeks 3, 6 and 9, and differences are listed.
- **Nothing changes:** XP, levels, Boss eligibility, loot, keycards and achievements stay the same. Boss completion still requires verified academic evidence.

**Connections** (curriculum item page)
- Link an existing CFU lesson for the same grade, or an `https://` resource: project, mini-challenge, quiz, Boss, Canvas, Code.org, slides or other.
- The CFU bank is not copied, and no IDs are invented.

**Grading**
- Gemini exports still use the published snapshot's lesson, week, actual question and approved guidance only.

## 5. Mission Timer

- Presets: 1, 2, 3, 5, 10, 15, 20 and 30 minutes, or a custom time up to 180 minutes.
- Controls: Start, Pause, Resume, +1 min, +5 min, Reset. An optional label appears on the projector.
- The server stores the timer:
  - Refreshing the page, a second device and `/display/timer` all show the same countdown.
  - If two screens give different instructions at once, the second is refused.
- **Full screen** on the projector shows H.A.L.L. lines that change with the timer's state.
- The optional end-of-timer chime plays only on the projector, and is silent when the class is in quiet mode. Reduced motion turns off the animations.
- The timer is **separate from Bell Work**: it never reads or changes a Bell Work deadline.
- The lesson projector has a **Mission Timer** button.

## 6. Activating on the hosted database (separate approval required)

> **Sprint 19:** both steps below are now one guarded command: `bash scripts/activate.sh status`, then `phase1 prepare|migrate` (pinned to `181190b`) and, after its own approval, `phase2 prepare|migrate` (pinned to `576a381`). See [ACTIVATION.md](ACTIVATION.md). The manual steps below describe what Phase 2 automates.

`scripts/hosted-upgrade.sh` is the approved Sprint 17 procedure. It accepts **exactly** the nine approved migration files and refuses any other file, so it refuses this branch. That is intended. Activation is two separate steps:

**Step A: Sprint 17 (already approved).** Run it from commit **`181190b`**. `staging` now includes 011 and 012, so the script refuses it, just as it refuses this branch:
`git checkout 181190b && bash scripts/hosted-upgrade.sh prepare`, then `… migrate`.

**Step B: Sprint 18 (needs its own approval).** Only after Step A has succeeded and the teacher approves 011 and 012:

| File | SHA-256 |
|---|---|
| `011_curriculum_engine.sql` | `750fe6685e9aede9240e491c3ce3f33b81c586b4eb3b9b02b4b09c24755f6cc4` |
| `012_mission_timer.sql` | `6c7610173f761bc8bcc1b5180346dabfe4f08424f327510cf53bf38d9b9f3c60` |

Both files are additive: new tables only, RLS on, and Data API (`anon` / `authenticated`) access revoked. They change no existing table.

1. **Read-only pre-check.** `schema_migrations` must list exactly the 13 files of the Sprint 17 state, and the tables `curriculum_items` and `mission_timers` must not exist.
2. **Backup and restore check (teacher's computer, PostgreSQL 17).**
   - `pg_dump -Fc` the project using the Session pooler connection string.
   - `pg_restore` it into a local PostgreSQL 17 database.
   - Confirm that row counts and `schema_migrations` match the hosted database.
3. **Rehearse on the restored copy.** From a checkout of the approved commit, run:
   `DATABASE_URL=<local restored copy> AUTO_MIGRATE=false npm run db:migrate`
   It must print `Applied migrations: 011_curriculum_engine.sql, 012_mission_timer.sql` and nothing else.
4. **Apply to hosted.** Run the same command with the hosted URL. The runner applies both files in one transaction, under an advisory lock.
5. **Post-check.**
   - RLS is on for the 8 new tables.
   - There are 0 `anon` / `authenticated` grants.
   - The new tables are empty.
   - Existing record counts and the Bell Work checksum are unchanged.
6. **Rollback.** Restore the backup. If the tables are still empty, an alternative is to drop the 8 new tables and delete the two `schema_migrations` rows.

`AUTO_MIGRATE` stays `false`. Step B has been rehearsed locally in the scenario `curriculum_activation` of `scripts/rehearse-migrations.ts`:
- Starting point: the Sprint 17 state with a published lesson and an answered Bell Work.
- Result: only 011 and 012 were applied, and records, the Bell Work checksum and the published snapshot are unchanged.

## 7. Known limitations

- Boss alignment on the real dates (preview only):
  - 6th: Days 13 and 43 align with weeks 3 and 9. Day 24 falls in week 5, but the game's encounter is week 6.
  - 7th: Days 13 and 29 align. Day 38 (Mar 2) falls in week 8, not week 9.
  - 8th: Days 8, 23 and 40 fall in weeks 2, 5 and 8, but the game's encounters are weeks 3, 6 and 9.
  - These are reported, not changed.
- Re-importing updates curriculum items. Existing class plans pick up the changes only through **Update class plans** (Sprint 19), class by class, after a preview.
- 6th-grade bell times must be entered by the teacher.
- iPad checks used Playwright's *iPad Pro 11* emulation in Chromium, not a physical iPad or Safari.
