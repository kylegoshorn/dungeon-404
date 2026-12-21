# January 4, 2027 · Teacher workday classroom rehearsal checklist

Purpose: the physical checks that automated tests cannot replace. Use fictional demo accounts only; no real student names, PINs or work.
Prerequisites:
- the hosted release has been separately authorized;
- the read-only migration-history check is done (21 Dec 2026: 17 migrations, `docs/MIGRATION_AND_DEPLOYMENT_READINESS.md` §3a);
- the `011`–`014` activations are confirmed (16 Dec) and `scripts/hosted-upgrade.sh` is finalized for the 17-file baseline (done 21 Dec);
- a verified encrypted backup exists, and the migrations and staging build follow `HOSTED_RELEASE_INSTRUCTIONS.md` §A–§C.
Mark each line Pass / Fail / Not tried, with a note. Any Fail in the "Launch-critical" column means do not launch students on January 5 without a fix or a workaround.

| # | Check (device) | Acceptance ID | Launch-critical |
|---|---|---|---|
| 1 | Classroom iPad, Safari: open the site, sign in with a fictional six-digit PIN that starts with 0 (e.g. 048213). The number keyboard appears, the page does not zoom, the PIN is not shown. | IPAD-01, IPAD-02 | Yes |
| 2 | Same iPad: rotate portrait ↔ landscape on Bell Work, character and rankings. Nothing is clipped; text stays readable from a normal seated distance. | IPAD-03, IPAD-04 | Yes |
| 3 | Type a Bell Work answer, turn Wi-Fi off, press Submit. The draft stays and a retry message shows. Turn Wi-Fi on, retry: exactly one submission, the draft clears. | IPAD-06 | Yes |
| 4 | Two fictional students with the same first name and last initial sign in on two iPads. Each sees only their own work. | IPAD-01, IPAD-05 | Yes |
| 5 | Enter a wrong PIN 8 times on one fictional account: that account locks; another student on the same Wi-Fi can still sign in. | IPAD-01/18 | Yes |
| 6 | VoiceOver on: Bell Work question, answer box, Submit and Ascension buttons are announced with names. Settings → Accessibility → Reduce Motion on: no large motion. | IPAD-15 | No (record) |
| 7 | Character, navigation, music review and inventory on the iPad; Ascension buttons are easy to tap (48 px). | IPAD-10–13 | No (record) |
| 8 | School laptop: Unified Teacher Cockpit opens in the right grade and period automatically at the bell; manual override works. | DAY-01, TCHR-01 | Yes |
| 9 | Projector: open the projector window from the cockpit, drag it to the projector, press Fullscreen. Switch Lesson → CFU → Music → East Time → Timer: the same window is reused, no student names appear. | DAY-14, DAY-15, TCHR-03 | Yes |
| 10 | CFU on the projector: answers stay hidden until reveal; the countdown reaches zero and reveals automatically. | DAY-14 | Yes |
| 11 | Timer: start, pause and resume in the cockpit; the projector follows within a second or two. | TCHR-04 | Yes |
| 12 | Unplug the projector cable or close the window, then reopen it from the cockpit: it reconnects and shows the current mode. | DAY-15 | Yes |
| 13 | Classroom audio: music review and H.A.L.L. sounds are audible at a normal volume and stay quiet while students type. | IPAD-12, DAY-14 | No (record) |
| 14 | School Wi-Fi with 25+ devices: sign-in and Bell Work submission stay responsive (note the time to sign in). | IPAD-01, IPAD-06 | Yes |
| 15 | Morning Setup on the laptop for the January 5 schedule: confirm the lesson for every grade; a deliberately failed grade can be retried without redoing the others. | DAY-17, TCHR-02 | Yes |
| 16 | Teach Live: take attendance for a fictional period, undo it, award and correct XP, use reviewed bulk XP. | TCHR-05, TCHR-06, TCHR-10, TCHR-12 | Yes |
| 17 | Hosted schedule change (Wednesday or two-hour delay) shows the right Bell Work window on the iPad. Needs the authorized hosted database. | DAY-16, TCHR-07 | Yes |
| 18 | Canvas: export the fictional weekly grades CSV and import it into a Canvas sandbox or test course (never a real gradebook during rehearsal). | GRAD-08 | No (before first grading Friday) |
| 19 | Teacher school laptop and iPad general usability; note anything confusing. | TCHR-15 | No (record) |
| 20 | Classroom iPad in **landscape**. While H.A.L.L.'s orientation is on screen, type a Bell Work answer, then tap outside the box (or press the keyboard's hide key) to close the keyboard. H.A.L.L. stays away and nothing covers **Submit Bell Work**. Tap Submit: the answer saves, and H.A.L.L. returns afterwards. Scroll: the Today/Character/Activities/Collection/Profile bar never hides half under the header. (Automated in Chromium and WebKit by `bell-hall-landscape-browser`; physical iPad Safari not yet tested.) | IPAD-02, IPAD-03 | Yes |
| 21 | School laptop, Teach Live: **Student tools: on** is clearly readable (yellow button, dark text). | TCHR-15 | No (record) |
| 22 | Sign-in Security: if any real account is listed, do the staged six-digit PIN replacement (`HOSTED_RELEASE_INSTRUCTIONS.md` §D) until the banner says every real account has a six-digit PIN. | IPAD-01 | Yes (if real accounts exist) |

After the rehearsal: record the results in `docs/CLASSROOM_ACCEPTANCE_EVIDENCE.md` (Physical column) and delete any fictional rehearsal accounts that should not stay.
