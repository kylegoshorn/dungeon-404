# Mac and iPad acceptance: both calendars

**Not done yet.** Claude tested Chromium and WebKit in iPad sizes on a Linux computer. That is not a real iPad.
Fictional students and invented lessons only. Nothing here touches the live site.

## Start (new Terminal window)

```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/academic-calendar-and-visual-pacing && npm ci && npm run build
LAN=1 scripts/rehearsal-sandbox.sh 2027-01-21T11:20:00Z reset calendar
```

- **Mac:** http://127.0.0.1:3098, then Enter as Teacher
- **iPad (same home Wi-Fi):** the `https://…:3443` address it prints
- The copy's clock says Thursday, January 21, 2027, 6:20 in the morning. 6th grade is one lesson ahead, 7th is two behind, 8th is on pace.
- If Git says you have local changes, stop and ask.
- To start over, press Ctrl-C and run the second line again.

## Academic Calendar (My Classes > Academic Calendar)

```text
[ ] January fits the screen; Wednesdays say Late start; January 18 is Off
[ ] Select January 26: Off, Two-hour delay, Normal and Automatic are large and clear
[ ] Off: the preview lists the lessons that move; nothing changes until Save this change
[ ] Save it, then choose Automatic: the day is normal again
[ ] 7th grade only, January 28, Two-hour delay: the 6th and 8th grade stay normal
[ ] A Wednesday set to Normal no longer says Late start
[ ] A week in February: Select several days, From and To, Off, with a note
[ ] School year: all four quarters are shown; an end date may stay empty; overlapping dates are refused
```

## Curriculum Pacing Calendar (Curriculum & Pacing)

```text
[ ] 6th, 7th and 8th show ahead, behind and on pace
[ ] Quarter shows every lesson, the first and last day and the days off
[ ] Mac: drag Lesson 13 to January 27; the page asks what should happen
[ ] iPad: tap Lesson 13, tap Move, tap Move here on January 27; same question
[ ] Preview: the new days are marked; Cancel changes nothing
[ ] Save, then Undo: every lesson is back
[ ] Move is not offered for a taught lesson (Lesson 9)
[ ] One day later, Teach again, Add makeup day and Skip do what they say
[ ] Period 2 still needs Lesson 7: Plan a makeup, then Mark taught
[ ] iPad: scrolling never picks up a lesson by accident; turning the iPad keeps your place
```

## Together

```text
[ ] Swap today's 8th grade lesson with tomorrow's, then open Morning Setup: the new lesson is on the 8th grade card
[ ] Confirm All Lessons; back on the Curriculum Pacing Calendar today's lesson says Prepared and has no Move
[ ] Academic Calendar: January 25 Off. The 8th grade lessons move and it still says On pace
[ ] Student view on the iPad looks as before
```

Date, tester, Mac and iPad model, result: ______________________________
