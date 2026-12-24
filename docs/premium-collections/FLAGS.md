# Switches

| Switch | Starts | Where | Turned off |
|---|---|---|---|
| Fitted equipment | On | Teacher > Collections | Small equipment badges, as approved |
| Premium loot visuals | On | Teacher > Collections | The approved chests and reveal |
| Collection gallery | On | Teacher > Collections | The page and its menu link disappear. Inventory and Codex stay |
| Character auras | **Off** | Teacher > Collections | No aura |
| Character platforms | **Off** | Teacher > Collections | No platform |
| Seasonal collections | **All hidden** | Teacher > Collections | Students see nothing |
| Painted artwork | On | Build setting `NEXT_PUBLIC_PREMIUM_ARTWORK=off` | Approved vector drawings |
| Everything | On | Build setting `NEXT_PUBLIC_PREMIUM=off` | The approved classroom look, whatever the other switches say |

- The Teacher switches need an administrator. They take effect on the next page load, with no deployment and no migration.
- The two build settings need a new build, because their value is baked into the page.
- **No switch touches data.** Items, XP, odds and inventories are the same with every switch on or off.
- With auras or platforms off, a student's saved choice is kept but not shown.

## If something looks wrong during class
1. Teacher > Collections: turn off the one feature.
2. Reload the student's page.
3. Still wrong? The fallback is the approved checkpoint `96b1a1a0f99994e03341f54dadadb301ba5ff388`.
