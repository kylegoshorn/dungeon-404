# All 67 achievements

Built from the real catalog by `data/build-achievement-audit.mjs`. The same table for a spreadsheet: `data/achievements.csv`.

True for every row, so not repeated below: **none gives XP**; each is **permanent and can be earned once per student for life**; duplicates are impossible because the database accepts one record per student and achievement; if you revoke one, it is never awarded automatically again.

## Participation

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **The Tutorial Wasn't Optional** | common | Teacher confirms the course orientation activity is complete. | None | No | Yes, every award | Yes. The welcome steps store "done" or "skipped" on the student record. | Low. A student can tap through quickly; it is a one-time common badge. | **Automate next.** Award when the student finishes the welcome steps. Require an explicit "done": older records without a value count as done in the code and must not be used. |
| **Corporate Employee of the Minute** | common | Teacher recognizes a helpful moment. | None | No | Yes, every award | No. | None beyond a wrong tap. | **Teacher decides.** Keep. Good candidate for the "recognize now" tray. |
| **Great Question, Crawler** | common | Teacher recognizes a question that helped others learn. | None | No | Yes, every award | Yes. The quick XP reason "Great question" is stored with the teacher and an undo mark. | Low. The teacher already chose the reason. | **Automate next.** Award on the first quick XP with this reason that is not undone. |

## Problem-solving

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Read the Manual?!** | uncommon | Teacher confirms the student read the directions before starting. | Item: Glasses of Reading the Manual | No | Yes, every award | No. Reading directions is not recorded. | None beyond a wrong tap. | **Teacher decides.** Keep. It is the only easy source of its item besides loot; offer it in a "recognize now" tray. |
| **It's Alive!** | uncommon | Teacher confirms the student ran their first working program. | None | No | Yes, every award | Partly. A verified objective can stand for "first working program". | Low, the teacher verifies the work. | **Link to an objective (sprint 2).** Link the badge to one objective per grade. Verifying the objective awards it. |
| **The Duck Was Right** | rare | Teacher confirms the student found and fixed a bug independently. | None | No | Yes, every award | Partly. A verified debugging objective can stand for it. | Low, the teacher verifies the work. | **Link to an objective (sprint 2).** Link to the debugging objective of the grade; keep the manual award as well. |
| **The Department of Unexpected Outcomes** | rare | Teacher recognizes a creative or unexpected solution. | None | No | Yes, every award | No. | None beyond a wrong tap. | **Teacher decides.** Keep. |
| **Error 404: Bug Not Found** | epic | Teacher confirms a project ran correctly at check time. | None | No | Yes, every award | Partly. A verified project objective can stand for it. | Low, the teacher verifies the work. | **Link to an objective (sprint 2).** Link to the project objective that includes a run check. |
| **Tried It First** | uncommon | Teacher recognizes strong independent effort before asking for help. | None | No | Yes, every award | No. Help requests must not be used, so asking for help never costs anything. | Automating it would discourage asking for help. | **Teacher decides.** Keep. |

## Typing practice

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Keyboard Gladiator** | rare | Teacher confirms the weekly typing practice goal (e.g. 15 minutes) was met. | None | No | Yes, every award | Yes, when typing practice exists as an objective (category "Typing practice"). Typing.com itself sends nothing. | Low. Must never be inferred from XP or sign-ins. | **Automate next.** Award on the first verified typing objective. |
| **Home Row Hero** | uncommon | Teacher confirms consistent typing practice for a week. | None | No | Yes, every award | Yes, same source as above. | Low. | **Automate next.** Award on three verified typing objectives in one quarter. Excused ones are left out, never counted against the student. |

## Academic improvement

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Academic Plot Armor** | epic | Teacher confirms sustained effort through a challenging unit. | None | No | Yes, every award | No reliable evidence. | Judging effort automatically would be wrong and sensitive. | **Teacher decides.** Keep as a private teacher recognition. |
| **Unexpected Character Development** | rare | Teacher confirms improvement over a previous assessment. | None | Yes | Indirectly (teacher verifies or records) | Yes. A wrong first answer followed by a correct answer on the linked recheck question. | A student could answer wrong on purpose and then right. One badge, once, no XP. | **Repair.** Already awarded automatically, but the student page still says "Teacher confirms". Correct the text only. |
| **The Redemption Arc** | epic | Teacher confirms meaningful recovery after a difficult start. | None | No | Yes, every award | No reliable evidence. | Publicly labels an earlier struggle. | **Teacher decides.** Keep, private. |
| **The Comeback Kid** | epic | Teacher confirms a strong recovery within a week or unit. | None | No | Yes, every award | No reliable evidence. | Publicly labels an earlier struggle. | **Teacher decides.** Keep, private. |

## Assignment completion

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **The Return of the Missing Assignment** | rare | Teacher confirms a previously missing assignment was submitted. | None | No | Yes, every award | No. The app stores when the teacher verified, not when the student handed in. | Handing in late on purpose would pay off if automated. | **Teacher decides.** Keep, private. |
| **Mini-Challenge Master** | rare | Teacher confirms all mini-challenges on a floor are complete. | None | No | Yes, every award | Yes, when mini-challenges exist as objectives. | Low. | **Automate next.** Award when every required mini-challenge of one week is complete, at least two; excused ones are left out of the set. |
| **Project Launch Day** | rare | Teacher confirms a complete project submission. | None | Yes | Indirectly (teacher verifies or records) | Yes. A verified objective of category Project. | Low. | **Repair.** Already awarded automatically, but the text says "Teacher confirms". Correct the text only. |
| **Quiz Survivor** | uncommon | Teacher confirms the floor quiz was completed. | None | Yes | Indirectly (teacher verifies or records) | Yes. A verified objective of category Quiz. | Low. | **Repair.** Already awarded automatically, but the text says "Teacher confirms". Correct the text only. |
| **Objectively Awesome** | uncommon | Have 5 objectives verified complete by your teacher. | None | Yes | Indirectly (teacher verifies or records) | Yes, verified objectives. Nothing counts if no objectives are created. | Objectives are written by hand; excused ones do not count. | **Keep.** Keep; show "3 of 5". |
| **Objective Overachiever** | rare | Have 15 objectives verified complete by your teacher. | None | Yes | Indirectly (teacher verifies or records) | Yes, verified objectives. Nothing counts if no objectives are created. | Objectives are written by hand; excused ones do not count. | **Keep.** Keep; show "3 of 5". |

## Positive classroom habits

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Functioning Human** | common | Teacher confirms the student was prepared and ready. | None | No | Yes, every award | Partly. On-time Bell Work is recorded for grades 7 and 8 only. | Low. | **Suggest, teacher taps.** Suggest after five on-time openings; the teacher taps to award. Grade 6 stays manual. |
| **Bell Work Speedrun** | uncommon | Teacher confirms bell work was completed within the time expectation. | None | No | Yes, every award | Yes, submission time and bell time are recorded. | Rewards speed: rushed answers, and unfair to students with extra time. | **Teacher decides.** Do not automate as a speed award. Reword to "settled in and on task". |
| **A Remarkably Productive Tuesday** | uncommon | Teacher confirms an exceptionally productive class period. | None | No | Yes, every award | Partly. The weekly suggestions already detect a personal best week. | Low. Compares a student only with their own earlier weeks. | **Suggest, teacher taps.** Add it as a one-tap choice to the existing weekly suggestions. |
| **Focused Like a Laser** | uncommon | Teacher recognizes focused attention during instruction. | None | No | Yes, every award | Yes. The quick XP reason "Focused work" is stored. | Low. | **Automate next.** Award after three different days with this reason. |
| **Certified Clean Workstation** | common | Teacher recognizes a clean, cared-for workstation. | None | No | Yes, every award | No. | None beyond a wrong tap. | **Teacher decides.** Keep. Suited to awarding a whole table at once. |

## Classroom collaboration

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Team Player Plus** | rare | Teacher recognizes outstanding collaboration. | None | No | Yes, every award | No. | None beyond a wrong tap. | **Teacher decides.** Keep. |
| **Officially Helpful Crawler** | uncommon | Teacher recognizes appropriate peer support. | None | No | Yes, every award | Yes. The quick XP reason "Helping a classmate" is stored. | Low. Counting different days stops one lively lesson from filling it. | **Automate next.** Award after three different days with this reason. |
| **Incident Participant** | uncommon | Participate in a completed classroom event. | None | Yes | Indirectly (teacher verifies or records) | Yes, the event contributions the teacher records. | Absent students miss it, but any later event counts. | **Keep.** Keep. |

## Seasonal completion

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Certified Dungeon Survivor** | legendary | Teacher confirms the season's core objectives are complete. | Item: Flag of Floor Nine | No | Yes, every award | Yes, if the quarter has required objectives. | Without a minimum, a quarter with one objective would give a legendary badge. | **Suggest, teacher taps.** In week 9 list the students whose required objectives are all complete or excused (at least five complete). The teacher confirms the list once. |
| **Boss? Handled.** | rare | Be enrolled when your class completes a boss encounter. | None | Yes | Indirectly (teacher verifies or records) | Yes, the week record of the grade. | Checked only at the moment of victory. A student whose check fails or who changes class that day waits for the next victory. | **Repair.** Check again later, but only for students who were enrolled at the time of the victory. |
| **Halfway Down** | uncommon | Reach Floor 5. | None | Yes | Indirectly (release or calendar) | Yes, the week record of the grade. | Releasing a week early by mistake gives it to the whole grade for good. Late arrivals wait for the next release; after week 9 they miss it. | **Repair.** Award from the calendar week, not from the release click; include late arrivals the next day. |
| **Rock Bottom (Positive)** | epic | Reach Floor 9. | None | Yes | Indirectly (release or calendar) | Yes, the week record of the grade. | Releasing a week early by mistake gives it to the whole grade for good. Late arrivals wait for the next release; after week 9 they miss it. | **Repair.** Award from the calendar week, not from the release click; include late arrivals the next day. |

## Level progression

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **The Numbers Went Up** | common | Earn any XP. | None | Yes | No | Yes, XP ledger. | Undoing the XP does not remove the badge. Harmless. | **Keep.** Keep. |
| **No Longer a Tutorial Crawler** | common | Reach level 3. | None | Yes | No | Yes, student level. | None. Lifetime badge, so quarter 2 offers nothing new. | **Keep.** Keep; add quarterly level badges to the new chapter. |
| **Mid-Level Management** | uncommon | Reach level 5. | None | Yes | No | Yes, student level. | None. Lifetime badge, so quarter 2 offers nothing new. | **Keep.** Keep; add quarterly level badges to the new chapter. |
| **Double Digits** | rare | Reach level 10. | None | Yes | No | Yes, student level. | None. Lifetime badge, so quarter 2 offers nothing new. | **Keep.** Keep; add quarterly level badges to the new chapter. |
| **Suspiciously Experienced** | epic | Reach level 15. | None | Yes | No | Yes, student level. | None. Lifetime badge, so quarter 2 offers nothing new. | **Keep.** Keep; add quarterly level badges to the new chapter. |
| **Maximum Overcrawl** | legendary | Reach level 20. | Frame: Gold Filigree | Yes | No | Yes, student level. | None. Lifetime badge, so quarter 2 offers nothing new. | **Keep.** Keep; add quarterly level badges to the new chapter. |
| **Identity Crisis: Resolved** | common | Choose a race. | None | Yes | No | Yes. | None. | **Keep.** Keep. |
| **Gainfully Employed** | common | Choose a class. | None | Yes | No | Yes. | None. | **Keep.** Keep. |
| **Copper Clearance** | uncommon | Earn the Copper Keycard. | None | Yes | Indirectly (teacher verifies or records) | Yes, but the teacher awards the keycard and no written rule says when. | Unequal treatment between classes, because there is no rule. | **Keep.** Keep; define keycards (sprint 3). |
| **Jade Clearance** | rare | Earn the Jade Keycard. | None | Yes | Indirectly (teacher verifies or records) | Yes, but the teacher awards the keycard and no written rule says when. | Unequal treatment between classes, because there is no rule. | **Keep.** Keep; define keycards (sprint 3). |
| **Crystal Clearance** | epic | Earn the Crystal Keycard. | None | Yes | Indirectly (teacher verifies or records) | Yes, but the teacher awards the keycard and no written rule says when. | Unequal treatment between classes, because there is no rule. | **Keep.** Keep; define keycards (sprint 3). |
| **All-Access Pass** | legendary | Earn all three keycards. | Item: The Copper Keycard | Yes | Indirectly (teacher verifies or records) | Yes, same as above. | Same as above. | **Keep.** Keep. |

## Collection milestones

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **A Loyal Companion** | common | Equip a companion. | None | Yes | No | Yes. | None. | **Keep.** Keep. |
| **Dressed for Success** | common | Equip any item. | None | Yes | No | Yes. | None. | **Keep.** Keep. |
| **Officially Titled** | common | Equip a title. | None | Yes | No | Yes. | None. The starter titles count, so it is reachable on day one. | **Keep.** Keep. |
| **The Unboxing Ceremony** | common | Open 1 box. | None | Yes | No | Yes. | If "Grant box" is repeated after a dropped connection, the student gets two boxes. | **Keep.** Keep; let the server recognize a repeated box grant, as it already does for XP. |
| **Box Enthusiast** | uncommon | Open 10 boxes. | None | Yes | No | Yes. | If "Grant box" is repeated after a dropped connection, the student gets two boxes. | **Keep.** Keep; let the server recognize a repeated box grant, as it already does for XP. |
| **Amateur Collector** | common | Collect 10 different collectibles. | None | Yes | No | Yes, inventory. | Items given by the teacher, an event or an achievement are not checked until the next box or craft. | **Repair.** Check after every way of receiving an item. Show "7 of 10". |
| **Serious Collector** | rare | Collect 25 different collectibles. | None | Yes | No | Yes, inventory. | Items given by the teacher, an event or an achievement are not checked until the next box or craft. | **Repair.** Check after every way of receiving an item. Show "7 of 10". |
| **Codex Scholar** | epic | Collect 50 different collectibles. | None | Yes | No | Yes, inventory. | Items given by the teacher, an event or an achievement are not checked until the next box or craft. | **Repair.** Check after every way of receiving an item. Show "7 of 10". |
| **Ooh, Shiny** | uncommon | Obtain a Rare collectible. | None | Yes | No | Yes, inventory. | Same delay as the collection badges. | **Repair.** Check after every way of receiving an item. |
| **Legend Has It** | epic | Obtain a Legendary collectible. | None | Yes | No | Yes, inventory. | Same delay as the collection badges. | **Repair.** Check after every way of receiving an item. |
| **Statistically Improbable** | legendary | Obtain a Mythic collectible. | None | Yes | No | Yes, inventory. | Same delay as the collection badges. | **Repair.** Check after every way of receiving an item. |
| **Salvage Artist** | uncommon | Craft any collectible using salvage. | None | Yes | No | Yes. | Practically out of reach: in the simulation almost nobody could craft in a whole quarter. | **Keep.** Keep the badge; the salvage economy needs a decision (see PROGRESSION_AUDIT.md). |

## Bell Work (hidden, status "review")

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **First Signal Received** | common | First teacher-approved Bell Work response with credit. | None | Not active | Yes: needs approved Bell Work grades, which the normal weekly routine does not create | Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work. | Any non-empty answer counts, so reward completion, not quality. | **Automate next.** Award at the first recorded Bell Work answer. |
| **Before the Bell** | uncommon | 10 on-time responses approved with credit. | None | Not active | Yes: needs approved Bell Work grades, which the normal weekly routine does not create | Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work. | Any non-empty answer counts, so reward completion, not quality. | **Automate next.** Award after ten on-time answers. It is a total, not a streak; an absence never resets it. |
| **Full Week Uplink** | uncommon | A teacher-approved week with no missing Bell Work. | None | Not active | Yes: needs approved Bell Work grades, which the normal weekly routine does not create | Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work. | Any non-empty answer counts, so reward completion, not quality. | **Automate next.** Award when no required Bell Work of a finished week is missing. Excused and absent days are left out. |
| **World Log Complete** | rare | Three teacher-approved complete weeks in the same world. | None | Not active | Yes: needs approved Bell Work grades, which the normal weekly routine does not create | Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work. | Any non-empty answer counts, so reward completion, not quality. | **Automate next.** Three such weeks in one world; weeks without required Bell Work are neutral. |
| **Quarter Archive Sealed** | epic | Nine teacher-approved complete weeks in one quarter. | None | Not active | Yes: needs approved Bell Work grades, which the normal weekly routine does not create | Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work. | Any non-empty answer counts, so reward completion, not quality. | **Automate next.** No missing required Bell Work in the quarter, with at least six weeks that had some. |
| **Signal Recovered** | common | A makeup response approved with credit, for a day marked absent or a technical problem. | None | Not active | Yes: needs approved Bell Work grades, which the normal weekly routine does not create | Yes for grades 7 and 8: every first answer is stored with its time. Grade 6 has no written Bell Work. | Any non-empty answer counts, so reward completion, not quality. | **Automate next.** Award when the makeup answer is handed in. |

## Lesson checks (created when first earned)

| Name | Rarity | Requirement | Reward | Automatic today | Teacher needed | Evidence in the app | What could go wrong | Verdict and recommendation |
|---|---|---|---|---|---|---|---|---|
| **Checkpoint Cleared** | common | Answer one closed lesson check. | None | Yes | Indirectly (teacher runs the lesson check) | Yes, stored answers of closed questions. | Invisible in the student list until the first student in the school earns it; then the total changes for everybody. | **Repair.** Create them from the start so students can see the goal. Show "3 of 5". |
| **Regularly Scheduled Understanding** | common | Answer five closed lesson checks in one quarter. | None | Yes | Indirectly (teacher runs the lesson check) | Yes, stored answers of closed questions. | Invisible in the student list until the first student in the school earns it; then the total changes for everybody. | **Repair.** Create them from the start so students can see the goal. Show "3 of 5". |
| **The Evidence Department** | common | Ten correct answers in closed lesson checks in one quarter. | None | Yes | Indirectly (teacher runs the lesson check) | Yes, stored answers of closed questions. | Invisible in the student list until the first student in the school earns it; then the total changes for everybody. | **Repair.** Create them from the start so students can see the goal. Show "3 of 5". |
| **Suspiciously Well Prepared** | common | All three questions of one lesson check correct. | None | Yes | Indirectly (teacher runs the lesson check) | Yes, stored answers of closed questions. | Invisible in the student list until the first student in the school earns it; then the total changes for everybody. | **Repair.** Create them from the start so students can see the goal. Show "3 of 5". |
