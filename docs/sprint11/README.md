# Sprint 11 validation and delivery boundary

Implemented Milestones A–C: Lesson Library/display, schedules/Bell Work, private attendance/recap. D–G remain deferred; see BELL_WORK_WORKFLOW.md.

- Production build: passed.
- Signed-in production HTTP smoke test: passed for teacher homepage, Lesson Library, Live Bell Work, public lesson projector and student's own Bell Work API. Verified private note/guidance markers were excluded. Used an isolated fictional database and local server. The test-only cookie policy permits secure cookies only on the local test host, matching browser localhost behavior; application cookie security is unchanged.
- Browser screenshots and desktop/iPad layout execution: blocked. The installed Chromium launcher lacked its executable, and Playwright's browser download failed. No screenshots were captured or claimed. `browser-check.py` is supplied for completion in a working Chromium environment.
- Test scripts: `python docs/sprint11/http-check.py`; `CHROMIUM_PATH=/path/to/chromium python docs/sprint11/browser-check.py` after `npm run build`.
- No hosted migrations, production deployment, environment changes or scheduler activation.

The HTTP smoke test is not a substitute for keyboard/touch interaction, live polling, browser quiet-mode or visual layout verification. Those remain release gates before classroom use. Real iPad Safari and hosted authenticated checks remain outstanding.

Final regression result: **109/109 tests passed**, zero failures/skips. Command: `node --experimental-strip-types --test --test-concurrency=1 tests/*.test.ts`. Includes the original 105 tests plus lesson display/privacy, Bell Work schedule/evidence and attendance/makeup regressions. Completed using isolated local PGlite databases; new flows have not been exercised against hosted Supabase or real student records.
