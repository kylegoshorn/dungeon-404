# Launch candidate: Friday grading workflow, end to end (2026-12-14)

**Setup.** Production build (`next start`) against a fresh local Postgres 16 database with all 13 migrations and the fictional seed. `AUTO_MIGRATE=false`, `DEMO_MODE=true`.
**Script.** `scripts/friday-e2e.cjs` (Playwright, Chromium), with the database prepared by `scripts/e2e-db.ts`.
**Data.** Fictional only. No AI service is called: the Gemini results CSV is simulated from the batch snapshot.

| # | Step | Result |
|---|---|---|
| 1 | Publish an instructional week | Three lessons imported into the Lesson Library and published one day at a time with **Publish display + Bell Work** (2026-12-11, -12, -13 after date shifting) |
| 2 | Fictional responses | Avery: on time, then revised. Blake: late. Casey: late on iPad, then a multilingual answer (`我认为循环…¿Verdad?… x² ≤ 10 → stop`) |
| 3 | Attendance, missing, late, exceptions | Blake was marked **absent** with a private note and Bell Work **excused** (approved exception). Casey did not answer day 2, so **missing**. Late statuses come from the deadline |
| 4 | Gemini workbook | `Grade_8_World_2_Week_5_Bell_Work.xlsx`. **No student names** in any part of the workbook |
| 5 | Copyable prompt | **Copy prompt** puts the exact 2,537-character prompt on the clipboard, including the batch id and the required CSV header |
| 6 | Simulated Gemini CSV | Pasted with a red-flag report and code fence: 71 valid, 6 rejected (see below), 0 missing, 1 flag. **Importing wrote no grades** (0 evaluations) |
| 7 | Flagged response | Casey's flag ("possible outside assistance", with explanation) appears on the day card and was **resolved** by the teacher |
| 8 | Adjust suggestions | Casey's suggested 1 was raised to 2 with a comment. Avery's revised day 3 had no suggestion, so it was graded by hand. Both are recorded as `manual` |
| 9 | Approve grades | 70 unflagged daily suggestions approved in bulk after the review checkbox. Weekly: Avery 3/3 → 6/6, Blake 2/2 → 3/4 (excused day leaves the denominator; late = 50%), Casey 2/3* → 4/6 |
| 10 | Canvas CSV | Avery → update 6. Casey → update 4. Blake → **points mismatch**: approved out of 4, the Canvas assignment is worth 6, so the cell is left blank and nothing is rescaled. Download only |
| 11 | Family reports | The preview shows Casey's exact text and no private guidance or other students. The PDF (23.8 KB) keeps the multilingual answer, checked with `pdftotext`. The three-student download is a zip. The CSV keeps the text |
| — | Unauthorized | A student opening the Gemini workflow is redirected to `/crawler`. A student requesting a report download gets 401 |
| — | Browser errors | None |

**The six rejected Gemini rows**
- an id that also appears in a row claiming a different batch: both rows are rejected as a duplicate and as the wrong batch;
- an unknown `daily_response_id`;
- a duplicated row: both copies are rejected;
- Avery's day 3: **stale: the student revised this response after export**.

The revised answer therefore can't receive the grade Gemini suggested for the old text.

**Teacher guidance found by this run.** With "exclude excused activities from the denominator", a student with an excused day has a smaller weekly maximum, here 4 instead of 6. For a fixed Canvas assignment, set the policy's **Weekly maximum** (for example 6), or enter that student's grade by hand. Dungeon 404 never rescales grades silently.

**Covered by unit tests** (`tests/friday-grading.test.ts`, `tests/gemini.test.ts`):
- incomplete files imported in two parts;
- truncated rows;
- wrong headers;
- other teachers and students refused;
- a revision after import (bulk approval skips it);
- weekly approval refused while a daily evaluation is out of date;
- a revision after weekly approval: Canvas shows **needs re-approval** and the family report shows "Being re-reviewed by the teacher" until re-approved.

**Not covered here:** physical devices, Safari, printers. See `CLASSROOM_ACCEPTANCE_TEST.md`.
