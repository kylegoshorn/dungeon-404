# Artwork Production Center

A page on your own Mac that shows every character and item, what is finished, what is missing, and what a new painting looks like on the character.

**You do not need it.** You can upload finished pictures to Claude in the chat instead, and Claude runs the same checks.

It is not part of the website. It has no database and no student data, it can only be opened on the computer that runs it, and it refuses to start on a server or when a database address is set.

## First time on the Mac
Open a **new** Terminal window and paste:

```bash
cd ~/dungeon-404 && git fetch origin && git checkout --detach origin/feature/art-production-and-launch-polish && npm ci
python3 -m venv ~/.d404-art && ~/.d404-art/bin/pip install pillow numpy
```
It needs Node 22. If Git says you have local changes, stop and ask. Do not overwrite your artwork.

## Every time
```bash
cd ~/dungeon-404 && PYTHON=~/.d404-art/bin/python3 npm run art:center
```
Open **http://127.0.0.1:4040**. Press Control-C in Terminal to stop.

## The five tabs
| Tab | What it does |
|---|---|
| **Make artwork** | Every planned picture with its prompt, exact file name, size and status. Add finished pictures here, check them, compare before and after, approve or send back. |
| **Catalog** | All 177 collectibles, with search and filters for category and rarity, file name, size and transparency. |
| **Characters** | All 96 portraits, with filters for race and appearance, and what each can wear. |
| **Preview gallery** | Any character with any equipment, frame, companion, background, aura and platform, beside the original. |
| **Last check** | The full report of the last import. |

## Statuses
| Status | Meaning |
|---|---|
| Not started | Planned, but waiting for an earlier step |
| Ready for generation | Prompt and guide are ready |
| Awaiting validation | A picture is in the inbox and has not been checked |
| Needs correction | Refused. The reason is shown |
| Validated | Passed the automatic checks. **You still have to look at it** |
| Approved for integration | You approved it. It is not in the game until it is integrated |

## Labels in the preview gallery
| Label | Meaning |
|---|---|
| Approved production artwork | In the game now |
| Validated new artwork | Passed the checks, not in the game |
| Unfinished artwork (badge shown) | No painting yet |
| Concept preview | Planned season. Students cannot see it |
| Equipment badge | Stays a badge on purpose |

The same gallery is on the website under **Teacher > Collections**, for teachers only. Neither gives a student an item or saves anything.

## If something goes wrong
| Message | Do |
|---|---|
| Python 3 was not found, or Pillow and NumPy are needed | Run the two "First time" lines again, and start with the `PYTHON=` line |
| Already open | Go to http://127.0.0.1:4040 |
| Refuses because of a database address | Use a new Terminal window |
