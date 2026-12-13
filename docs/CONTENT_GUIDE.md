# Content and expansion guide

## Two ways to add content

### A. Content Studio (no code; recommended for teachers)
Use **Teacher → Content Studio**. Each piece of content moves through these statuses:

| Status | Meaning |
|---|---|
| Draft | Generated or created; editable. Editing approved content sends it back to Review. |
| Review | Ready for checking. |
| Approved | Requires two checkboxes: "art reviewed" and "unlocks reviewed". |
| Published | Visible to students and eligible for loot. |
| Retired | Hidden from new loot; students keep what they own. |

- **Template generator:** free, instant and offline. It combines word banks with a theme to make up to 10 drafts at once, for any of the 11 kinds (race, class, item, companion, title, frame, background, achievement, event, boss, ad).
- **AI drafting:** optional. It is off until an admin sets `ANTHROPIC_API_KEY` and enables it with a monthly limit in Settings. It makes up to 5 drafts. Only the kind and theme are sent. The art always comes from the template generator's allow-listed art keys.
- **Unlocks:** set the grades (6/7/8), minimum level, season, and for races/classes an unlock achievement. Loot only offers published content that matches the student's grade.

### B. Code (for the built-in library)
The built-in library lives in `src/lib/content/*.ts` and is seeded with `ensureSeeded`. To add a library item:
1. Add an entry to the right array. For example, an item uses `ITEMS` in `items.ts` with an id, name, slot, rarity, glyph, color and description.
2. Use an existing glyph/art key, or add new art (see ART_DIRECTION.md).
3. In a **fresh** database the item appears automatically. In an existing database, run `npm run db:content` (with `DATABASE_URL` set for Supabase). It inserts library rows that are missing and never overwrites existing rows or studio edits.
4. Run `npm test`. The seed-count test may need its expected minimums changed.

## Announcer lines
`src/lib/content/announcer.ts` has headline/body/expression banks per trigger (xp, level, achievement, loot, race-unlock, boss, event, …). Use `{name}`, `{level}`, `{item}` and similar placeholders. Lines are combined with openers and sign-offs into thousands of variations. Keep the tone sarcastic about the *corporation and the situation*, never mean about the student.

## New seasons
**Campaign → New season** (admin):
- Archives the current season.
- Creates new floor states for each grade, with floor 1 released.
- Optionally copies objectives.
- Resets XP, levels and keycards unless "carry XP" is checked.

Collectibles are always kept.

## Adding a feature
- **Database:** add `db/migrations/00N_name.sql`; it is applied in order and recorded. Enable RLS on any new table: `alter table x enable row level security;`.
- **Rewards:** put any reward logic in `src/lib/game/engine.ts`, inside a transaction (`db.tx`), with an idempotency key.
- **Actions:** server actions go in `src/app/actions/*`. Begin with `assertRole` and run student IDs and classes through `src/lib/access.ts`.
- **Audit:** call the audit helper for every staff action.
- **Tests:** add a test in `tests/` using `freshDb()`.

## Ideas for expansion
- Canvas LTI/roster import (read-only), so the teacher can match crawler tags to real rosters **without** storing grades.
- Per-class custom bosses and boss "health" driven by class objective completion.
- Printable achievement certificates.
- Student-chosen crawler tags from an approved word list.
- More classroom events and corporate departments using the Studio's event and ad kinds.
