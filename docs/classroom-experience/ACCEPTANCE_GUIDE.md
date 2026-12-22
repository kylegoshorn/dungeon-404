# Classroom acceptance testing guide (Dec 22, 2026 – Jan 5, 2027)

Three layers, kept separate on purpose:

| Layer | Who / where | Status |
|---|---|---|
| **A. Automated** | Unit, PGlite and PostgreSQL 17 tests; production build; Chromium and WebKit browser scripts at iPad portrait 768×1024 and landscape 1024×768 (and desktop where supported) | Done by Claude, fictional data. See `TEST_RESULTS.md`. **Browser emulation is not a physical iPad.** |
| **B. Teacher acceptance** (★ = also run on staging after deploy) | Teacher, on a laptop with the local sandbox or staging, demo accounts | To do, Dec 22 – Jan 3 |
| **C. Physical classroom** | Teacher, real iPads, school Wi-Fi, the classroom projector | To do, Jan 4 rehearsal. **Not verified by Claude.** |

Use fictional demo accounts only until Jan 5.

## B. Teacher acceptance checklist
Practice with `scripts/rehearsal-sandbox.sh 2027-01-05T14:20:00Z` (local, fictional, clock set to launch day 9:20 a.m.), or on staging with the demo accounts.

**Enrollment and characters**
1. ★ Classroom Management → **Create missing classes**: the six classes appear and all are LOCKED. Running it again changes nothing.
2. ★ Student Enrollment:
   - open 8.1 for 15 min and show the code on the projector (no names or PINs);
   - in a second browser window, a demo student registers with first name, last initial, code and PIN twice;
   - the request shows on your screen; pick a seat and approve;
   - the student signs in and completes the character steps to the dashboard.
3. ★ **Lock**. A new registration attempt is refused; the existing student still signs in.
4. Register two students with the same first name and last initial. Both are allowed; a same-name + same-PIN request is flagged **PIN conflict** and approval is refused.
5. **New code**: the old code no longer works.

**Morning Setup and Cookbook**
6. ★ Morning Setup:
   - private notes are at the top;
   - pick a different lesson;
   - edit the display;
   - save *Today only*, preview, lock;
   - the projector shows the edit and the Cookbook lesson is unchanged.
7. Repeat with *Current quarter*, then *Permanent curriculum*; the Cookbook shows the right version for each.
8. ★ Cookbook:
   - drag a lesson down two places (also try ↑/↓);
   - Preview shows the date changes for both classes of the grade;
   - Save;
   - Undo restores the order;
   - taught lessons cannot move.
9. Write a private note and a reflection; neither appears on the projector or a student page.

**Calendar**
10. ★ Academic Calendar: mark a weather closure on a future day. Preview shows lessons moving to the next instructional day. Save. Remove the exception and the lessons move back.
11. Mark a Wednesday schedule and a two-hour delay. The Rehearsal page shows the new Bell Work times for that day.

**Teach Live and automatic class**
12. ★ At a scheduled time (sandbox clock 9:20 on Jan 5): Teach Live shows **8th · Period 1** with **Automatic**.
13. Switch to another class: **Manual override**. **Return to automatic** goes back.
14. Select seats in *Bell Work Excused*, then try to switch class: you are asked first.
15. 7th/8th modes are Award XP, Bell Work Excused and Project Help. 6th grade shows Award XP and Project Help, the Typing.com reminder, and no Bell Work controls.
16. Award XP to a seat: the student's level and Ascension update. Undo works.

**CFU**
17. ★ CFU opens on the scheduled class. Choose **15s** and launch a quick check.
    - The countdown shows on the teacher screen, the projector and the student window.
    - At zero all three show **Time's up** and the results appear.
18. Launch another check and press **Reveal now (ends responses)**: responses end and results show.
19. Reload the student window mid-countdown: it shows the remaining time, not a restart.

**Grading and records** (unchanged this sprint; regression only)
20. Weekly Bell Work Grading approves a week; Gemini CSV and Canvas Grade Export download.
21. Student Management: deactivate a demo student. Permanent deletion is not offered to the teacher account.

**Rehearsal**
22. Rehearsal page:
    - choose Jan 18, 2027: Day off, no Bell Work, no lesson;
    - choose Jan 5: day 1, Bell Work at 9:15 for 8th P1;
    - nothing else changes.

## C. Physical classroom checks (Jan 4 rehearsal; NOT verified by Claude)
| # | Check | Pass? |
|---|---|---|
| P1 | On 3+ real student iPads (portrait and landscape), on school Wi-Fi: `/join` loads; the keyboard does not hide the fields; the numeric keypad appears for the PIN; the QR code scans from the back row | |
| P2 | Character creation on a real iPad: race gallery, look picker and confirm fit both orientations; it resumes after locking the iPad | |
| P3 | Projector: the enrollment code and QR are readable from the back of the room; no names or PINs are visible | |
| P4 | CFU countdown on the projector and 3+ iPads at the same time: they agree within about 1 s on school Wi-Fi. Turn Wi-Fi off and on during a countdown on one iPad: it shows the correct remaining time after reconnecting | |
| P5 | The projector window reconnects after the projector laptop sleeps or the network drops (CFU board and Bell Work display) | |
| P6 | Teach Live seating chart on the teacher iPad or laptop: drag-free tap selection works; the toolbar has exactly five items | |
| P7 | Cookbook drag and drop on a real iPad with touch (and ↑/↓ as a fallback) | |
| P8 | School content filter and firewall: the site, fonts and QR images load; no blocked requests | |
| P9 | Sound: H.A.L.L. and Broadcast audio through the classroom speakers at a sensible volume | |
| P10 | Bell Work at the real bell on Jan 5, 8th P1: opens 9:00, bell 9:15, on time until 9:18, closes 10:00 | |

Write down any failure with the iPad model, iPadOS version, orientation and time, and send it to Claude.

## Go / no-go for Jan 5
Go when:
- B1–B22 pass on staging or the sandbox;
- P1–P10 pass on Jan 4;
- the migration and deploy (`DEPLOYMENT.md`) are done and the smoke test passes.

If an item fails and has a classroom fallback (paper Bell Work, standalone projector or timer), it does not block the launch; note it.
