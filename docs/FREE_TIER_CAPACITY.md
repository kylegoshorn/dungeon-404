# Free-tier capacity estimate and monitoring

**Budget: $0/month.**
- **Vercel Hobby** is free and cannot be billed. When it exceeds its included usage, the affected feature **pauses**: hosting stops until the 30-day window resets.
- **The Supabase Free plan** cannot be billed either. Past 500 MB the database becomes **read-only**.

So the risk is an outage, never a charge. These are **estimates, not guarantees**. Real usage depends on how long students keep the app open. Measure it in the first two weeks (§4).

Limits below are from the providers' documentation, read 15 Dec 2026. Re-check the live pricing pages before launch:
- vercel.com/docs/plans/hobby
- vercel.com/docs/limits/fair-use-guidelines
- supabase.com/pricing
- supabase.com/docs/guides/platform/database-size

## 1. Limits that matter

| Provider | Limit (per month unless stated) | What happens at the limit |
|---|---|---|
| Vercel Hobby | 1,000,000 function invocations · 1,000,000 edge requests · 4 h Active CPU · 360 GB-h provisioned memory · 100 GB fast data transfer | Feature paused; must wait for the 30-day window. No charge. |
| Supabase Free | 500 MB database · 5 GB uncached egress (+5 GB cached) · 2 active projects per account · paused after 7 days of low activity · **no backups** | Read-only database above 500 MB; egress overage restricted (no charge on the Free plan). |

**Terms:**
- Vercel Hobby is for "non-commercial personal use only". Vercel's definition of commercial use includes financial gain by "a paid employee".
- Whether a teacher's personally funded classroom tool qualifies is **not settled** by the documentation. See PRODUCTION_DATABASE_PLAN.md §2: ask Vercel Support in writing before launch. It is free.

## 2. Polling audit (Sprint 19 finalization)

Every request a page makes in the background counts toward the 1,000,000 invocations.

**Before this sprint**, a student dashboard polled:
- Bell Work every 5 s;
- the Live Checkpoint every 4 s;
- the H.A.L.L. feed every 8 s.

It kept polling Bell Work and the Live Checkpoint at the same rate **in background tabs**. Measured in a browser, that was about 34 requests per minute visible and about 27 hidden.

**Now:**

| Poller | Before | Now |
|---|---|---|
| Student H.A.L.L. feed (`/api/feed`) | 8 s; 30 s hidden | **15 s**; 5 s only while the teacher has the class in the "Check for understanding" phase and no checkpoint is open yet; **none while hidden** |
| Student Live Checkpoint | 4 s always | 4 s **only while a checkpoint exists**. Otherwise a 2-minute safety poll; the feed wakes it the moment one opens. |
| Student Bell Work | 5 s always | 2 s after the next opens/deadline/closes moment, otherwise 60 s. The countdown itself runs locally. |
| Mission Timer (projector / teacher) | 2 s / 3 s | 3 s / 5 s while running; 6 s / 15 s when idle. The teacher's own actions update instantly. |
| Lesson projector refresh | 5 s | 8 s |
| Teacher Live Bell Work page | 5 s | 15 s |
| Today's Classroom | 20 s | 20 s |
| CFU teacher view / projector boards | 3 s | 3 s (boards: 10 s with nothing live) |

All pollers now:
- stop while their tab is hidden;
- refresh immediately when it is shown again;
- never overlap two requests (`src/lib/client/use-poll.ts`).

Deadlines are unaffected. Bell Work status, late marking and closing are decided by the server at submission time, never by the polling interval.

**Measured locally** (Playwright, 60 s windows; see the Sprint 19 finalization report):

| Measurement | Result |
|---|---|
| Student dashboard, visible | **5 requests per minute** |
| Student dashboard, hidden | **0** |
| Teacher Today's Classroom | 7 per minute |
| Lesson projector | 7 per minute |
| Teacher sets "Check for understanding", then launches a checkpoint | The student's visible dashboard showed it within one 5 s feed cycle. Without that phase the worst case is 15 s. |

## 3. Estimate for about 150 students per quarter

**Assumptions:**
- 5 periods of about 30 students, 20 school days a month, one teacher.
- One projector open about 7 h a day.
- A student request rate of 5/min while the dashboard is visible.
- A Live Checkpoint window of about 5 min at about 27/min.
- 20–60 page loads and actions per student a day.

| Scenario | Student dashboard visible | Checkpoints | Requests/day | **Invocations/month** | Share of the 1M |
|---|---|---|---|---|---|
| Low | 5 min/day | 2 a week | ≈ 20k | ≈ 0.39M | 39% |
| **Typical** | 10 min/day | 3 a week | ≈ 28k | **≈ 0.56M** | **56%** |
| High | the whole period, every day | daily | ≈ 62k | ≈ 1.24M | **124% (over)** |
| Old polling, typical | tabs left open all period | — | ≈ 225k | ≈ 4.5M | 450% (over) |

Breakdown, typical day:
- **Students:** about 22k requests (10 min × 5/min, plus about 66 for checkpoints and 30 page loads, × 150).
- **Teacher and projector:** about 6.3k:
  - projector 3.2k;
  - timer and checkpoint boards about 1.1k;
  - Today's Classroom and other teacher pages about 2k.

**Other resources (typical):**
- **Edge requests:** invocations plus static assets. Assets are cached by browsers after the first load. About 0.65M, or 65%. This is as tight as invocations, so watch both.
- **Active CPU:** probably 1–2 h of the 4 h. Requests mostly wait on the database, and waiting is not Active CPU.
  - Each sign-in costs about 50 ms of scrypt; 150 a day is negligible.
  - Each PDF report costs about 0.5–2 s; 150 weekly reports is about 5 min a month.
  - Highest uncertainty: measure it.
- **Provisioned memory and data transfer:** well under the limits. Poll responses are 1–3 KB, and pages and art are cached.

**Supabase:**
- **Database size today:** 18 MB with 75 fictional students and 3,438 XP events.
- **Real use:** about 9–18 MB per quarter for 150 students (XP ledger, Bell Work responses with revisions, attendance, grades). That is about 40–80 MB a year, roughly 10–20% of the 500 MB.
  - Export and archive each school year before the next one starts.
- **Egress:** every query result sent to Vercel counts. Typical use is about 2–3 GB of the 5 GB. Monitor it.
- **Connections:**
  - The app uses the transaction pooler with at most 5 connections per server instance (`DB_POOL_MAX`).
  - Hosted showed 14 connections in total today, of 60 direct and 200 pooled.
  - There is no Supabase Realtime and no file storage. The app stores no files: PDFs and spreadsheets are generated and downloaded.

**Conclusion:**
- Typical classroom use fits the free tiers with margin, after this sprint's polling changes.
- Heavy use, with dashboards visible all period every day, could exceed Vercel's 1M invocations.
- The original polling would have exceeded it about fourfold.

## 4. Monitoring (5 minutes every Friday, with the weekly backup)

1. **Vercel** ▸ team *degenrates* ▸ **Usage**: note Function Invocations, Edge Requests, Active CPU and Fast Data Transfer for the current period.
   - **Above 25% after week 1, or above 50% by mid-month: apply a lever below.**
2. **Supabase** ▸ organization ▸ **Usage**: note database size and egress.
   - Above 300 MB: plan an archive.
   - Egress above 3 GB by mid-month: apply a lever below.
3. **Supabase** emails about pausing or quota: act the same day (BACKUP_AND_RECOVERY.md §4).
4. Write the numbers in a short log, for example in your weekly grading notes. After two weeks, replace the estimates above with the measured trend.

**Levers.** Each is a small code change and a normal release (approval as usual). None costs money.
- Student feed 15 s → 30 s. Turn on the "Check for understanding" phase before launching a checkpoint, so detection stays at 5 s.
- Lesson projector 8 s → 15 s.
- Today's Classroom 20 s → 60 s.
- Ask students to close the Dungeon 404 tab after Bell Work. Hidden tabs already cost nothing.
- Archive and delete records from past school years to stay well under 500 MB.

If even the levers cannot keep usage under the limits, the options are:
- a paid plan, which needs your approval and conflicts with the $0 budget;
- reducing features.

Present the choice before anything changes.
