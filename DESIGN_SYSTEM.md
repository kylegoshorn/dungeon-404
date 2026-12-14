# Dungeon 404 interface system

Shared tokens live in `src/app/system.css`. Midnight charcoal surfaces separate the workspace, cards and controls. Amber marks the current destination or primary action. Violet identifies character and adventure content. The cyan focus ring remains visible on both. Use the existing Atkinson Hyperlegible body and monospace instrumentation. Preserve painted artwork, rarity colors and user-selected display preferences.

Use the spacing scale (4, 8, 12, 16, 24 and 32 px), a 10 px panel radius and 6 px control radius. Use one page title and restrained section headings. Reuse the existing button, tab, form and scrollable table patterns. Essential navigation targets are at least 44 px tall.

UI primitives in `src/components/ui` cover page headers, panels, labelled search, progress, state messages, native modal dialogs, tooltips and loading skeletons. Announce transient feedback through a polite status region. Provide visible labels for critical actions and reserve tooltips for supplementary information. Native selects support touch and keyboard input.

## Workspace navigation

Both roles use the same application shell. Teachers see seven groups and a persistent native classroom select. Crawlers see eight groups, their portrait and an unopened-loot count. The desktop rail accommodates long labels without compressing them. At 1080 CSS pixels and below, the Menu button opens a modal navigation drawer. At 640 pixels and below the classroom selector occupies its own row.

Define destinations in `src/components/navigation/groups.ts`. Use a path for a dedicated page, a query for an existing filter, and a fragment for a specific control on a longer page. Each group button discloses its destinations with Enter, Space or touch. Escape collapses the group and restores focus to its button. The native drawer contains keyboard focus and restores it on close. A missing destination renders as plain text marked Planned. Sign Out uses a server-action form.

The active group and breadcrumb come from the route, filter and fragment. The teacher’s classroom ID travels with links and is remembered in a same-site session cookie. Staff pages validate it against the authenticated user’s classroom list. The selector provides context for classroom tools. Content Studio, audit history and weekly imports retain their existing broader permission scopes.

## Components and examples

| Component | Use | Working example |
| --- | --- | --- |
| WorkspaceShell and Icon | Responsive rail, disclosures, drawer, identity, classroom and breadcrumbs | Teacher and crawler layouts |
| PageHeader and Panel | One page title and labelled content sections | Boss Encounters and Student Progress |
| Button and Modal | Native button semantics, modal focus containment and dismissal | Menu and sound/display settings |
| FilterBar and SearchField | Labelled search with native filters | Content Studio |
| DataTable | Semantic table in a labelled, keyboard-focusable scrolling region | Student Accounts and Rankings |
| TabList | Equipment and codex tabs supporting arrows, Home and End | Inventory and Crawler Codex |
| Toast and StateMessage | Polite selection feedback, empty results and errors | Classroom selection, inactive events and unavailable crawler records |
| Progress and Skeleton | Native labelled progress and route loading status | Season Progress and both role loading boundaries |
| Tooltip | Supplementary text revealed on hover and keyboard focus | Pair with an already labelled focusable control |

Keep game art in its original aspect ratio. The desktop crawler rail uses a cropped floor scene as decoration. Full scenes, class art and portraits retain their existing renderers in content views. Apply large-text, high-contrast and reduced-motion settings using the existing preference controls.

## Cinematic crawler layer (Sprint 6)

Three crawler-facing surfaces use a richer, cinematic treatment. The teacher workspace keeps the professional system above unchanged.

| Surface | Files | Class prefix |
| --- | --- | --- |
| Landing and login | `src/app/page.tsx`, `src/app/landing.css`, `src/components/landing/landing-client.tsx` | `ld-` |
| Crawler home | `src/app/crawler/page.tsx`, `src/app/crawler/cinematic.css` | `cx-` |
| H.A.L.L. transmissions | `src/components/announcer.tsx`, `src/components/hall-transmission.css` | `tx-` |

### Visual language

- **Colour:** midnight charcoal base (`#08090d`–`#18161f`), violet light (`#b99cff`) for character and system voice, amber (`#f2b45a`) for primary actions and OASIS / Glimmerdyne branding.
- **World accents:** taken from `src/lib/worlds.ts`, never hard-coded per page: Boot Sector `#f2a93b`, Code Caverns `#3fd6c4`, Nexus Heights `#b98cff`.
- **Depth:** one painted environment per screen, blurred and darkened under layered gradient haze, with faint static scanlines.
  - Content sits on light-weight glass (translucent fill, 1 px inner highlight). Avoid stacks of bordered cards.
  - Separate related groups with hairlines and spacing, not more boxes.
- **Type:**
  - Chakra Petch (`--f-display`) for names, titles and the logo;
  - Atkinson Hyperlegible for reading;
  - JetBrains Mono, uppercase and tracked, for instrument labels only.
- **Motion:**
  - Allowed: one entry per element, slow idle drift on the hero, short bursts for real events (level up, achievement, legendary loot).
  - Nothing loops forever except the on-air speaking indicator, and it moves only while H.A.L.L. is actually speaking.
  - Every animation is removed by `prefers-reduced-motion` and by the in-app reduced-motion preference. High contrast darkens backdrops and uses solid panels.
- **Art:** painted WebP assets only (`/art/crawl/`). Emoji are never primary art. A painted H.A.L.L. portrait can be dropped in through `HALL_PORTRAIT` in `src/lib/art/painted.ts`; until then the SVG `SystemFace` is used.
- **Layout:**
  - iPad is the primary target: test at iPad Pro 11 portrait first, then 1440 desktop and iPhone 13.
  - Use `minmax(0, 1fr)` grid columns wherever a child (for example, a long `<select>`) could otherwise widen the page.
  - No horizontal overflow is acceptable.

### H.A.L.L. presentation rules

`src/lib/hall/look.ts` chooses the treatment for each announcement:
- level up (cyan ring);
- achievement (held "???" then a violet reveal);
- legendary/mythic loot (a single gold glare);
- registration (race or class);
- dungeon bulletin;
- standard.

On phones the panel is a bottom sheet capped at 42% of the viewport. Quiet mode renders a static card with no sound.

## H.A.L.L. Monitor identity (Sprint 7)

H.A.L.L. is the mascot. Use `<HallAvatar mood speaking size>` (`src/components/hall-avatar.tsx`) on crawler-facing surfaces. Do not use emoji or the older `SystemFace` there; `SystemFace` remains for projector and teacher views.

| Mood | Colour | Use |
| --- | --- | --- |
| neutral | `#8fe3ff` | default, informational |
| amused | `#7fe0b5` | greetings, XP, equipment |
| excited | `#ffd36a` | level up, reveals, registrations, keycards |
| disappointed | `#9fb0e6` | sympathetic moments (never aimed at a student) |
| suspicious | `#c9a0ff` | suspense before an achievement reveal |
| shocked | `#ff9a8a` | legendary loot before its reveal |
| malfunctioning | `#4fe3d0` / `#ff4f8b` | signal glitches |
| dramatic | `#ffb347` with a spotlight | bosses, new weeks, seasons, orientation |

Choose moods with `hallMood()` rather than ad hoc. Sizes: 96 px spotlight, 80 px stage, 60 px toast, about 110 px on the landing page. Keep the halo subtle. Motion is limited to blink, float and the voice meter while speaking, and all of it is removed by reduced motion and quiet mode.

## Game art: keycards and loot containers (Sprint 7)

Use the components in `src/components/game-art.tsx`. Do not draw new key or box glyphs.

- **`<Keycard kind earned size label>`:**
  - Show all three cards, always. An unearned card is a locked silhouette, never hidden.
  - Use 64 px or less in instruments, with `label={false}`; use 120 px or more where the card is the subject.
- **`<LootCrate box size state>`:**
  - The tier sets the trim. The box colour comes from content data.
  - Use `closed` at rest, `shaking` only during an opening the student started, and `open` for the reveal.
  - Never animate a crate to attract attention on its own. There is no artificial pressure.
- **Painted art:** follows the style bible in `ART_MANIFEST.md`. That means a painterly 3D-render look, an amber key light with a violet fill, the rarity colour as the rim light, and no lettering in images.

## World map (Sprint 7)

- **Node states** are shown by shape and icon, not colour alone:

| State | Look |
|---|---|
| Cleared | check |
| Current | filled pin with the world accent, a pulse and a "You are here" tag |
| Open | outlined |
| Locked | dashed outline with a lock |
| Boss week | diamond |

- **World accent colours:**

| World | Accent |
|---|---|
| Boot Sector | `#f2a93b` |
| Code Caverns | `#3fd6c4` |
| Nexus Heights | `#b98cff` |

- **Labels on the trail:** just "Week N" (plus "World boss"). Full names live in the node's accessible label and in the dossier, so the trail stays uncluttered.
- **Locked content:** never reveal a locked week's name or boss.

## Loot reveals and collectible cards (Sprint 7)

- **Change reveal behaviour only in `REVEAL`** (`src/lib/loot/reveal.ts`). Effects must grow with rarity, and legendary must stay clearly the biggest moment.
- **Hard rules:**
  - Suspense is at most 1 s and always skippable.
  - Reduced motion removes it.
  - Never show other possible results, spinning reels or near misses.
  - Never use purchase or urgency wording.
- **Rarity is always written as text** (`RarityBadge`, the card's rarity label) next to its colour.
- **Achievements:** use `AchievementCard` for collectible displays. Do not reveal a locked achievement's name in the card; the "How to get it" condition stays in the detail panel.

## Crawler home hierarchy (Sprint 7)

Keep this order of questions:

1. Who am I: identity.
2. Where am I: the world and week chips.
3. What to do: the next-objective cue directly under the level bar.
4. What I've earned: the instruments.
5. What's next: unlocks and the map.

Open academic objectives always come first. Verified ones fold away. Do not add more tiles to the stage; new status belongs in an existing instrument.

## Sprint 10 teacher Command Center

Teacher homepage uses four compact status panels, wrapping quick-action links, three private operational summaries and an expandable existing roster/ledger. Four columns become two on iPad and one on narrow screens. No new decorative image downloads. Keep the persistent classroom selector and scope every action link. Missing calendar infrastructure and unknown scheduler execution have explicit states. Academic review counts mean missing verification records, not submissions. Seating keeps the one-tap XP workflow and adds an optional private student-tools modal; keyboard Escape and focus behavior reuse the existing native dialog. Student homepage art and navigation are unchanged.

## Sprint 11 — lesson and Bell Work workspace

Lesson editor uses compact native controls, two-column fields that stack on iPad, an explicit saved-draft preview/publish flow and separate private guidance/notes labels. Resources are plain text. Schedule inputs use school-local time, with quick date overrides and optional advanced configuration. Public lesson projection is a distinct allowlisted component, with no private dashboard chrome or student fields. Bell Work adds a private crawler panel while retaining the cinematic homepage. Attendance seats show text plus submission icons and open the existing native modal; tabular recap is attention-first with a full-roster toggle. Existing seating XP/help/keycard modes stay intact. Check-ins are silent, private and respect global quiet/reduced-motion policy.
