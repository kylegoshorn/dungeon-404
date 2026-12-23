# Physical acceptance checklist: classroom acceptance polish

Fictional data only. Nothing here touches the hosted site. Claude checked all of this in emulated browsers, **not on a real iPad, projector or school Wi‑Fi**.

## Start
In a **new** Terminal window on the Mac, on your home Wi‑Fi:

```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/classroom-acceptance-polish && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T14:05:00Z reset
```
- **Mac:** http://127.0.0.1:3098
- **iPad:** the `https://…:3443` address the script prints. Always use **https** on the iPad (see below).
- `reset` deletes only the sandbox's fictional data. Leave it off to keep going where you were.

After that you do not need Terminal again until you stop with Ctrl‑C. To change the time, sign in as the teacher and tap **Change time** in the yellow REHEARSAL bar.

## Why the iPad must use https
Typing the Mac's address with `http://` lets the page load, but signing in sends you back to the sign‑in page. The app marks its sign‑in cookie as HTTPS‑only, exactly as in production, so the iPad discards it on a plain `http://` network address. The Mac itself is an exception, because browsers trust `127.0.0.1`. That protection was kept. The supported route is the sandbox's own `https` address.

## Checklist
```text
REHEARSAL CLOCK (Mac)
[ ] The yellow REHEARSAL bar shows on teacher, student and projector pages
[ ] Change time > pick 8th Grade Period 1 > "5 minutes before Bell Work opens": the bar changes on every device
[ ] Pause stops the clock everywhere; Resume starts it again

BELL WORK (iPad student + Mac teacher)
[ ] Before opening time the student sees when Bell Work opens
[ ] Submit on time: the button changes and H.A.L.L. confirms it; XP is added once
[ ] Jump to "1 minute after the on-time cutoff" and revise the answer: it still says on time
[ ] A second student whose FIRST answer is after the cutoff shows Late
[ ] Approve a new fictional student after Bell Work was published: they get it right away

TEACH LIVE (Mac, then iPad both ways up)
[ ] Award XP: one tap on a seat awards; the seat shows only XP information
[ ] Bell Work: each seat shows only Bell Work status; Excused works without typing a reason
[ ] Project Help: only help requests show
[ ] A student without a seat is listed and can be tapped

LIVE CHECKPOINT
[ ] Start one: it opens by itself on the student iPad on any page
[ ] Portrait and landscape: the question and all answers fit; one tap answers
[ ] Reveal: the projector shows a results graph with no names

STUDENT PAGES (iPad both ways up)
[ ] Today shows today's work; Crawler shows the character
[ ] Only one set of navigation buttons
[ ] Race choice opens at level 1, class choice at level 3; catalog cards are not cut off
[ ] Typing a crawler name works; a rude or real-looking name is refused
[ ] Collection > Inventory: change border and background; both stay after a reload

PROJECTOR (real projector, back row)
[ ] 8th grade shows Top 3 with portraits, medals and XP; no real names
[ ] The crawler roll scrolls and can be paused; Bell Work is still the biggest thing
[ ] The projector clock matches the REHEARSAL bar

WEEKLY GRADING CENTER
[ ] Command Center opens it; the eight steps run in order for 7th and 8th
[ ] Export for Gemini > use the fictional file in Gemini > import > check > Canvas export opens in a spreadsheet
[ ] An old file is refused with a clear message
```
Write down for any failure: device, orientation, the time on the REHEARSAL bar, and a screenshot.
