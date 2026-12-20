# Classroom and grading reuse for Miller Bell Work

This is a continuation map, not an instruction to modify or deploy Miller Bell Work. Keep its accounts, students, databases, branding and environment separate from Dungeon 404 and OASIS.

## Existing building blocks

- `src/lib/bell-work/{clock,schedule,school-day-model}.ts` calculate windows and school-day behavior. The server and attendance services enforce session, submission, revision, accommodation, check-in and attendance logic.
- `src/lib/curriculum/` contains pacing guide import, per-class progression and calendar adjustments. `src/app/teacher/{display,bell-work,seating}` contains the current teacher workflows; the crawler Bell Work panel supplies the student workflow.
- `src/lib/grading/{ledger,policy,gemini,canvas,canvas-local}.ts` contains weekly completion, review, approval, workbook/CSV exchange and Canvas mapping. `src/lib/sheets/{xlsx-read,xlsx-write}.ts` handles workbook files. `src/app/teacher/grading` and `src/app/actions/grading.ts` supply the teacher interface and role-checked server actions.
- Database migrations 007–011 describe lesson, schedule, Bell Work, attendance, grading and curriculum tables; earlier migrations supply shared identity, classroom, roles and game tables. Review the complete dependency graph before adapting schema; do not apply migrations to an existing project without authorization.

These modules are **not yet drop-in components**. Grading currently depends on Dungeon 404 session roles, classroom ownership, audit and error helpers, seasons, worlds, and in some flows achievement registration. Remove or adapt these dependencies through a classroom-service interface before reuse. Do not include XP, rewards, characters or achievements in Miller Bell Work. Preserve teacher/class ownership checks, session authentication, transaction boundaries, response revision checks and explicit approvals when adapting services.

## Weekly grading exchange

The teacher exports an Excel workbook, uploads it manually to school-approved Gemini, then imports the returned CSV in the grading interface. There is no Gemini API call. The workbook includes a batch-scoped pseudonymous student reference and daily response identifiers. History is optional; when omitted its worksheet explains that choice. The app generates the exact prompt and CSV header per batch; use those values rather than hard-coding identifiers. Suggestions are reviewed before approval; Canvas grades are exported rather than automatically posted.

Before adapting: test fictional records end to end, confirm the district permits the intended Gemini workflow, inspect the user's actual Canvas gradebook CSV format and assignment mapping locally, and verify that only approved, current grades are written. Review formula-injection handling and prevent logging credentials or student data. The Canvas mapping matches an uploaded Canvas gradebook locally. At download it requests current teacher-scoped weekly approvals using only the season and week; Canvas names, IDs and mappings stay on the device. It is not a live Canvas integration.

The returned CSV header for the existing workbook workflow is:

```text
export_batch_id,student_ref_id,daily_response_id,response_revision,grading_policy_version,suggested_score,maximum_points,flag_category,flag_explanation,suggested_weekly_total
```

The teacher must use the identifiers, response revision, policy version, point maximum and batch ID from the exported workbook and its generated prompt. The import preview reports invalid, duplicated, missing or stale records before commit; imports stage suggestions, and teacher actions explicitly approve evaluations and weekly grades. The Canvas mapping screen consumes saved Weekly Grading Center approvals and does not approve grades again. It refuses stale, missing, duplicate or non-10-point approvals and an assignment whose exported Points Possible is not 10. Teachers still confirm student and assignment mappings. Verify the actual gradebook format in a sandbox course before classroom use.
