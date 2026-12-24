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
| 1 | `7319cb1b24bf4861c923f3060589f520dbc359d0` | Nothing they would notice |
| 2 | `96b1a1a0f99994e03341f54dadadb301ba5ff388` | Painted artwork and the collection page. Items stay |
| 3 | `ab6e745`, live today | Everything new since December. Not suitable once students registered through the new version |

- Versions 1 and 2 use the same database as this version. No migration is needed to go back.
- Instant Rollback offers only versions that were live before. Right after the first release that is `ab6e745`. It keeps working on the upgraded database, but has no self-registration.
- For version 1 or 2, Claude prepares a normal release and Kyle approves it.

## Paper
```text
[ ] Bell Work question on the board
[ ] Name, period and answer on a slip
[ ] Later: mark those students Bell Work Excused for the day
```
