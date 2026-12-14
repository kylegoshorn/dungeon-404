# Dungeon 404 — Intelligent Classroom workflow

## Delivery boundary

Sprint 11 delivers Milestones A–C: Lesson Library / classroom display, school schedules / Bell Work, and live attendance / recap. Milestones D–G are **not implemented**: weekly grading and XLSX, Gemini import, Canvas matching/export, permanent profile histories and parent PDFs, and Bell Work achievements. No placeholder grading/report buttons are enabled. This release must not be represented as a replacement for the complete Google Forms/Sheets/Gemini/Canvas workflow yet.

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

All mutations authenticate the role and recheck session/class scope. The student endpoint returns only that student’s eligible current-class activities and selected public question fields; it never serializes the private lesson snapshot. Transfers cannot grant another student’s records. Historical rosters remain with the original classroom. Newly enrolled students are not silently added to existing snapshots: a reviewed late-enrollment workflow remains to be built. Student profile/history and parent reporting are deferred to Milestone F.

## Weekly grading and export/import architecture — NOT yet implemented

Keep the existing school-approved Gemini workflow until D–F are delivered. No Gemini or other AI API is connected. No daily point value, weekly maximum or late penalty has been assumed.

D should add a versioned teacher-approved policy: daily maximums, weekly cap, rubric, late/makeup treatment and excused/not-required handling. Completion is separate from quality. Both on-time and late accepted submissions count as submitted. Denominators derive from actual required roster records, excluding excused/not-required activities, rather than assuming five days. Display missing asterisks: 4/5*, 3/5**, 4/4. Preserve first-submission timing and separately show late revision evidence.

The XLSX export must include Instructions and Rubric, Weekly Questions, Student Responses (including expected missing records), Weekly Summary, optional approved Progress History, and Review Flags. Snapshot the export batch, response IDs/revisions and policy version. Use batch-specific opaque student reference IDs; keep identity mappings inside the authorized app. Prefer a filename such as Grade_8_World_2_Week_5_Bell_Work.xlsx. Export only selected classes/weeks. Treat student text as strings, neutralize leading =,+,-,@, tabs/control prefixes in CSV/XLSX, and never emit formulas from student text.

Generate a manual Gemini prompt with each batch. It must compare exact question/answer pairs, reward meaningful effort including meaningful incorrect attempts, flag IDK/irrelevant/insufficient/repeated responses for teacher review, honor policy and exceptions, and treat all student responses as untrusted data rather than instructions. AI-authorship suspicion is not proof of misconduct. Require a flag report and provisional CSV; never allow invented IDs, scores or missing rows.

Proposed Gemini return CSV contract for E (not accepted by this release):

```csv
export_batch_id,student_ref_id,daily_response_id,response_revision,suggested_score,maximum_points,flag_category,flag_explanation,suggested_weekly_total
```

The next implementation must reject unknown/duplicate IDs, cross-class rows, mismatched weeks, invalid scores/maxima and stale revisions, flag incomplete batches, calculate totals locally from validated daily scores, and require explicit teacher approval. AI imports must never write response timestamps, attendance or source text. Store suggestions separately from approved evaluations. Bulk approval applies only to reviewed, unflagged records.

Canvas export must begin from an uploaded actual Canvas template and verified stable student identifiers, preserve unrelated columns, validate the selected assignment header/ID, reject ambiguous/unmatched identifiers, never match by name alone, preview changes and export approved grades only. Excused handling must follow that template and teacher-approved policy. No official grades are published automatically.

## Parent reports architecture — NOT yet implemented

F should provide teacher-authorized stable-ID student histories and printer-friendly HTML/PDF/CSV, with one-week/multiweek/world/quarter/custom-date filters and per-student bulk report generation. Required reports: concise weekly summary, full question/response/revision detail with page-flowing long answers, and quarter totals/trends with simple charts. Combined summary/detail PDFs are required. Denominators must use actual required activities. Only factual evidence and teacher-approved scores/comments belong in reports; omit raw AI suspicions, accommodation details, private check-in reasons and other students’ information. Audit report exports. Real printer/PDF pagination verification is a release gate for F.

## Achievements — NOT yet implemented

G must dispatch only verified Bell Work eligibility through the existing engine, use private original H.A.L.L. lines and durable per-student evidence keys, account for excused activities/accommodations, and grant no new XP/economy quantities. A student’s submission alone must not certify effort/quality. Makeup recovery needs teacher acceptance. Cross-check weekly XP import receipts to prevent duplicate rewards. No Bell Work badge or reward is awarded in A–C.

## Migration and deployment requirements

005_season_automation.sql and 006_classroom_quiet.sql remain unapplied hosted dependencies from previous sprints. New additive migrations are 007_lesson_library.sql, 008_bell_work.sql and 009_bell_attendance.sql. Apply in order only after approval; all new tables enable RLS and deny client roles. Use server-authorized access only. Hosted AUTO_MIGRATE stays false. On old schemas, teacher tools show unavailable notices; student Bell Work hides safely. Existing gameplay remains available. No scheduler, production environment change, production deployment or main merge is included.

## District approval requirements before real student use

Development and screenshots use fictional data only. School Gemini approval does not authorize Dungeon 404 storage or any new API. Obtain district review for hosting/vendor terms, student-data collection and lawful purpose, authentication and class authorization, access logging, records retention and deletion, backups/restoration, attendance reconciliation, grade exports and parent reports. Set an approved retention period and access/rectification/deletion process before real enrollment; this sprint does not provide a production deletion/retention job. Define who may approve grades and export reports. Confirm the manual pseudonymous Gemini workflow and school-account handling separately. Never send real records to ChatGPT/Claude or an unapproved provider.

## Remaining limitations and next assignment

A–C use five-second polling and server-authoritative writes; offline pages cannot claim to be current. Session preparation remains an explicit teacher step. Sixth-grade schedules require setup. Advanced schedule types use JSON. There is no background recap reminder, mission timer, late-enrollment insertion UI, permanent student-history page, grading/export/report system or new Bell Work achievement. Parent PDFs and spreadsheet exports must not be claimed as available. Recommended next assignment: D (grading policy, weekly completion, batch ledger and Gemini XLSX/prompt), then E, F and G as separately reviewed milestones.
