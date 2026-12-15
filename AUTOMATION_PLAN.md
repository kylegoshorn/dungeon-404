# Autonomous Dungeon

## Audit and contract

The existing engine is the central event processor. Authorized server actions pass a transaction into it. XP awards grant level boxes and configured milestone boxes. Keycards add their configured bonus once per season and grant configured boxes. Box opening, crafting, identity, equipment, verified objectives, floor releases, boss confirmation and completed classroom events already evaluate achievements. Weekly imports already invoke XP and keycard processing atomically.

Existing protections include unique XP request IDs, unique student/source-reference boxes, unique earned achievements, locked student and box rows, CFU award ledgers and signed import previews with request and season advisory locks. Achievement rewards use the existing content definition. Reward evaluation must never award XP or recursively evaluate itself. No economy quantities, probabilities or thresholds change.

Academic evidence comes from canonical CFU responses, current round snapshots, question modes, lesson IDs and variants, and teacher-verified objective_progress. XP and login activity never prove learning, attendance, typing practice or assignment completion. Manual debugging, creative solutions, sustained recovery and missing-assignment claims remain teacher-confirmed because records do not encode those facts.

## Architecture

Extend checkAchievements as the centralized evaluator and add a read-only academic eligibility module. Dispatch academic evaluation after a response is committed and after objective verification, even when no XP is awarded. Serialize by student. Database primary keys remain the durable idempotency boundary. The transaction commits evidence, achievement ownership, configured rewards and announcements together.

Academic achievements are private personal announcements. Never call public celebration for them. Student/projector endpoints retain their existing allowlists. Classified achievements use the existing undiscovered codex presentation. Do not publish student improvement, incorrect responses or academic difficulty in public feeds.

## Corrections, retries and boundaries

Achievements are lifetime keepsakes, matching existing season carryover. Eligibility for new academic achievements uses the active season and current question round only. Corrections do not claw back cosmetics or regenerate loot. A teacher revocation is an explicit override and blocks automatic re-award through its existing audit record. Corrected evidence is checked again before any future new award.

XP corrections retain compensating ledger behavior. Existing per-season box source references prevent dropping and regaining a level from minting extra boxes. Import replay returns its original receipt. Import reward summary must count only ownership and box inserts during that transaction.

## Corporate incidents

Incidents are entertainment with no XP, salvage or permanent achievement. Duplicate/common loot, failed salvage purchase, network errors and cosmetic changes can use private H.A.L.L. announcements with a per-student per-category cooldown. Persist cooldown evidence in the existing announcement table, serialize by student and use the current queue, quiet mode, CFU hold and shared-device scope. Do not infer an unsuccessful boss encounter from an incorrect CFU answer. Boss failure has no verified record today.

## Calendar proposal

Configure a quarter calendar in school-local time with weeks 1–3 Boot Sector, 4–6 Code Caverns and 7–9 Nexus Heights. Boss reveal weeks are 3, 6 and 9. Model pauses, school breaks, manual overrides and immutable scheduled event IDs. A free GitHub Actions scheduled workflow can invoke an authenticated server endpoint. Also reconcile due events on authorized teacher activity. Neither approach needs an open student device. Use a server lock and unique season/week/event delivery key. Boss victory and completion rewards require verified academic evidence. Prepare schema and approval separately before implementing this phase.

## Future Automation Center

Include defaults and enable switches, quarter calendar, upcoming events, quiet mode, reward history, achievement counts, dry-run eligibility and reward previews, override reasons and audit history. Manual override must take priority over reconciliation. Teacher scope is enforced on every query and action. No dashboard redesign in this sprint.

## Delivered implementation and limitations

Academic checks reuse Project Launch Day, Quiz Survivor and Unexpected Character Development. Improvement requires a correct comparable recheck linked by base_question_id after an incorrect primary response, within the active season. Four badge-only achievements cover first completed scored checkpoint, five distinct scored checkpoints, ten correct answers across distinct checkpoints, and a perfect three-question set. Their content records are inserted idempotently on first eligibility using the existing content table, with no XP or loot reward. The perfect-set badge is classified until earned. Closed/archived questions and current-round latest answers are required. Deadline expiry is reconciled by existing server polling and teacher controls.

Corrections retain lifetime keepsakes. Revocations in the audit log prevent re-award. Objective completion transitions from excused to complete now evaluate achievements too. All academic awards bypass public celebrations. Imports include actual granted achievement/box counts in their durable receipts, including replayed receipts.

Duplicate and common loot produce private Corporate Incident Reports with two variations each and a 15-minute category cooldown. The existing H.A.L.L. queue handles their captions, audio settings, privacy, quiet mode and CFU hold. Insufficient salvage incident helper exists but is not dispatched inside a failed transaction, because rolling back would erase it. Network failure, repeated cosmetic changes and failed boss incidents remain future integrations. They grant no rewards.

No schema changes are proposed in this delivery. No hosted migrations, content synchronization or test writes were performed. Hosted content insertion happens only following legitimate eligibility on this branch. Classified badges appear only after being earned. A future content release can expose the three visible CFU badges before earning through an approved content-library synchronization.

Calendar scheduling and Automation Center remain design proposals. No scheduled workflow or scheduler secret is installed.

## Sprint 9 implementation

Migration 005 adds season_calendars and season_deliveries, both with RLS enabled. Calendar rows are keyed by season and shared grade campaign. Delivery primary keys combine season, grade and event key. A transaction-scoped advisory lock serializes configuration, reconciliation and manual overrides. An archived season is never reconciled.

The calendar defaults to America/Indiana/Indianapolis. Date arithmetic uses ISO school dates and UTC calendar-day iteration. Week generation collects five instructional weekdays per week while excluding listed holidays. All nine start/end pairs can then be adjusted manually. Pause freezes the displayed school date at the saved pause timestamp and stops event processing. Resume follows the calendar and catches up. Manual week override changes the current academic week without lowering student XP or deleting already released locations. Per-week locks and encounter overrides take precedence until cleared explicitly.

Three world encounters use the existing boss assignments at Weeks 3, 6 and 9. Optional boss content and assignments remain stored. Opted-in campaigns hide their six optional encounters from the student map and teacher campaign controls. Automatic victory requires at least one required objective and every active enrolled student to have every required objective for that encounter verified complete. Excused, missing and unverified work do not meet this rule. Explicit teacher confirmation still works and is audited. No loot probabilities, keycard bonuses, level thresholds or reward quantities change.

Nine original episodes provide opening, narrative objective, environmental update and closing text. Weeks 4 and 7 use the existing skippable H.A.L.L. season presentation. Boss availability has a separate introduction kind so it cannot imply a victory. Timed CFU hold, quiet mode, reduced motion and shared-device privacy remain in the existing announcement queue. Historical missed weeks are recorded and released quietly, while only the current episode is announced. Rewards and announcements commit atomically with the delivery ledger.

At the end of Week 9, a teacher-only grade summary records verified objectives, net ledger XP, first-time achievement ownership, unique collectible acquisitions, keycard bonus grants and major encounter outcomes. The summary uses existing timestamps and the current grade cohort. It is refreshed when verified data changes. It does not reset or archive progress. The next season is created only through the existing administrator review flow.

### Activation requires approval

The preview does not apply migration 005. Season Control gives a clear unavailable message until the migration is approved and applied. Other gameplay works on migrations 001–004.

Authorized teacher page requests reconcile configured grade campaigns even without an external scheduler. Continuous unattended delivery requires an external invocation. The POST /api/season/reconcile endpoint is disabled unless SEASON_SCHEDULER_SECRET is configured and requires an exact bearer secret. It never accepts a browser-provided teacher or classroom identity. An hourly GitHub Actions example is in docs/season-scheduler.example.yml. It is an inert example, not an installed workflow. Approval is required to set the deployment secret, the matching GitHub secret and URL, and install/enable the workflow. No secrets or production environment variables were changed. GitHub schedules run from the default branch, so activation must be coordinated with an approved release or an approved separate scheduling repository. Use free included minutes only, with no billing upgrade.

A scheduler delay is recovered on the next invocation. The initial implementation scans only configured active grade calendars. It does not poll from student devices or require a browser to stay open. Dry run performs reads under the calendar lock and shows pending delivery IDs without awarding anything.

### Sprint 8 audit corrections

Comparable improvement now requires both source and recheck sessions to be closed or archived. XP request IDs acquire an advisory lock before duplicate checks. Objective batch locking uses a stable student order. Existing teacher revocations still suppress automatic re-award, while earned cosmetics remain lifetime keepsakes after academic corrections. Repeated release and boss-confirmation requests no longer repeat announcements. Separate local PostgreSQL connections verify concurrent XP retries, achievement evaluation, calendar reconciliation and existing import protection.

## Sprint 10 — operational review and classroom presentation

Automation Center remains `/teacher/season-control`; it reuses the same grade calendar, save/pause/resume, dry run, overrides and delivery ledger. Added infrastructure states, weekly story/world/boss schedule, scoped achievement counts and loot history. A configured scheduler secret is not evidence of connection. No durable scheduler heartbeat exists: the UI explicitly reports connection and last external success as unverified/unavailable. Teacher-triggered deliveries are shown separately. Adding a heartbeat with per-run outcome, trigger, timestamp and errors is a next-sprint priority; never infer successful execution from a secret or delivery timestamp.

Migration 006_classroom_quiet.sql adds an RLS-protected classroom presentation policy with updater and timestamp. Only server-authorized staff can write; students receive only their own class boolean through the authenticated private feed. Migration absence falls back to individual preferences; the teacher control is unavailable. Polling propagates changes in about 8 seconds foreground / 30 seconds background. Narration fails silent before the first successful policy response. Quiet announcements enter private history and are marked played, with no resume burst. Personal preferences are retained; rewards and CFU endpoints are untouched. No hosted migrations were applied.

### Boss criteria proposal — approval required, NOT implemented

The current all-active-students × all-required-objectives rule is academically conservative but operationally brittle. An absent student, excused task or late enrollment can hold the whole grade indefinitely. Preserve it until a teacher approves a new policy.

Proposed configuration per grade encounter: (1) explicit eligible cohort captured at reveal, with reviewed late-enrollment additions; (2) student-objective applicability overrides for accommodations and excused work, with reason and actor; (3) configurable completion percentage among applicable records, default 100%; (4) minimum eligible student count and at least one applicable required objective; (5) absence grace deadline and teacher-confirmed exclusions, never inferred from login or XP; (6) explicit teacher review before victory when exclusions exist. Report numerator, denominator and exclusions privately in dry run. Changes need additive storage, audit, replay tests and explicit approval. No academic, grade, XP or reward rule changed in Sprint 10.

## Sprint 12 · Weekly recognition recommendations

`src/lib/recognition/recommend.ts` builds a short teacher-only suggestion list each week. It reuses the sources the automation engine already trusts and never grants anything; every award needs a teacher click.

| Evidence | Source | Notes |
|---|---|---|
| Verified objectives | `objective_progress` with `status='complete'` and `verified_by` set, verified this week | Excused and unverified rows ignored |
| Checkpoint participation | Distinct answered questions in closed/archived Live Checkpoints; milestone 10/25/50/100/200 crossed this week | Participation only, never correctness |
| Personal best week | XP ledger (undo-netted) this week vs the crawler's **best** of the previous four weeks; needs two active prior weeks and ≥20 XP | Marked private/sensitive; dipping never helps |
| Character progression | Level now vs level at start of week (existing thresholds) | |
| Collection milestone | First legendary/mythic find this week, or 10/25/50/100 items crossed | |
| World accomplishment | Epic+ non-academic achievements earned this week | Academic categories excluded |

Selection is round-robin across evidence types, one suggestion per crawler, max 8, crawlers already awarded this week skipped, teacher dismissals remembered per week. It is not an XP leaderboard: XP appears only as a self-comparison. Award narration uses original H.A.L.L. lines (`src/lib/recognition/hall-lines.ts`) through the existing announcement queue. Public celebration requires celebrations on, Hall on, classroom not quiet, award visible, non-private category and no student opt-out; the student is always told privately. No scheduler was added or activated.

## Sprint 13 · Deferred design: scheduled weekly awards (documentation only — nothing implemented or activated)

**Goal.** Teachers can already create *draft* awards with a `publish_on` date (050). Today they publish only when a teacher clicks "Publish due". This design lets them publish on their date with **no second scheduler**: the existing season reconciliation (`reconcile()` in `src/lib/season/server.ts`) delivers them, triggered the same way as everything else in the season (authorized teacher page views, and, only if you approve it later, the existing `/api/season/reconcile` endpoint).

| Requirement | Design |
|---|---|
| One scheduler | Add an `awards` step inside `reconcile(q, seasonId, grade)`. It runs under the same per-season/grade advisory lock. There is no cron, queue or new endpoint. |
| Idempotent publication | Each publication is keyed in the existing `season_deliveries` ledger as `award:<weekly_awards.id>` (`on conflict do nothing`). Within one transaction, `status` changes `draft → active` only `where status='draft'`, so a re-run finds nothing. |
| Teacher cancellation | A draft revoked or deleted before its date is skipped (`status='draft'` filter). Revoking after publication uses the existing `revokeAward` path (XP undone through `undoXp`, record kept). |
| Duplicate reward protection | The XP bonus uses the award's existing `request_id` through `awardXp` (unique `xp_events.request_id`). The unique index `weekly_awards_once` blocks the same title twice per student per week. |
| Quiet mode / celebrations | Publication calls the existing `publish()` helper, so the public celebration rules are the Sprint 12 ones: celebrations on, Hall on, classroom not quiet (006), award visible, non-private category, no student opt-out. The student is always told privately. CFU hold and shared-device scope stay in the announcement queue. |
| Privacy | No new data. The projector and Hall show gamer tags only. |
| Audit | `weekly_award.publish` with `actor_id = null` and `metadata.source = 'season-reconcile'`, so automatic and manual publications can be told apart. |
| Missed events | `publish_on <= schoolDate(now)` publishes late drafts on the next reconciliation. A paused calendar (Season Control) skips the awards step, the same as encounters. An archived season is never reconciled; its remaining drafts stay drafts and are listed for the teacher, not silently published. |
| Activation | Behind a per-classroom `recognition_settings` switch, default **off**. It needs your approval and the hosted migrations 005 + 050 first. The GitHub Actions example (`docs/season-scheduler.example.yml`) stays uninstalled. |

**Note (security audit S13-8).** Reconciliation already runs when teachers view pages, so a GET can write season deliveries. That is acceptable because it is idempotent and locked. It is mentioned here so the awards step is reviewed with that in mind.

**Quarter rollover interaction.** Activating a new quarter (Quarterly Setup Wizard) archives the old season through `startSeason`. Drafts dated after the archive are not published automatically into the new season. They appear in the teacher's award list for a decision.

## Sprint 11 — Bell Work automation boundary

Bell Work uses server clock timestamps and the actual enrolled classroom. Schedule defaults are only those supplied (8.1, 8.2, 7.3, 7.4); Wednesday is automatic, delays are explicit date overrides, and sixth-grade times require configuration. Saved Season Control holidays and active-season bounds apply; no competing academic calendar is created. Each class can select a different lesson. Preparation/publication are explicit teacher actions, with frozen question/guidance/roster evidence.

Post-cutoff check-ins are private silent H.A.L.L. panels, not public announcements or reward events. Attendance is never inferred from missing work. Teacher-confirmed absence survives later submissions, with a private discrepancy alert. Finalizing recap does not freeze responses. Makeup windows preserve the original session/date and teacher absence. No new achievements or XP are granted in A–C; future eligibility needs verified evidence and import dedupe. Polling, not a new external scheduler, refreshes pages. No hosted migrations or scheduler activation.

## Sprint 18 · Curriculum engine: what is deliberately not automated

- **No lesson is ever completed automatically by date.** The teacher selects *Mark complete*. "Behind" on the dashboard is information only.
- **No pacing change is applied without a preview.** Postpone, repeat, insert, move and closure all show a *Preview shift* listing every changed date first. Skip also requires confirmation.
- **Nothing is published on a schedule.** Publish Display + Bell Work is always a teacher action. The scheduler stays disabled, and no cron or external job was added.
- **Boss checkpoint alignment is a preview.** It reports how curriculum Boss days (6th 13/24/43, 7th 13/29/38, 8th 8/23/40) compare with the game's week 3/6/9 encounters. It activates no policy, and changes no XP, eligibility, loot, keycards or achievements. Any future change to Boss timing needs the same approval as the Sprint 10 Boss criteria proposal.
- The Mission Timer runs on the server clock only while a teacher has started it. Nothing starts it automatically.

