# Combined checklist: Dungeon 404 and Miller Bell Work

The two apps are separate: different sites, databases, backups and approvals. Do one app completely before starting the other. **Never use one app's database address with the other.**

```text
BEFORE THE RELEASE
[ ] Dungeon 404: Gemini approved the final commit
[ ] Miller: approved commit 12ea037a720d8bc52858c786fb0dfe9ebac5852a is the one to release
[ ] Both: Mac and iPad checks done with fictional students only
[ ] Both: Kyle has written down his approval for backup, migration and deployment

RELEASE WEEKEND, JANUARY 2-3 (each app separately, nobody signed in)
[ ] Dungeon 404: check, encrypted backup, restore test, migrations 100-102, verify, deploy
[ ] Dungeon 404: read-only look at the live site; every class says LOCKED
[ ] Miller: its own runbook, start to finish (backup, migrations, deploy)
[ ] Miller: Enrollment says All classrooms locked
[ ] Both: backup vault closed afterwards

MONDAY, JANUARY 4: TEACHER REHEARSAL
[ ] Dungeon 404: Kyle, page 5 of this guide
[ ] Miller: Mr. Greiner, docs/launch/5_JANUARY_4_REHEARSAL.md in the Miller project
[ ] Both: projector readable from the back row, one iPad on school Wi-Fi
[ ] Both: go or no-go written down

TUESDAY, JANUARY 5: STUDENTS
[ ] District sign-off for real students is recorded
[ ] Question on the board and paper slips ready, in both rooms
[ ] Open registration for ONE class at a time, approve, then lock
[ ] End of day: every class locked, no request left waiting

FRIDAY, JANUARY 8
[ ] Dungeon 404: Weekly Bell Work Export for Grade 7 and Grade 8
[ ] Miller: Weekly Bell Work Export
[ ] Private student keys stay on the teacher's computer. Never upload them
```

## Easy to mix up
| | Dungeon 404 | Miller Bell Work |
|---|---|---|
| Teacher | Kyle | Mr. Greiner |
| Student PIN | **6** digits | **4** digits |
| Student creates | First name, last initial, PIN, then a character | First name, last initial, PIN |
| Registration | One lock per class | **Two** locks: Kyle's school-wide switch, then the class |
| Migrations waiting | 100, 101, 102 | See Miller's own runbook |
| Fictional copy | `scripts/rehearsal-sandbox.sh` | `npm run rehearsal -- --ipad` |

Miller's guides are in the Miller project, folder `docs/launch`. Nothing in Miller was changed for this page.
