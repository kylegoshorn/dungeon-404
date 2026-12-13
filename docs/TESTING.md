# Testing results

These results are from the build in this repository: Next.js 16.3, Node 22, embedded PGlite database. Run the automated suites yourself with `npm test` and `npm run typecheck`.

## Automated: `npm test`: 20 / 20 pass
Each test runs against a fresh in-memory Postgres (PGlite) with the real migration and seed.

| # | Test |
|---|---|
| 1 | Level thresholds match the OASIS rules |
| 2 | Published drop rates sum to 100% for every box |
| 3 | XP awards are idempotent by request id (double taps never double-award) |
| 4 | Level-ups grant exactly one box per level, even after undo and re-award |
| 5 | Undo creates a correction entry and cannot be applied twice |
| 6 | XP never goes below zero and out-of-range amounts are rejected |
| 7 | Keycard bonus XP is granted once, even if removed and re-awarded |
| 8 | A box opens exactly once and only for its owner |
| 9 | Crafting needs enough salvage and deducts it atomically |
| 10 | Race and class selection respect unlock levels |
| 11 | Students cannot equip collectibles they do not own |
| 12 | Event contributions only count students in the event classes; rewards are given once |
| 13 | Demo seed: 3 classes × 25 fictional students, the full content library, 0 non-demo accounts |
| 14 | A teacher can only act on students in their own classes (403 otherwise) |
| 15 | Classroom and campaign (grade) scoping |
| 16 | Project help math: 3 free, then 1 point each; exemptions and overrides |
| 17 | Help records are idempotent, project-only and undoable |
| 18 | Content Studio validation strips markup and only allows known art |
| 19 | The template generator always produces valid content for every type |
| 20 | RLS is enabled on every application table |

`npm run typecheck`: no errors. `npm run build`: succeeds, all routes compile.

## Real Postgres (postgres.js driver)
`TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5499/postgres npm test` runs all 20 tests against a real Postgres 16 server, with each test getting its own throwaway database. The browser end-to-end runs below were also repeated with the production build connected to real Postgres. All pass.

*Fixed by this:* postgres.js JSON-encoded jsonb parameters a second time, so the first deploy to Supabase failed while seeding. The adapter now passes JSON text through unchanged.

## Browser end-to-end (Playwright + Chromium, production build)
**Student:** every crawler page (Interface, Character, Loot, Inventory, Codex, Map, Feed) returns 200 with no console errors. Box open → reveal → skip works. Codex detail and crafting work. Equipping updates the avatar.

**Teacher/admin flow:**
- Quick +5, undo last, and a bulk +2 to 25 students (one level-up detected).
- Keycard toggle, seat-tap award, help record and objective verification.
- Release floor 6, confirm boss defeat, and an event start → contribute → complete.
- Achievement award; Content Studio generate → review → approve → publish; create a new achievement draft.
- Settings, Audit, Admin, Display and the student file all load.
- No console errors.

**Authorization over HTTP:**
- Signed out: `/teacher`, `/teacher/studio`, `/display` and `/crawler` redirect to `/`, and `/api/feed` returns 401.
- Signed in as a student: `/teacher`, `/teacher/studio`, `/teacher/admin` and `/display` redirect to `/crawler`.

## Responsive layout
Every page was checked for horizontal overflow at these sizes: iPad portrait 820×1180, iPad landscape 1180×820, desktop 1440×900, phone 390×844, and projector 1920×1080 for the teacher pages and `/display`. **No overflow at any size.** Screenshots were reviewed for the student dashboard, deck, seating chart, studio editor and projector.

*Fixed during this pass:*
- The "selection unlocked" banner reused the projector's CSS class name and blew up on iPad portrait.
- The top navigation forced the page wider than phone and iPad portrait screens.

## Accessibility (axe-core 4.x, iPad portrait)
Pages scanned:
- Landing page.
- Student: `/crawler`, character, loot, inventory, codex, map.
- Teacher: deck, seating, help, studio, campaign.

**0 violations** after these fixes:
- Removed `aria-pressed` from links and tabs.
- Gave labelled stat icons `role="img"`.

All interactive targets are at least 44px. Reduced motion follows the OS setting and the in-app toggle. There is also a high-contrast toggle.

## Not tested
- **Load testing** beyond the 75 demo students.
- **Real Anthropic API calls.** No key was used, so AI drafting is covered only up to the "disabled / no key" behavior.
- **Physical iPad Safari and real projector hardware.** Only emulated viewport sizes in Chromium were tested.
