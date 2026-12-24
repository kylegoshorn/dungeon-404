# Migration requirements

**None.** This branch adds no migration and does not change 100, 101 or 102. Those three are still the only ones waiting for the hosted database.

| Feature | Where it is saved |
|---|---|
| Premium switches | `settings.config.premium` (existing JSON column) |
| Seasonal release state | `settings.config.collections` (existing JSON column) |
| Aura and platform choice | `students.prefs` (existing JSON column) |
| A seasonal item, later | `content.data.collection` (existing JSON column) |

Going back to the approved checkpoint is safe: it ignores these extra settings.

## What would need a migration later
Only a **separate equipment slot** for wings, auras or platforms, because the database fixes the allowed slots. Nothing here depends on it. Today wings share the accessory slot, so a student wears wings or a tie, not both.
