# Hosted demonstration scenario

A 20–30 minute walkthrough that shows Dungeon 404 from three seats: administrator, teacher and student. **All records are fictional.** No real names, rosters or grades are used at any step.

**Credentials are not in this document.** Demo sign-in on a deployed site needs the demo passcode, and the administrator card also needs the administrator passcode. Both are stored only in Vercel's environment settings. Type them yourself, and don't display them on the projector, in chat, in screenshots or in shared notes. Don't weaken the demo protections to make a demo easier.

## Before you start
| Check | How |
|---|---|
| Which address | Launch-candidate preview (HANDOFF.md). Production (`dungeon-404.vercel.app`) still runs the older release. |
| Which schema | Open `/api/health`. If `migrations` lists only 001–004, the newer features show **"Unavailable · migration … requires approval"** (see "Before the migrations" below). After the approved upgrade (docs/HOSTED_UPGRADE_RUNBOOK.md), all 13 are listed. |
| Projector | Use a second browser window for `/display`, at 125% zoom, with quiet mode on unless you want the sound. |
| Shared device | Use a private window for each role, and sign out between roles. |

## 1. Administrator (5 min)
Sign in with **Enter as Admin** (demo passcode and administrator passcode).
1. **Quarterly Setup** (`/teacher/quarter-setup`): walk through the nine steps up to the preview. Point out the typed `START <NAME>` confirmation, and that the current quarter is never reset. **Don't start a season** during a demo.
2. **Account administration** (`/teacher/accounts`, `/teacher/security`): teacher recovery uses a one-time temporary password and a forced change. Lockouts are cleared with a reason. The legacy short-code report lists students to re-issue. Every action is audited (`/teacher/audit`).
3. **Content Studio** (`/teacher/studio`): a teacher draft goes to administrator review, then publish and retire. Show one achievement and one loot item.
4. **Automation settings** (`/teacher/season-control`): automation is **paused**. Explain that nothing runs on a schedule until a teacher unpauses it, and that the external scheduler is not activated.

## 2. Teacher (12–15 min)
Sign out, then **Enter as Teacher**.
1. **Command Center** (`/teacher`): today's classes, alerts and quick actions.
2. **Lesson Library** (`/teacher/lessons`): open a template, then preview today's classroom lesson. *Publish display + Bell Work* creates today's session.
3. **Bell Work** (`/teacher/bell-work`): the live view while students answer. The deadline closes it, and then the recap.
4. **Attendance**: set on-time / late / excused / missing, with an exception note. Show that "excused" removes the day from the maximum.
5. **CFU** (`/teacher/cfu`): run a Live Checkpoint and show it on `/display/checkpoint`. Point out participation without names on the projector.
6. **XP and seating** (`/teacher/seating`, `?mode=xp`): award Quick XP to one fictional student and show it in the activity feed.
7. **Weekly grading** (`/teacher/grading`): a daily evaluation, then the weekly approval. Mention the safeguard: if a student revises after approval, the week shows **re-approve**, and Canvas and family reports won't use the old grade.
8. **Gemini** (`/teacher/grading/export`): download the workbook (S-numbers, no names), and copy the prompt. **Don't** upload it to any AI service during the demo. A result file has to match the batch's response codes, so on the hosted demo either skip the import or show the recorded run: `docs/launch-candidate/teacher-gemini-validate-desktop.png` (71 valid rows; rejected rows for stale, duplicate, wrong-batch and unknown codes) and `teacher-flag-review-desktop.png`.
9. **Canvas** (`/teacher/grading/canvas`): upload a fictional gradebook CSV. Explain the statuses (update / unchanged / points mismatch / needs re-approval / unmatched). It is a download only; nothing is sent to Canvas.
10. **Parent reports** (`/teacher/reports`): one student's PDF, then a combined download (zip). Open the multilingual sample `docs/launch-candidate/sample-multilingual-report.pdf` to show Spanish and Chinese text kept intact.

## 3. Student (6–8 min)
Sign out, then **Enter as Student** (or use a printed fictional sign-in card).
1. **Orientation** (`/crawler/welcome`): confirm the class, pick a generated gamer tag. It can be skipped and resumed.
2. **Character customization** (`/crawler/character`, `/crawler/inventory#equipment`).
3. **Classroom activities**: Live Checkpoint (`/crawler/checkpoint`) while the teacher runs one, plus quests and objectives.
4. **Bell Work** on the dashboard (`/crawler`): answer, then revise before the deadline. The teacher view updates.
5. **Achievements** (`/crawler/codex?tab=achievement`), **Inventory** (`/crawler/inventory`), **Loot Vault** (`/crawler/loot`).
6. **Leaderboards** (`/crawler/leaderboards`): gamer tags only, never real names. Students can hide themselves in Settings.
7. **H.A.L.L. Monitor**: the announcer button (sound, subtitles, replays). Quiet mode silences it.
8. **Sign out** and show that the next person on a shared iPad sees the sign-in screen, not the previous student.

## Before the migrations: the unavailable states
On the hosted database as it is today (001–004), the demo still works, but these pages show an **"Unavailable · migration … requires approval"** panel instead of crashing: Lesson Library, Bell Work, attendance, grading, Gemini, Canvas, reports, Sign-in Security extras, Quarterly Setup calendars, Roster Import, Hall of Legends, Weekly Awards, Showcase and Season Control. Use them to explain the approval gate.

This is verified on every page by `tests/legacy_schema_browser.py`: 46 administrator, 45 teacher and 23 student pages, 0 errors.

## After the demo
- Sign out of every role and close the private windows.
- Don't reset the hosted demo during class hours. A reset only affects fictional data, but it signs everyone out.
