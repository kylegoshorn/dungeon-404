# Art direction

Dungeon 404's look: **friendly corporate-dungeon cartoon.** Think a cheerful sticker sheet that a slightly sinister game-show corporation printed. Everything is **original**. Do not imitate Dungeon Crawler Carl, or any other franchise's characters, logos, illustration style or assets.

All art is SVG **generated in code** (`src/lib/art`) so it is tiny, crisp on a projector, themeable and safe: the Content Studio picks from allow-listed art keys and colors and never accepts raw SVG. View everything in [art-library.html](art-library.html).

## Rules
1. **Outline:** 3.5px ink outline (`INK #1b1128`) with round joins and caps. Small details use 2.5px.
2. **Fill:** flat fills, **one** soft white highlight (`shine()`), at most one shadow tone (`tone(hex, -0.2)`). No gradients on characters; scenes may use simple gradients.
3. **Shapes:** chunky, rounded, slightly oversized heads, readable at 40px. Silhouettes must be distinct (for Codex silhouettes).
4. **Faces:** big dot eyes with a catchlight, simple smile or grin, optional blush. Friendly, never scary or gory. Bosses are absurd, not frightening.
5. **Grid:** portraits 120×120, glyphs/items/companions 64×64, frames 140×140, floors 240×120, bosses 200×200, System face 160×140.
6. **Rarity color system** (used for tile borders, badges, glows):

   | Rarity | Color |
   |---|---|
   | Common | `#9aa3b5` |
   | Uncommon | `#4fd18b` |
   | Rare | `#3fa7ff` |
   | Epic | `#b46bff` |
   | Legendary | `#ffb020` |
   | Mythic | `#ff4f8b` |

7. **Avatar palette:** 12 fantasy colors (Portal Violet, Hazard Orange, Slime Green, ...). They are uniform and accent colors. **They never represent skin tone or real-world appearance.** Races are fantasy beings (robots, slimes, tiny dinosaurs, sentient toasters...), so students never have to pick a "realistic" self.
8. **UI chrome:** dark plum background (`#140f1d`), hazard-stripe dividers, terminal-green System voice, display font for headlines, monospace for system readouts.

## Layering (avatar)
background → race portrait (tinted by palette) → headwear glyph → frame (tinted) → accessory badge (bottom-right). Every layer is an independent generator, so any combination works.

## Adding art
- **New glyph** (items, achievements, class emblems): add an entry to `GLYPHS` in `glyphs.ts`. It is a function `(fill, accent) => '<svg elements>'` on a 64×64 grid. Then add its key to `ART_KEYS` in `src/lib/studio/schema.ts` so the Studio can use it.
- **New race portrait:** add to `PORTRAITS` in `portraits.ts`. Start with `shoulders(color)` and draw the head on the 120 grid.
- **New companion/frame/background/boss:** add to `COMPANION_ART`, `FRAMES`, `BACKGROUNDS` or `BOSS_ART`.
- Run `npm run art:library` and check the new asset next to the existing ones at small and large sizes.
- Never embed user text in SVG without `escapeText()`, and never accept SVG from the Studio or a database.
