# Sprint 12 screenshots

Local production build (`next build` + `next start`) against an isolated local Postgres 16 database seeded with the fictional demo roster. Desktop is 1440×900; iPad is Playwright's iPad Pro 11 (portrait and landscape).

| File | Shows |
|---|---|
| `teacher-hall-settings-desktop.webp` | Recognition switches and per-student privacy |
| `teacher-awards-desktop.webp` | Suggestions from verified records, new award form, history with correct/undo |
| `teacher-showcase-desktop.webp` | Review queue after featuring a submission |
| `teacher-leaderboards-desktop.webp` | Teacher-only full class view |
| `crawler-legends-{desktop,ipad,ipad-landscape}.webp` | Hall of Legends with private trophy shelf |
| `crawler-leaderboards-{desktop,ipad,ipad-landscape}.webp` | Class board + personal progress |
| `crawler-showcase-{desktop,ipad,ipad-landscape}.webp` | Submission form, own submissions, exhibits |

End-to-end checks in the same run: toggles saved; award granted (+10 XP) and a second award undone; crawler pages contained the award and never a real name or the undone award; a non-allowlisted link was refused; submission stayed private until the teacher featured it; no console errors; no horizontal overflow on any page or viewport.
