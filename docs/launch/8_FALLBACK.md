# When something goes wrong

Start at the top. Teaching goes on with paper whenever a step takes longer than two minutes.

| Problem | Do | Data |
|---|---|---|
| One feature looks wrong | Teacher > Collections: turn that switch off, reload the page | Safe |
| One iPad misbehaves | Close the tab, open it again, sign in. Then another iPad | Safe |
| A picture is missing | Nothing. A drawn character or a badge appears instead | Safe |
| Projector is blank | Open Display again; then **⋯ > Reconnect** | Safe |
| Many students cannot sign in | Wait a few minutes, paper Bell Work | Safe |
| The new version is broken for everyone | Vercel > Deployments > the previous production deployment > **Instant Rollback**. Kyle does this | Safe |
| An iPad page reloads by itself again and again | Instant Rollback, then send Claude the iPadOS version and what was tapped | Safe |
| Data looks wrong | **Stop.** Change nothing, write down the time, ask Claude. Never restore a backup alone | |

## Versions to fall back to
| Order | Version | What students lose |
|---|---|---|
| 1 | `9f1722bddd315a9dd3ab03c528356fe7df68f74f` | Nothing they would notice. It lacks the January reliability corrections |
| 2 | `7319cb1b24bf4861c923f3060589f520dbc359d0` | Nothing they would notice |
| 3 | `96b1a1a0f99994e03341f54dadadb301ba5ff388` | Painted artwork and the collection page. Items stay |
| 4 | `ab6e745`, live today | Everything new since December. Not suitable once students registered through the new version |

- Versions 1, 2 and 3 use the same database as this version. No migration is needed to go back.
- Instant Rollback offers only versions that were live before. Right after the first release that is `ab6e745`. It keeps working on the upgraded database, but has no self-registration.
- For version 1, 2 or 3, Claude prepares a normal release and Kyle approves it.

## Paper Bell Work
```text
[ ] Question on the board; first name, last initial, period and answer on a slip
[ ] Write "late" on slips handed in after the on-time minute
[ ] When the site is back: Teach Live > **Bell Work** mode > choose those students > excuse
[ ] XP for paper, if you want: Teach Live > **Award XP**
[ ] Keep the slips with that week's export. Paper answers are not in the Excel file
```

## A two-hour delay or snow day
- **Delay:** Morning Setup > **Today's schedule** > **Two-hour delay** > **Apply today**. This works even after you locked in the day: Bell Work that has not opened yet moves to the delay times, and the message names the classes. Do it before 9:00.
- A student with their own approved time keeps it. If the message says **"cannot submit"**, open the **Bell Work** page and approve a new time for that student. If it says **"can still submit"**, the answer would count as late; approve a new time if you do not want that.
- If it says "Bell Work opened while saving. Nothing changed", press **Apply today** again.
- Bell Work that already opened keeps its times. Then excuse the students, or use paper.
- **No school:** press **Closure / pacing changes** there, then **School closure**, before you lock in the day. The lessons move to the next school day. Once a day is locked in it counts as a teaching day and cannot be closed; ask Claude, or excuse the class.
