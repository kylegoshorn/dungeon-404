# Student experience

Checked on 22 student pages in the version your classes will see on January 5, with fictional students, at iPad size in portrait and landscape. **This was an emulated iPad in a desktop browser, not a physical one.** Technically the pages are in good shape: no page scrolls sideways, no page reported an error, and each was ready in about a second on this computer.

## What already feels like a premium game

![Strong pages](images/screens-strong.jpg)

My Crawler, the Dungeon Map, the loot opening and the Collection. They have a scene, a clear focus and a reason to come back. **Keep them and use them as the standard for the rest.**

## What still feels like a collection of tools

![Plain pages](images/screens-plain.jpg)

- 14 of the 22 pages show no picture at all in their content, including **Today**, the page students open first.
- Quests can be a page with one sentence. Season Progress repeats the level bar from My Crawler. Class Rankings and Leaderboards show nearly the same thing.
- The menu has eight groups with about 27 links for four real activities: do today's work, play the character, look at the collection, see the adventure.
- "Collection" in the main bar opens **Inventory**, not the Collection. Collection Gallery, Inventory, Loot Vault and Codex overlap.

## Page by page

| Area | What works | What is missing |
|---|---|---|
| Onboarding | Six short steps, can be finished later, every race shown | A student can finish in seven taps without a race or a look. It ends with a list of facts, not a first goal |
| Today | Bell Work first, today's lesson clear | No next goal, no "almost there". The level is one small line |
| My Crawler | Best page of the game | Keycards show locks but not how to earn them. No closest achievements |
| Race and class | Honest descriptions, search, suggestions | 30 races in one long page (more than four screens) |
| Inventory | Try on, equip, remove | The first tab can be empty for a new student ("Familiars (0)") while other tabs have items |
| Achievements | Attractive cards | Inside the Codex behind eight tabs. No progress numbers. Six rows of locks at the start |
| Loot | Exciting reveal, odds published, Skip works | Many boxes must be opened one at a time |
| Map | Cinematic, explains the weeks | Lessons are not on it |
| Bosses | Fun texts | A list. No sign of how close the class is |
| Rankings | Only top places, students can opt out | Three pages for one topic |

## Concrete defects found

I changed none of them, because this order is audit only.

| # | Defect | Evidence |
|---|---|---|
| 1 | The H.A.L.L. message card covers part of the page during onboarding, including the race tabs, until it ends or is skipped | `images/screens-first-day.jpg` |
| 2 | On the first Today page the orientation card covers a corner of the Bell Work answer box | same picture |
| 3 | On a landscape iPad the map label "WORLD BOSS" is cut off at the edge of each world | `images/map-label-cut-off.jpg` |
| 4 | Onboarding says XP "moves you down the floors". The map says "Your XP level is separate", which is correct | same picture, step 6 |
| 5 | Today says stat points make the crawler "stronger, faster or more charming". Attributes have no effect | `images/screens-portrait.jpg` |
| 6 | Three achievements say "Teacher confirms" but are automatic | [ACHIEVEMENT_AUDIT.md](ACHIEVEMENT_AUDIT.md) |
| 7 | Eight controls on five pages measure less than 44 points. Some are checkboxes with a larger label, so check them on a real iPad | measured |

Number 4 is a one-sentence correction. If you want it in the January release, that needs its own approval, because that release stays closed.

## How it becomes one game

1. **One home.** Today keeps Bell Work on top. Below it: the character, one line "Next: 20 XP to level 9" and the three closest badges.
2. **Four places instead of eight groups:** Today, My Crawler, Adventure (map, boss, class goal), Collection (inventory, loot, codex, badges as tabs of one page). Everything else moves to the menu. All old links keep working.
3. **Rewards come to the student.** After Bell Work or a lesson check: one short summary of XP, level and badge, instead of several cards.
4. **Plain pages get the look of the map,** with artwork that is already approved.
5. **A first goal** at the end of onboarding: "Answer today's Bell Work and open your first box."
6. **Sessions stay short.** Everything new must fit into the first five or the last three minutes of class. Nothing should need the app at home.
