# Mac and iPad acceptance: calendar release candidate

**Not done yet.** Claude tested Chromium and WebKit in iPad sizes on a Linux computer. That is not a real iPad.
Fictional students and invented lessons only. Nothing here touches the live site.

## Start (new Terminal window)

```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/calendar-release-candidate && npm ci && npm run build
SEED_APART=1 LAN=1 scripts/rehearsal-sandbox.sh 2027-01-21T11:20:00Z reset calendar
```

- **Mac:** http://127.0.0.1:3098, then Enter as Teacher
- **iPad (same home Wi-Fi):** the `https://…:3443` address it prints
- The copy's clock says Thursday, January 21, 2027, 6:20 in the morning. 6th grade is one lesson ahead, 7th is behind and one class has its own plan, 8th is on pace.
- If Git says you have local changes, stop and ask.
- To start over, press Ctrl-C and run the second line again. Do that before each numbered part.

## 1. Academic Calendar (My Classes > Academic Calendar)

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

## 2. Curriculum Pacing Calendar (Curriculum & Pacing)

```text
[ ] 6th, 7th and 8th show ahead, behind and on pace
[ ] Quarter shows every lesson, the first and last day and the days off
[ ] Mac: drag Lesson 13 to January 27; the page asks what should happen
[ ] iPad: tap Lesson 13, tap Move, tap Move here on January 27; same question
[ ] Preview: the new days are marked; Cancel changes nothing
[ ] Save, then Undo: every lesson is back
[ ] Move is not offered for a taught lesson (Lesson 9)
[ ] One day later, Teach again, Add makeup day and Skip do what they say
[ ] iPad: scrolling never picks up a lesson by accident; turning the iPad keeps your place
```

## 3. A makeup for one class, then a snow day (new)

A student: on the iPad's start page open "Choose any of the … demonstration crawlers" and pick one of 8th Grade, Period 1 or Period 2.
The clock: tap **Change time** in the yellow label, enter the exact time, Set time.

```text
[ ] 8th grade calendar: Period 2 still needs Lesson 7. Plan a makeup for today; the text says the other classes get no extra work
[ ] Morning Setup, 8th grade card: Period 2 has the makeup, the grade has Lesson 11
[ ] Confirm All Lessons: all three grades say Confirmed
[ ] Show Period 2 on the projector: Lesson 7. Show 8th Grade: Lesson 11
[ ] Academic Calendar: today Off, all grades. The preview names each prepared Bell Work; save it
[ ] Clock 9:30: neither student has Bell Work, and the Bell Work page lists nobody
[ ] Clock 6:30, Academic Calendar: today Automatic. The day is back
[ ] Clock 9:16: the student of Period 1 has the Bell Work of Lesson 11. Submit an answer
[ ] Academic Calendar: Off is refused now, and the page says why
[ ] Change time, class Period 2, Class start: the student of Period 2 has the Bell Work of Lesson 7
[ ] 8th grade calendar: Period 2 still needs Lesson 11. Nothing was skipped by itself
```

## 4. One class with its own plan (new)

```text
[ ] 7th grade calendar: Period 4 has its own lesson plan. Match the grade's plan shows each difference
[ ] Save is only offered after every difference has a decision
[ ] Morning Setup, 7th grade card: earlier lessons that need a decision are named
```

Date, tester, Mac and iPad model, result: ______________________________
