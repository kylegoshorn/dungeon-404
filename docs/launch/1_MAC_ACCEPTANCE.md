# Page 1: Mac check

At home. Fictional students only. Nothing here touches the live site. **Not done yet on this version.** Claude tried the starred (★) steps in Chromium on a Linux computer; that does not replace your Mac.

## Start (new Terminal window)
```bash
cd ~/dungeon-404 && git restore docs/character-phase-2/review-bundle.json public/art-studio.js public/art-studio.css
git fetch origin && git checkout --detach e614036bc4b8281ca91621ba7288e48c8c59d66d && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-05T13:45:00Z reset
```
- **Mac:** http://127.0.0.1:3098, in a **new private window**, then **Enter as Teacher**
- **iPad:** the `https://…:3443` address it prints
- The copy's clock says Tuesday, January 5, 8:45 in the morning. **Change time** in the yellow REHEARSAL bar moves it.
- Every build rewrites three helper files. The first line puts exactly those three back. If Git still says you have local changes, stop and ask.
- Stop with Ctrl-C. To start over, run the second line again.

## The morning (clock at 8:45)
```text
[ ] Signed in; the toolbar is one row and nothing is cut off
[ ] ★ Morning Setup > Confirm All Lessons: 6th, 7th and 8th say Confirmed
[ ] ★ Command Center > Today's schedule > Two-hour delay > Apply today: the message names the class that moved
[ ] ★ The same with Automatic: back to the normal times
[ ] Change time to Wednesday, January 6, 8:45: the schedule says late start by itself. Change it back
```

## Two tabs at once (this is what was corrected)
```text
[ ] ★ Tab 2: The Anarchist's Cookbook, 8th grade. Move a later lesson down, then Preview changes. Do not save yet
[ ] ★ Tab 1: choose Two-hour delay. Now press Apply today, and right after it Save new order in tab 2
[ ] ★ Each tab says it was saved, or says plainly why not. Nothing hangs
[ ] If one was refused: reload it and try again; it works
[ ] ★ Cookbook > Recent sequence changes > Undo, Confirm undo. Tab 1: back to Automatic
[ ] Reload both: lessons and times are as before
```

## Teaching (Change time to 9:05)
```text
[ ] Teach Live: award XP and undo it, excuse Bell Work, see a help request
[ ] The class shown is the right one; after switching, no student of the other class is left on the page
[ ] Open Display: move between Morning Setup, Teach Live and Timer; the display never goes blank
[ ] Live Checkpoint: launch one; results show no names
[ ] Enrollment: open a class, see the code and QR, lock it again
[ ] Song of the Week: create one, open voting, close voting
[ ] Teacher > Collections: all five seasons say Hidden from students
```

## Export and leaving
```text
[ ] ★ Weekly Bell Work Export, Grade 8: Download Excel workbook, then Download private key
[ ] Both open in Excel or Numbers. The workbook shows no names (S001…); only the private key does
[ ] Sign out, then press the browser's Back button: no student information appears
```
Date, macOS and browser, result: ______________________________
