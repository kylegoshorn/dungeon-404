# Convergence: end-to-end fictional week (2026-12-14)

Local production build (`next build` + `next start`) on a fresh local Postgres 16 database with all 13 migrations and the fictional seed. `DEMO_MODE=true`, `AUTO_MIGRATE=false`. Script: `scripts/convergence-e2e.cjs` (Playwright, desktop 1440×900 and the iPad Pro 11 profile). All data is fictional.

| Step | Result |
|---|---|
| 1 Enrollment | Roster import of "Robin Fictionale" (8th, P1), with student code `NEMS-70011` and Canvas ID `5500011` stored |
| 2 Daily operations | Template imported → classroom draft → preview → **Publish display + Bell Work** for today: 1 session, 26-student roster snapshot (including the new student) |
| 3 Students | Avery (desktop) submitted, then revised (status: on time, revision 2). Robin submitted on the **iPad** (on time). iPad page overflow 0 |
| 4 Live view and close | Live Bell Work screenshot; the window closes and the other 24 students are missing |
| 5 Grading | Policy created with explicit late/makeup/excused choices; daily 2/2 and weekly 2/2 approved (completion `1/1`) |
| 6 Gemini | `Grade_8_World_2_Week_5_Bell_Work.xlsx`: valid zip, 6 sheets, **no student names in the workbook** |
| 7 Canvas | Gradebook CSV: Avery → update to 2. Robin → no approved grade (left blank). Unknown row → unmatched. Other columns unchanged. Download only |
| 8 History and report | Student profile Bell Work history. Combined report for two students: separate documents, revision shown, **no private guidance, no other students**. Multi-student PDF → zip; single PDF `%PDF-`; CSV; 3 audited exports |
| 9 Authorization | A student requesting a report download → 401; a student opening the Grading Center → redirected to `/crawler` |
| 10 iPad teacher | Horizontal overflow 0 on grading, reports, Bell Work, security, Gemini export and Canvas |
| Browser errors | none (report-only CSP messages excluded) |

**Bugs found and fixed by this run**
- `listBatches` used `jsonb_object_length`, which does not exist in Postgres. The Gemini Workflow page failed to render once any batch existed. Fixed, with a test on PGlite and real Postgres.
- The Sign-in Security table overflowed a 390 px phone (navigation browser suite). Fixed with the shared `.table-wrap`.

**Not tested here (no device available):** physical iPads, Chromebooks, a real printer, and Safari/WebKit. The iPad runs use Chromium with the iPad Pro 11 viewport and user agent. Print was checked through the print-media screenshot and the generated PDF only.

Screenshots in this folder; `sample-family-report.pdf` is the generated single-student PDF.

**Sprint 16 follow-up:**
- The family-report PDF now embeds bundled Unicode fonts. Multilingual text survives (docs/launch-candidate/sample-multilingual-report.pdf).
- A response revised after a weekly approval no longer reaches Canvas or a report with the old grade.
- The full Friday grading workflow, including Gemini edge cases, is in `docs/launch-candidate/FRIDAY_E2E_RESULTS.md`.
