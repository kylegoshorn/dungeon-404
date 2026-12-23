# Cosmetics: what was added, and what needs your approval

## Added in this branch (existing artwork only, no database change)
| Part | What students get | How it is unlocked |
|---|---|---|
| Portrait borders | Standard, Cyber Cyan, Toxic Emerald, Solar Gold, Void Purple, Inferno | Levels 1, 2, 4, 6, 8, 10 |
| Crawler backgrounds | Current world, Forgotten Server Room, Code Caverns, Glitch City, Dragon’s Vault, The Void | Levels 1, 2, 4, 6, 8, 10 |
| Familiars | The existing companion collection, now named "Familiars" on the inventory page. One can be worn, beside the crawler and separate from the portrait | Unchanged: boxes and crafting |

**How it stays safe**
- Borders and backgrounds are not collectibles. They are not in the loot pool, so no drop chance, duplicate rule, salvage value or craft cost changed.
- They have no effect on XP, rank or grades, and cannot be bought.
- The choice is saved with the student's other preferences. A student who has not chosen gets Standard and Current world.
- Collected frames, portrait backdrops and uniform accent colors that students already own or wear are untouched. A collected frame keeps its own look and shows the chosen border as a thin outline.
- A student keeps a border already chosen if XP is later corrected downward.

The backgrounds reuse painted art already in the app. Glitch City uses the Nexus Heights painting, Forgotten Server Room uses Boot Sector, and Dragon’s Vault uses the week 9 floor. None of them was painted for its new name, so Dragon’s Vault shows no dragon.

## Not done: needs your approval first
| Proposal | Why it needs approval |
|---|---|
| Change the unlock levels above | Your call on pacing; it is one number per item in `src/lib/art/customize.ts` |
| New familiars: Mini H.A.L.L., Baby Slime, Cyber Fox, Pocket Dragon, Ghost Cat, Mechanical Owl, Mimic Chest | New artwork is needed. Adding seven companions to the boxes would also lower the chance of each existing companion at the same rarity |
| Familiars that unlock by level instead of from boxes | Changes how companions are earned |
| Purpose-painted backgrounds for Glitch City, Dragon’s Vault and The Void | New artwork |
| Animated borders | Needs testing on real iPads for battery use and Reduce Motion |

Recommendation: leave all of these until after January 5.
