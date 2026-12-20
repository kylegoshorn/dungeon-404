# Character equipment architecture — January release candidate

This documents the implementation at 4e698632f4c4f1e5c82e6487257002e16f97089b. This is not a request to regenerate art.

## Current assets and rendering

The release branch contains 60 race/appearance WebP files plus two recruit portraits, six premium companion files and twelve premium equipment files under `public/art/crawl/`. `src/lib/art/painted.ts` registers and resolves these paths. `src/components/art.tsx` renders the chosen portrait, background and frame. The twelve equipment illustrations are collectible/inventory icons loaded by `ContentArt`; they are not fitted body-worn overlays.

`Avatar` in `src/components/art.tsx` composes a background, portrait and frame, and draws small generated SVG glyphs in fixed docks at the edge for equipped headwear and accessory. These glyphs show the slot/item symbol, not the premium item art fitted over a character. A helmet or hat does not appear on the character's head; accessories appear as a badge rather than worn jewelry. Tools, weapons and capes have no body-attached layer in this component. Some imagery that looks like clothing or goggles is baked into the base illustration, not proof of equipping.

`src/app/crawler/inventory/board.tsx` passes the equipped headwear/accessory to `Avatar` and places the equipped companion separately beside it. The screen also displays inventory cards, rarity, item descriptions and equipped state. `src/components/crawler-identity.tsx` uses the avatar and companion in the identity view. `src/lib/game/engine.ts` checks ownership and slot compatibility and writes the equipped slot map to `students.equipped`; `src/lib/crawler-data.ts` resolves those IDs.

## What was checked

In an isolated fictional demo, a crawler changed headwear from Traffic Cone of Authority to Top Hat of Corporate Formality. The screen and accessible name updated, and the selection remained after refreshing. The companion remained beside the portrait. The check used demo sign-in and temporary data; it did not test a persistent hosted account.

The current fixed icon docks are not race-specific attachment points and do not support head/body/hand anchoring, behind-body layers, occlusion or asset-specific transforms. A future wearable system can combine base portraits with independently rendered transparent overlays; it does not require rendering every character/equipment combination as a new portrait. Existing full item icons would need separate suitability checks and likely adapted, transparent overlay artwork and positioning.

## Optional future proof of concept — approval required

After classroom readiness, choose one existing race/appearance and one simple head accessory. Create or adapt a single transparent wearable overlay, define an explicit attachment transform for that one portrait, and render it above the base image without changing equipment rules. Compare equipped/unequipped state at desktop and iPad sizes and verify persistence and accessible text. Do not silently reuse the current inventory icon as a wearable, or generate other race/item combinations. Evaluate clipping, aspect ratio and overlap before expanding.
