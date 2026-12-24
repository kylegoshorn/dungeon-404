# Seasonal roadmap

**Nothing here is active.** Five themes are prepared as previews. They hold 30 concepts, which are plans and paintings, **not items**. No student can own, win or craft one.

| # | Collection | Concepts painted | Headline piece |
|---|---|---:|---|
| 1 | Forgotten Infrastructure | 6 of 6 | Cable Loom Wings |
| 2 | Neon Awakening | 6 of 6 | Light-Trail Wings |
| 3 | Frozen Firewall | 6 of 6 | Crystal Owl |
| 4 | Rise of the Forge | 6 of 6 | Ember Wings |
| 5 | Beyond the Dungeon | 6 of 6 | Nebula Wings |

## The three states (Teacher > Collections)
| State | Students see | Can be won |
|---|---|---|
| Hidden (now) | Nothing | No |
| Preview | Mystery cards | No |
| Released | The collection | Only its published items. **There are none today, so the app refuses to release one** |

A release date keeps a released collection in preview until that school day. A damaged date or unknown name counts as hidden.

## Every path that could hand out an unreleased item
All use one rule, `isAvailable` in `src/lib/collections/seasonal.ts`: loot boxes, crafting, teacher grants, rewards, event prizes, Codex totals and completion. Salvage only ever comes from items a student already has. `tests/premium-collections.test.ts` puts a fictional unreleased item in the catalog and checks that loot, crafting, grants and achievement rewards never give it out.

- **Completion is separate.** The original catalog is frozen as eight core collections, so a new season cannot undo a finished one.
- **History stays.** Hiding a collection again never removes something a student owns.

## Before activating any season (needs your approval)
1. Decide which concepts become items, their rarity, and whether they join loot boxes. **Adding items to a rarity makes each older item in that rarity slightly less likely.**
2. Repaint or approve the concept art at full size.
3. Add the items on a new branch, with tests, then an independent review.
4. Preview for a week, then set a release date.

Suggested order: one collection a quarter, starting no earlier than Quarter 4. Launch week does not need one.
