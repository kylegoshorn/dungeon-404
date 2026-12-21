# January 5, 2027 · Student launch checklist

Only after all of the following:
- the independent review (Gemini, 21 Dec: approved, no code corrections);
- explicit authorization for hosted release activity;
- the migration-history check (done 21 Dec, read-only);
- the finalized `hosted-upgrade.sh` (done 21 Dec, rehearsed 28/28);
- a verified backup;
- the migrations applied by the teacher (`HOSTED_RELEASE_INSTRUCTIONS.md`);
- a passed January 4 rehearsal (every launch-critical line).

## Before school
- [ ] Production shows the approved release commit (Vercel deployment page), promoted by the teacher, not by an agent.
- [ ] `DEMO_MODE` and real-student settings match `docs/PRODUCTION_DATABASE_PLAN.md`. No environment variables were changed by agents.
- [ ] Real students only after the production conversion (`PRODUCTION_DATABASE_PLAN.md` §5). On 21 Dec the hosted database was still the shared demo database (no production marker); previews must not reach real student data.
- [ ] Sign-in Security banner: every real student account has a six-digit PIN (staged replacement done on January 4; new PIN cards printed).
- [ ] A fresh verified backup from this morning: `bash scripts/d404-backup.sh backup weekly`.
- [ ] The teacher can sign in, and Account Security shows no unexpected lockouts.
- [ ] Morning Setup: today's lessons confirmed for 6th, 7th and 8th grade; the schedule type is correct (standard, Wednesday or delay).
- [ ] Projector window opened from the cockpit, fullscreen, showing the lesson display with no student information.
- [ ] Printed fallback: student usernames and PIN cards held by the teacher (never projected), and the standalone projector routes (`/display/...`) written down in case the cockpit window fails.

## First period
- [ ] Students sign in with six-digit PINs; leading zeros work.
- [ ] Bell Work submits; on-time and late states match the bell schedule.
- [ ] Attendance in Teach Live; Bell Work never marks anyone absent automatically.
- [ ] One XP award and one correction behave as expected; the Ascension panel loads.

## During the day
- [ ] Watch for lockout notices and use Account Security recovery tools rather than resetting many PINs at once.
- [ ] Note any problem with the time, period, device and what was on screen. Do not copy student work into notes.

## After school
- [ ] Backup again.
- [ ] Record issues for the first-week fix list. Anything that touched data integrity → follow `ROLLBACK_AND_RECOVERY.md`.
