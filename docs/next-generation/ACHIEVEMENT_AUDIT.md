# Achievement audit

All 67 achievements, one by one, with every column you asked for: [ACHIEVEMENT_TABLE.md](ACHIEVEMENT_TABLE.md), or `data/achievements.csv` for a spreadsheet. This page is the summary.

## The short version

| | Count |
|---|---|
| Achievements in the code | 67 (57 catalog, 6 Bell Work, 4 lesson check) |
| Awarded automatically today | 37 |
| Awarded only when the teacher does it by hand | 24 |
| Built, but switched off (Bell Work) | 6 |
| With an item as a reward | 4 (all four items can also come from loot boxes) |
| That give XP | 0 |
| Repeatable or seasonal | 0. All are permanent and can be earned once |

Three findings matter most.

**1. A second quarter has almost nothing left to earn.** In the simulation, grade 8 students earned 24 to 34 achievements in the first quarter and 1 to 4 in the second.

![New achievements per quarter](images/chart-new-achievements.png)

**2. The six Bell Work badges cannot be earned in your normal week, even if they were published.** They read approved Bell Work grades. Your weekly routine is the Excel export with Gemini, which by design writes no approvals into the app. The evidence they need is there all the same: the first answer of every student is stored with its time.

**3. Three badges promise something wrong.** Project Launch Day, Quiz Survivor and Unexpected Character Development are already awarded automatically, but the student page still says "Teacher confirms".

## What each verdict means

| Verdict | Count | Meaning |
|---|---|---|
| Keep | 21 | Automatic and fine |
| Repair | 16 | Automatic, but with a gap: late check, missing goal display or wrong text |
| Automate next | 13 | The evidence already exists. Part of the proposed next sprint |
| Link to an objective | 3 | You verify an objective anyway; that also awards the badge. Sprint 2 |
| Suggest, teacher taps | 3 | The app proposes names, you decide |
| Teacher decides | 11 | Judgement about effort, kindness or recovery. Should never be automatic |

## Best candidates for automation, in order

| Badge | Evidence that already exists | Extra work for you |
|---|---|---|
| Six Bell Work badges | First answer and its time, excused and absent marks | None |
| Great Question; Officially Helpful Crawler; Focused Like a Laser | The reason you already tap for quick XP, stored with your name and an undo mark | None |
| The Tutorial Wasn't Optional | Welcome steps finished | None |
| Keyboard Gladiator, Home Row Hero | Verified typing objective | Only the objective you verify anyway |
| Mini-Challenge Master | All required mini-challenges of a week verified | Same |

## Duplicate protection

This part is solid. The database accepts one record per student and achievement, so double taps, two open tabs or repeated imports cannot award twice. If you revoke an achievement, the revoke is remembered and the automatic rules never award it again; you still can. Two things to know: revoking keeps the reward item, and undoing XP does not take back a level badge.

One neighbor is only half protected: **Grant box**. The button is locked while it saves, but the server does not recognize a repeated request. If the connection drops and you try again, or you use two tabs, the student can get two boxes.

## Possible exploitation

| What a student could do | Effect | Judgement |
|---|---|---|
| Type any character as Bell Work | On-time XP, and later Bell Work badges | Accept for completion badges; never reward quality automatically. You still see every answer |
| Answer a lesson check wrong on purpose, then right in the recheck | One rare badge, once, no XP beyond the normal answer | Accept |
| Hand in work late on purpose to earn a recovery badge | None today | Reason to keep the recovery badges with the teacher |
| Ask for help more or less often | None today | Help requests must never count for or against anyone |

## Fairness problems found

- **Excused weeks.** The "full week" Bell Work rule ignores a completely excused week but then never counts it, so "World Log Complete" and "Quarter Archive Sealed" can be lost through an excused absence, an exam week or a holiday week.
- **Grade 6** has no written Bell Work, so six badges are out of reach for that grade.
- **Hidden goals.** The four lesson check badges do not exist in the student list until the first student in the school earns one. Then the total changes for everybody.
- **No progress.** Students see the condition, never "7 of 10".
- **Early release.** Opening a week too early by mistake gives "Halfway Down" or "Rock Bottom (Positive)" to the whole grade for good.
- **Late checks.** Items from you, from an event or from an achievement count for the collection badges only after the next box or craft.

## Rules to keep

Taken from `AUTOMATION_PLAN.md` and confirmed in the code: verified records only, academic achievements stay private, badges never give XP or trigger each other, typing is never inferred from XP or sign-ins, lifetime badges are never taken away by a correction.
