# Mac acceptance

Fictional students only. Nothing here touches the live site. **Not done yet.**

## Start (new Terminal window)
```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/art-production-and-launch-polish && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:05:00Z reset
```
- **Mac:** http://127.0.0.1:3098
- **iPad:** the `https://…:3443` address it prints
- To test the approved version instead, use `7319cb1b24bf4861c923f3060589f520dbc359d0` in place of `origin/feature/art-production-and-launch-polish`.
- If Git says you have local changes, stop and ask.

```text
TEACHER
[ ] Sign in; the toolbar is one row and nothing is cut off
[ ] Morning Setup: choose a lesson, Confirm and Lock All Grades, try a two-hour delay day
[ ] Teach Live: award XP and undo it, excuse Bell Work, see a help request
[ ] Live Checkpoint: launch one; results show no names
[ ] Enrollment: open a class, see the code and QR, lock it again
[ ] Command Center > Weekly Bell Work Export for Grade 7 and Grade 8; the file opens in Excel or Numbers
[ ] Song of the Week: create one, open voting, close voting

TEACHER > COLLECTIONS
[ ] Preview gallery: switch race and appearance quickly; the original stays beside the equipped one
[ ] Every item has a label; the Viking helmet says Unfinished artwork
[ ] All five seasons say Hidden from students
[ ] Each switch turns its feature off and on again

OPTIONAL: ARTWORK PRODUCTION CENTER
[ ] npm run art:center opens on this Mac (see docs/art-production/ART_CENTER.md)
```
Date, tester, result: ______________________________
