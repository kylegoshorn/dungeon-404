# Dungeon 404: The Classroom Crawl

*Education is mandatory. Escape not found.*

Dungeon 404 is an **independent, experimental** classroom gamification platform for a grades 6–8 computer science classroom. Students are "crawlers" who descend a nine-floor dungeon over a nine-week season. A melodramatic System announcer runs it on behalf of a fictional corporation.

> **This is a separate experiment.** It does not replace, migrate or connect to the existing OASIS site. It has its own code, its own database and its own login system, and every person in it is fictional demonstration data. See [Independence from OASIS](#independence-from-oasis).

All rewards are **cosmetic only**. Canvas remains the official gradebook. Game terms are always shown next to academic terms (e.g. *Boss Encounter = Project*).

---

## Quick start (local, no accounts needed)

```bash
npm install
npm run dev          # http://localhost:3000
```

With no `DATABASE_URL`, the app uses an embedded Postgres (PGlite) in `./.data/pglite`. On first request it creates the schema and seeds the full content library and demo classroom. To start over, stop the server and delete `.data/`, or use **Demo Controls → Reset demo** as admin.

```bash
npm test             # 20 engine + security tests (in-memory database)
npm run typecheck
npm run build && npm start
npm run art:library  # regenerates docs/art-library.html
```

Requires Node 22+.

## Demo accounts

All accounts are fictional. When `DEMO_MODE=true`, the home page shows one-click **demo login** buttons for every role. If `DEMO_PASSCODE` is set, that passcode is required first.

**Administrator access on a deployed site** (Vercel, or any production server with `DATABASE_URL`) also requires `ADMIN_PASSCODE` (at least 12 characters, set only in Vercel), typed into the *Administrator passcode* field. Without it, administrator sign-in is disabled there and the admin demo card is hidden. Locally (`npm run dev`) the admin works with just the password below.

**The passwords below work only locally.** On a deployed site, demonstration accounts can sign in only through the demo cards, so `DEMO_MODE`, `DEMO_PASSCODE` and `ADMIN_PASSCODE` cannot be bypassed with these published passwords. Real (non-demo) accounts keep normal password sign-in.

| Role | Username | Password |
|---|---|---|
| Admin ("Dungeon Overseer") | `demo.overseer` | `overseer-404` |
| Teacher ("Dungeon Master") | `demo.teacher` | `crawl-demo-404` |
| Any of the 75 students | their crawler tag (e.g. `NachoDuck82`) | code `4040` |

There are 3 demo classes: 6th grade Period 5, 7th grade Period 3 and 8th grade Period 1, with 25 fictional students each. Students start at a spread of levels so every feature has something to show. The **Demo Controls** page (admin) has a view switcher that jumps between admin, teacher and sample students.

---

## Walkthroughs

### 1. Student (5 minutes) — log in as `NachoDuck82` (iPad portrait works well)
1. **Crawler Interface:** avatar, level bar, stats, keycards, companion quip, active classroom event, and this floor's objectives. Each objective shows its academic category (Project / Mini-challenge / Quiz / Bell work).
2. The **"Race selection unlocked"** banner opens the voluntary **Character** selection event. Browse 30 races with descriptions, preview the portrait in 12 palette colors and confirm. Class selection unlocks at level 5. Both can be changed later after a 7-day cooldown.
3. **Loot:** open a box. The reveal can be skipped, and the published odds are shown. Duplicates turn into **salvage**.
4. **Inventory:** equip headwear, accessory, companion, title, frame and background. The avatar updates live. Companions never need feeding or attention.
5. **Codex:** every collectible, with undiscovered ones shown as silhouettes, plus completion % per category. Any missing loot collectible can be **crafted** with salvage, so nothing depends on luck.
6. **Map** shows the 9 floors, objectives and bosses. **Feed** shows the System's announcements. The ⚙ menu has mute, voice, reduced motion and high contrast.

### 2. Teacher (10 minutes) — log in as `demo.teacher`
1. **Command Deck:** class tabs, search, and per-card quick XP (+1/+2/+5/+10, −1) with a reason. Use **Select** to bulk-award a whole class. Keycard chips (Copper/Jade/Crystal, +100 XP once each per season). **Undo last** and a recent-XP table with per-row undo.
2. **Seating Chart:** tap a seat to award XP, using the 4×8 classroom layout. *Arrange* moves students. Choose **Project help**, pick a project, then tap a seat to record assistance. **Exempt requests** and **Undo last help** use the same private records as the Project Help tracker.
3. **Project Help:** private tracker. 3 free helps per project, then −1 point each. Exempt, override, undo and notes are available, and everything is audited. Students never see other students' help counts.
4. **Objectives:** create bell work, mini-challenges, quizzes and projects for a floor, then mark them complete or excused in a grid.
5. **Campaign:** release or lock floors per grade, choose bosses, and **confirm boss defeat**. Bosses are never automatic.
6. **Events:** start a classroom event from a template, record contributions, then complete it to reward participants (once).
7. **Rewards:** bulk achievements and loot box grants.
8. **Student file:** click a name to see full XP history with undo, achievements, inventory, private help history, identity reset, login code reset and class move.
9. **Projector** (`/display`): a full-screen classroom view showing crawler tags only, the floor scene, events, the boss, the feed and corporate ads. It auto-refreshes every 15s. The top-crawler list appears only if rankings are turned on for that class.

### 3. Content Studio (5 minutes) — teacher or admin
1. **Content Studio → Generate:** pick a kind (race, class, item, companion, title, frame, background, achievement, event, boss, ad), an optional theme and a count. The free **template generator** makes drafts instantly.
2. Open a draft to **edit** the text, **review the art** with a live preview at multiple sizes and on an avatar, and **set unlocks** (grades, level, season, achievement).
3. Move it through **Review → Approve** (both review checkboxes required) **→ Publish**. Only published content reaches students. **Retire** hides it from new loot without taking it away from students who already own it.

### 4. Admin — log in as `demo.overseer`
Admins see every class and can also use **Settings** (game rules, AI settings), **Audit Log** (every action), **Demo Controls** (stats, view switcher, add class, **Reset demo**) and **Campaign → New season**.

---

## Feature summary

| Area | What's there |
|---|---|
| Content library | 30 races, 30 classes, 100 items (headwear/accessory/tool/artifact), 20 companions, 30 titles, 15 frames, 12 backgrounds, 12 avatar colors, 57 achievements, 6 loot boxes, 9 floors, 9 bosses, 10 classroom events, 12 corporate departments, 15 ads. 367 entries in total. |
| Art | 69 painted WebP assets cover starter species, class emblems and floors. Vector layers supply equipment, frames, backgrounds, bosses, loot boxes and eight announcer expressions. See [docs/art-library.html](docs/art-library.html) and [docs/ART_DIRECTION.md](docs/ART_DIRECTION.md). |
| Announcer | **H.A.L.L. Monitor** (Hyper-Advanced Learning Liaison), working for **Glimmerdyne Interstellar Edutainment Holdings**. Lines are assembled from template banks with thousands of combinations. There are synthesized sound effects and optional browser text-to-speech voice, both off with mute. |
| Progression | OASIS XP rules unchanged: 20 levels (0…1090 XP), quick XP 1/2/5/10, custom up to ±100, keycards +100 once per season, 3 free helps. |
| Loot | 6 rarities, free, cosmetic only, odds published, skip button, one box per level, milestone boxes at levels 5/10/15/20, keycard boxes, no near-miss animations, no purchase, and a duplicate → salvage → craft path to every loot collectible. |
| Seasons | 9 weeks and 9 floors, released per grade campaign by the teacher. Boss defeat requires teacher confirmation. A new season optionally carries XP over and copies objectives. |
| Teacher | Command deck, seating chart, bulk tools, presets, keycards, search, histories with undo, help tracker, objectives, campaign, events, rewards, studio, settings, audit, projector. Designed for 150 students. |
| Accessibility | iPad portrait/landscape, desktop, phone and 1080p projector layouts with no horizontal overflow. Reduced motion (also follows the OS setting), mute, voice toggle, high contrast. 44px touch targets. axe-core scans report zero violations. |

## Documentation

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): create the separate GitHub, Supabase and Vercel projects.
- [docs/SECURITY.md](docs/SECURITY.md): roles, RLS, validation, rate limits, AI data handling.
- [docs/TESTING.md](docs/TESTING.md): automated and manual test results.
- [docs/ART_DIRECTION.md](docs/ART_DIRECTION.md): visual rules for every asset.
- [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md): how to add content, art and features.
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md): what is not done, and recommendations.

## Project layout

```
db/migrations/        SQL schema (one migration; RLS enabled on every table)
scripts/db.ts         migrate / seed / setup CLI (refuses the OASIS database)
scripts/art-library.ts  static art contact sheet
src/lib/db.ts         Postgres (postgres.js) or embedded PGlite adapter
src/lib/auth.ts       sessions, roles, rate limiting
src/lib/access.ts     teacher ↔ class ↔ student scoping checks
src/lib/game/         config (OASIS rules), engine (XP, boxes, crafting, achievements), help tracker
src/lib/content/      the content library (races, classes, items, achievements, world, announcer)
src/lib/art/          SVG art kit and generators
src/lib/studio/       Content Studio schema/sanitizer, template generator, optional AI
src/app/crawler/      student pages
src/app/teacher/      teacher/admin pages
src/app/display/      projector view
src/app/actions/      server actions (all validation and rewards happen here)
tests/                node:test suites against an in-memory database
```

## Independence from OASIS

- The OASIS repository was **cloned read-only** for reference only. Nothing was committed, pushed, deployed or changed there.
- No OASIS database, environment variable, authentication setting or deployment was touched. No OASIS credentials are used or stored here.
- `scripts/db.ts` refuses to run against the OASIS Supabase project.
- No real student records were copied. All 75 students, 1 teacher and 1 admin are fictional.
- Dungeon 404's characters, art, announcer, corporation and dialogue are original. No Dungeon Crawler Carl characters, illustrations, logos, dialogue or distinctive assets are used.
