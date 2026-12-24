# Physical acceptance checklist: final classroom and RPG

Fictional data only. Nothing here touches the hosted site. Claude checked these in emulated browsers, **not on a real iPad, projector or school Wi‑Fi**. That part is yours.

## Start
In a **new** Terminal window on the Mac, on your home Wi‑Fi:

```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/final-classroom-rpg-experience && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:05:00Z reset
```
- **Mac:** http://127.0.0.1:3098
- **iPad:** the `https://…:3443` address the script prints. Always use **https**.
- `reset` deletes only the sandbox's fictional data. Leave it off to keep going where you were.
- If Git says you have local changes, stop and ask. Do not overwrite your artwork.

## Checklist
```text
RACES AND ATTRIBUTES (iPad, both ways up)
[ ] A new Level 1 student can preview all 30 races; none is locked or marked rare
[ ] Each race shows six attributes
[ ] Choosing one asks for confirmation, then it is locked for the quarter
[ ] A student who already has a race is asked once to keep or change it
[ ] Teacher: Students > a student > "Race and stat point corrections" changes it with a reason
[ ] Class text is easy to read

STAT POINTS
[ ] A student with points sees a number on the Crawler button
[ ] Add and remove points, confirm, reload: they are saved
[ ] Points stay after the quarter's race changes

SONG OF THE WEEK
[ ] The Today page shortcut opens it
[ ] A student rates it and can change the rating while it is open
[ ] The average stays hidden until 5 students have voted
[ ] After you close voting, ratings cannot change

LOOT, BACKGROUNDS, H.A.L.L.
[ ] Open a box and tap Skip animation right away: the item appears and the next box opens
[ ] Tap Skip many times quickly: nothing breaks and one box is used
[ ] Every background appears behind the character, and stays after a reload
[ ] H.A.L.L. can be skipped, and moves away when the student types
[ ] A rude or real-looking crawler name is refused; an ordinary one works

WEEKLY BELL WORK EXPORT (Mac)
[ ] Command Center opens it for Grade 7 and Grade 8
[ ] Every period of the grade is listed; no policy is asked for
[ ] The workbook opens in Excel, Numbers or Google Sheets with no names in it
[ ] The private key opens separately and matches the references
[ ] With FICTIONAL answers only: Gemini follows the instructions and asks for your scale

SAFARI CRASH FIXES (iPad)
[ ] Write down the version: Settings > General > About > iPadOS Version
[ ] Answer a Live Checkpoint on the iPad and stay on the "answer received" screen until it returns: the page never reloads by itself
[ ] Turn on Settings > Accessibility > Motion > Reduce Motion, open the sign-in page and sign in: the page never reloads by itself

STILL WORKS
[ ] Bell Work: on time stays on time after a late revision; 5 XP once
[ ] Teach Live: award XP, undo it, excuse Bell Work, see help requests
[ ] Live Checkpoint opens by itself; results show no names
[ ] Morning Setup, Confirm and Lock All Grades, a two-hour delay day
[ ] Projector countdown and Timer Studio, from the back row
```
Write down for any failure: device, orientation, the time on the REHEARSAL bar, and a screenshot.
