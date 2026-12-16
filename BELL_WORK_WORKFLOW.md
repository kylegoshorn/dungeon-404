# Dungeon 404 — Intelligent Classroom workflow

## Delivery boundary

Sprint 11 delivers Milestones A–C: Lesson Library / classroom display, school schedules / Bell Work, and live attendance / recap. Milestones D–G are **not implemented**: weekly grading and XLSX, Gemini import, Canvas matching/export, permanent profile histories and parent PDFs, and Bell Work achievements. No placeholder grading/report buttons are enabled. This release must not be represented as a replacement for the complete Google Forms/Sheets/Gemini/Canvas workflow yet.

## Sprint 18: driven by the pacing guide

On `feature/curriculum-engine` the day usually starts from **Class Pacing & Today** (`/teacher/pacing`), not the Lesson Library. See CURRICULUM_WORKFLOW.md.
1. Choose the class. Today's suggested lesson shows its location, its opening type and the actual Bell Work question.
2. Choose **Preview display** or **Customize first**, then **Publish Display + Bell Work**. This calls `publishLesson`, which uses the same snapshot, roster and deadline rules as below.
3. Opening types:
   - **required written**: normal Bell Work.
   - **optional written**: students may answer. They are rostered `not required`, and the day never counts in a denominator.
   - **Typing.com / other / none**: the display is published and no Bell Work session is created.
4. The location (for example, LGI Room) appears on the student Bell Work card and on the projector.
5. Schedules are unchanged. 8.1, 8.2, 7.3 and 7.4 use the standard, Wednesday and two-hour-delay defaults. **6th-grade times have not been provided and must be configured.**
6. The Mission Timer is separate and never changes a Bell Work deadline.
7. Gemini export still reads the published snapshot's question and approved guidance only.

## Daily teacher workflow

1. Choose the classroom using the persistent selector. Open **Today’s lesson** from the Command Center.
2. Select a reusable template or create one. Specify grade, course, world-linked instructional week, lesson number/title and instructional day. Multiple days can share a lesson number. Link an existing CFU lesson by ID; its questions remain in the existing bank, with a direct CFU-library link. No question-bank duplication or fabricated Bell Work.
3. Choose Automatic (saved template exactly), Customized (temporary edits), or Manual (independent display). Save a classroom draft. Preview that saved snapshot, then explicitly publish. Saving templates is a separate, explicit action. A later template edit cannot alter an already published display or Bell Work question snapshot. Templates have no season dependency, so reuse or save copies next quarter.
4. Open **Live Bell Work & recap**. Verify the instructional date and schedule. Set a date override for delays/special days and save it before preparing the session. Prepare Bell Work once for that date; preparation snapshots the published question/guidance and active roster. Repeated preparation is refused, preserving evidence. Different classrooms select lessons independently.
5. Open the lesson projector. It refreshes every five seconds and includes the public lesson fields and Bell Work cutoff countdown. Switch directly to the existing dungeon display or CFU projector. Only allowlisted instructional fields are rendered. Teacher notes, grading guidance, responses, attendance and exceptions never appear there.
6. Students answer inside their crawler dashboard. Their classroom comes from their enrolled account, never a student-selected grade/period. The window opens 15 minutes before the bell, is on time through exactly bell+3 minutes, and closes at class end. A revision after the cutoff is late even if the first response was on time. First submission text/time and every revision are retained. Stale revisions are rejected; the student can explicitly reload the latest saved response.
7. Use the private Bell Work seating view to confirm present, mark absent immediately, record late arrival, technical problems or exceptions. Bulk-select students for absence/presence. Missing work never sets attendance; self-report never changes teacher confirmation. Existing XP/help/keycard seating tools remain available at their original destinations.
8. After each applicable cutoff, eligible unresolved students without a response see a silent private H.A.L.L. check-in. It records the first selected reason/time and grants no XP, exemption or deadline change. Confirmed attendance and teacher-resolved technical problems suppress unnecessary prompts. Absence followed by submission is a private discrepancy for teacher review.
9. The attention-first recap remains live. Toggle the full roster, finalize at any point, or reopen. Finalization does not stop late submissions or change attendance. Unconfirmed attendance gets an end-of-class notice when this workspace is open. There is no background push notification or external scheduler.
10. For an exception, supply a reason and school-local deadline/closing time. For makeup, create a linked individual makeup window. It reuses the original session/question/date, preserves the original absence and prior response evidence, and appears in the student’s activity selector while open. No absence is automatically excused. Timing extensions do not relabel existing response evidence as on time.

## Schedules and calendar

School timezone is America/Indiana/Indianapolis. Defaults initialize only the supplied classrooms:

| Class | Standard | Wednesday | Two-hour delay |
|---|---|---|---|
| 8.1 | 09:15–10:00 | 09:55–10:30 | 10:40–11:10 |
| 8.2 | 10:05–10:50 | 10:35–11:10 | 11:15–11:45 |
| 7.3 | 11:27–12:12 | 11:53–12:28 | 12:01–12:31 |
| 7.4 | 12:47–13:32 | 13:03–13:38 | 12:36–13:06 |

No sixth-grade times are assumed. Enter them before preparing Bell Work. The schedule editor supports local start/end times, a date-specific type override, and holiday lists; advanced JSON supports additional named types, default type and Wednesday type. Null date overrides mean no instruction. Weekends are excluded unless explicitly overridden; holiday lists, including saved Season Control holidays, take precedence. The active season bounds are enforced. Delay schedules are never inferred from a response timestamp.

Example schedule configuration (replace times for your classroom):

```json
{"types":{"standard":{"start":"09:15","end":"10:00"},"wednesday":{"start":"09:55","end":"10:30"},"delay":{"start":"10:40","end":"11:10"}},"defaultType":"standard","wednesdayType":"wednesday","overrides":{"2026-12-16":"delay","2026-12-25":null},"holidays":[]}
```

## Lesson bulk import — implemented JSON format

Upload a JSON file or paste an array, at most 100 templates / 1 MB. The entire import is transactional. Imported copies receive new IDs and belong to the authenticated teacher. Grade scope and CFU links are verified on the server. Unknown properties are rejected. Missing body fields become blank except the explicit three-minute Typing.com reminder. Resources/materials are plain text (URLs may be pasted); no HTML executes.

```json
[
  {
    "grade":"8th",
    "course":"Computing Foundations",
    "week":1,
    "lessonNumber":1,
    "instructionalDay":1,
    "title":"Replace with your actual lesson title",
    "cfuLessonId":null,
    "body":{
      "bellWork":"Replace with the teacher-provided question",
      "gradingGuidance":"Private teacher-provided guidance",
      "objectives":"",
      "successCriteria":"",
      "agenda":"",
      "typingReminder":"Typing.com: three minutes today; normally 15 minutes in a full instructional week.",
      "materials":"",
      "miniChallenges":"",
      "projects":"",
      "exitTickets":"",
      "announcements":"",
      "resources":"",
      "teacherNotes":"Private notes"
    }
  }
]
```

World is derived from week: 1–3 Boot Sector, 4–6 Code Caverns, 7–9 Nexus Heights. Existing CFU records supply available references; missing curricular content must be entered by a teacher. Templates use optimistic versions; stale saves are refused. Classroom draft saves and publication serialize on the same lock. Publication requires a preview of the saved draft in the UI.

## Historical evidence and authorization

Bell sessions preserve classroom, season, instructional date, selected template and the full published source snapshot. Bell rosters preserve student IDs and enrolled classroom at preparation. Response records have unique session/student keys, original and current text, original server timestamp, revision number, original applicable deadline and status. Each revision stores text, actual server timestamp, its applicable deadline and timing status. Roster timing exceptions are separate and audit-logged. Attendance and self-reported check-ins are separate tables. Linked makeup windows are immutable historical records.

All mutations authenticate the role and recheck session/class scope. The student endpoint returns only that student’s eligible current-class activities and selected public question fields; it never serializes the private lesson snapshot. Transfers cannot grant another student’s records. Historical rosters remain with the original classroom. Newly enrolled students are not silently added to existing snapshots: the **Late enrollment review** panel on Live Bell Work lists students who joined (add as required or not required) and students who left (release as not required); every decision is re-validated and audited. Student history and family reports are described below.

## Weekly grading (Convergence C) — implemented

**Weekly Grading Center** (`/teacher/grading`). Filters: grade, period, season, world, week, student and dates. Per student and week it shows required, submitted, on time, late, missing, excused, open, completion %, attendance exceptions, makeups, responses with revisions, suggested and approved grades, and review flags.

- **Completion is separate from quality.** Late work counts as submitted. Denominators come from the actual required roster records; excused/not-required days are excluded. Summaries read `5/5`, `4/5*`, `3/5**`, `4/4`, and `2/3 (1 open)` while a window is still open. Unpublished lessons create no session and can never be missing.
- **Policies** (no assumed values): daily points, optional weekly maximum, late and makeup treatment (full credit / percent of daily / points deducted / no credit / teacher decides), excused handling, rubric and levels. Every save is a new immutable version, and approved grades keep the version they were approved under.
- **Manual grading:** daily approvals and weekly approvals. Weekly approval is refused while any activity is still open. Review flags can be added and resolved. Responses, timestamps and attendance are never changed by grading.
- **Revisions after approval (Sprint 16).** A student may revise an answer after the teacher has graded it, for example during a makeup window. The old grade is then never used silently:
  - The daily evaluation is marked out of date, and weekly approval is refused until the teacher re-approves that day.
  - A weekly grade approved before the revision shows **re-approve** in the Grading Center (with the reason in its tooltip).
  - Canvas export marks the row **needs re-approval** and leaves the Canvas cell unchanged.
  - Family reports show "Being re-reviewed by the teacher" instead of the old grade.
  - Re-approving clears all of these.
- **Weekly maximum guidance.** An excused day lowers that student's maximum (e.g. 4 instead of 6). If the Canvas assignment has a fixed point value, the Canvas export reports **points mismatch** rather than rescaling. Either set the policy's weekly maximum to the Canvas value, or enter excused weeks in Canvas by hand (or use the `EX` option).

## Weekly school-Gemini CSV (7th and 8th grade) — implemented, no AI API

Sixth grade uses **Typing.com** (3 minutes a day, 15 minutes in a full week; the reminder stays on the classroom display). Dungeon 404 does not track, import or grade typing, and creates no written Bell Work records for it. The weekly CSV is for **7th and 8th grade** only.

Weekly Grading Center → *Download Gemini CSV*: choose grade, any configured numeric periods, and a week or date range (≤ 31 days). The file has exactly `Date,Timestamp,First_Name,Last_Initial,Grade,Period,Status,Prompt,Response`: one row per student per date (the latest saved revision, its own timestamp in America/Indiana/Indianapolis, On Time or Late), never missing or excused days. All revisions stay in Dungeon 404. Then use *Canvas mapping (local only)* to turn Gemini's suggested grades into a Canvas import file on your own computer. Full steps and rules: `docs/SCHOOL_GEMINI_CSV_PLAN.md`.

## Gemini workflow (Convergence D) — implemented, no AI API

**Gemini Grading Workflow** (`/teacher/grading/export`):
1. **Export** one grade and week (selected periods) to `Grade_8_World_2_Week_5_Bell_Work.xlsx` with these sheets: Instructions & Rubric, Weekly Questions, Student Responses (exact question, original response and every revision; stable daily IDs, including rows for missing responses), Weekly Summary, optional Progress History, and Review Flags. Students appear only as batch-specific random references (`S001`…); names never leave the app. All cells are text; nothing becomes a formula.
2. **Prompt.** A ready-to-copy prompt carries the rubric and effort guidance. It separates a meaningful incorrect answer from an insufficient one, flags IDK, irrelevant, nonsense and similar answers, and treats possible copying or AI help as a flag for review, never as proof. Gemini returns the red-flag report first, then CSV with the header `export_batch_id, student_ref_id, daily_response_id, response_revision, grading_policy_version, suggested_score, maximum_points, flag_category, flag_explanation, suggested_weekly_total`.
3. **Validate** (nothing saved). The import rejects duplicate, unknown, stale or unauthorized rows, and checks the batch, student, scope, revision, policy version and point range. A file that is missing rows (an incomplete Gemini answer) is reported as incomplete; the missing responses stay ungraded. Results can arrive in several pastes: each part is validated on its own, and rows already imported count as duplicates.
4. **Import** the validated preview (hash-checked). Suggestions are stored apart from approved grades.
5. **Approve.** Only reviewed, unflagged, current suggestions can be bulk-approved; everything else is approved one by one in the Grading Center. If a student revised a response **after the export**, bulk approval skips it ("response changed since export"), so a suggestion for the old text never becomes a grade.

The whole Friday workflow (publish → responses → attendance → workbook → prompt → simulated import → flag review → adjustments → daily and weekly approval → Canvas → family reports) is exercised end to end in `scripts/friday-e2e.cjs`; results in `docs/launch-candidate/FRIDAY_E2E_RESULTS.md`. No AI service is called by the app or the tests.

## Canvas export (Convergence E) — implemented

**Canvas Grade Export** (`/teacher/grading/canvas`). Upload the gradebook CSV exported from Canvas and choose the assignment column (`Name (id)`) and the week. Rows are matched by the verified Canvas user ID and cross-checked against the SIS ID (`student_code`), never by name. The preview marks each row as update, unchanged, no approved grade, unmatched, ambiguous, outside your classes, points mismatch (never rescaled) or excused (optional `EX`). The download changes only the chosen column for rows marked update; unrelated columns are preserved and formula-like text is neutralized. The teacher imports the file into Canvas manually: nothing is published automatically.

## Student history and family reports (Convergence F) — implemented

- **Bell Work history** appears on the student profile, by week, with a Family report link.
- **Bell Work Reports** (`/teacher/reports`) has three types (Weekly Summary, Detailed Record, Quarterly Overview) plus a combined Summary + Detailed. Ranges: week, world, quarter or custom dates. Output: on-screen preview, Print (print stylesheet), PDF (built in, one file per student; zip for several) and CSV. PDFs embed subsets of bundled Noto fonts (SIL Open Font License, `assets/fonts/`), so English, Spanish and other accented Latin text, Greek, Cyrillic, Traditional and Simplified Chinese, Korean, math symbols, arrows, emoji (monochrome) and code keep their characters. Long answers wrap, break across pages, and every page has a footer with page *i* of *n*.
- Reports contain facts and teacher-approved results only. They never include AI suggestions or flags, check-in reasons, exception or accommodation notes, attendance detail, or other students. Exports are audited and sent with `no-store`. Scope is the teacher's own classes: a student's history from another teacher's class is not shown.

## Bell Work recognition (Convergence G) — implemented, off until published

Six original achievements: First Signal Received, Before the Bell (10 on time), Full Week Uplink, World Log Complete, Quarter Archive Sealed, and Signal Recovered.

- **Earned from teacher-approved records only.** Credit means points > 0. An unresolved review flag holds a response until the teacher resolves it. Makeup recovery needs a recorded absence or technical problem, so a skipped day followed by a makeup earns nothing (no reward for a manufactured failure).
- **Achievement recognition grants no XP or reward item.** First on-time written Bell Work submissions in grades 7 and 8 now earn +5 XP automatically, once per student per school date. Late, excused, makeup and revised submissions do not earn additional XP. Teacher reversal uses the existing XP ledger. Do not include this reward again in the weekly XP import. Gemini and Canvas grading remain independent; existing historical submissions are not backfilled. Announcements are private H.A.L.L. messages, with no public celebration.
- **Off by default.** The achievements ship in **review** status, so nothing is earned until an administrator publishes them in Content Studio. Teacher revocations are respected.

## Migration and deployment requirements

Pending on hosted (apply in filename order only after approval): 005, 006, 007, 008, 009, **010** (grading, needs 008/009), 050, 060, **070** (account security). All are additive, with RLS on and no client grants. Rehearsed together on local Postgres, including preserving Bell Work history and backup/restore (docs/MIGRATION_REHEARSAL.md). Step-by-step hosted procedure: docs/HOSTED_UPGRADE_RUNBOOK.md. Hosted `AUTO_MIGRATE` stays false. On older schemas, grading, export, reports and security pages show an "unavailable" notice.

## District approval requirements before real student use

Development and screenshots use fictional data only. School approval for Gemini does not authorize storing data in Dungeon 404 or any new API. Obtain district review of:
- hosting and vendor terms, collection of student data and its lawful purpose;
- authentication and class authorization, access logging;
- records retention and deletion, backups and restoration;
- attendance reconciliation, grade exports and parent reports.

Before real enrollment, set an approved retention period and a process for access, correction and deletion. This release has no production deletion or retention job. Define who may approve grades and export reports. Confirm the manual pseudonymous Gemini workflow and handling on school accounts separately. Never send real records to ChatGPT, Claude or any unapproved provider. A checklist is in docs/SECURITY_AUDIT.md.

## Remaining limitations

- Sprint 18: the curriculum engine and Mission Timer need migrations 011 and 012 (separate approval; activation procedure in CURRICULUM_WORKFLOW.md §6). The real pacing workbook was verified locally (CURRICULUM_WORKFLOW.md §1).


- Bell Work uses five-second polling, and preparing a session is an explicit teacher step.
- Sixth-grade schedules require setup.
- There is no background recap reminder.
- Family reports are scoped to the requesting teacher's classes.
- PDFs: right-to-left scripts (Arabic, Hebrew) and scripts without a bundled font (e.g. Devanagari, Thai) are **not** drawn, because they need text shaping. They are printed as visible `[U+0645]`-style codes, and a note at the top of the report says so. Nothing is replaced by "?". The CSV and the on-screen report keep the original text. Japanese kana and kanji print through the Chinese font.
- Real-printer pagination was checked only through the generated PDF and the print-media screenshot, not on a physical printer.
- Gemini output must be pasted in by hand, by design.
