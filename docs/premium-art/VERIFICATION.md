# Premium artwork verification

Preview-only branch: `feature/premium-artwork`, based on `494900770b0bed419c59dce09c6edd71b72d7202`. Review URL: https://dungeon-404-git-feature-premium-artwork-degenrates.vercel.app/art-preview.html . Responsive review: `/art-responsive-preview.html`.

## Build and automated checks

- TypeScript: `npm run typecheck` passes.
- Production build: `npm run build` passes using the supported webpack builder. Hosted preview also READY. Initial Turbopack preview failed in its internal Google font loader; no production setting or font identity was changed.
- Full suite: **321 tests, 318 passed, 3 failed, 0 skipped** in 504.1 seconds. Command: `node --experimental-strip-types --test --test-concurrency=8 tests/*.test.ts`. Uses fictional records and isolated local PGlite databases, no hosted database. Complete output: [test-results.txt](test-results.txt).
- Known baseline failure: `scope: grade-level workflows default to the whole grade; class-only tools ask for a period`, `tests/classroom-practicality.test.ts:60`, asserting Today contains the literal source string `classGate(`. Same failure reproduced on untouched starting commit `4949007`; teacher source was not modified in this sprint.
- Another unchanged baseline failure: `top three: gamer tag, rank and XP only; hidden students and zero XP excluded; projector source is private-safe`, `tests/pacing-display.test.ts:234`, the source-string assertion about rendering without new polling. Reproduced on untouched `4949007`.
- Bell Work recognition test `awards only from approved credit…` failed in the full concurrent run (three general achievement announcements counted where the assertion expects two, line 61); its targeted rerun passed both on the base commit and the artwork branch. No reward, Bell Work, or grading source changed. Full failure details are retained rather than treating a rerun as a clean suite.
- Focused artwork and manifest run: **5 passed, 0 failed**.
- Two new tests validate all 14 real file hashes, WebP dimensions/transparency, panorama byte budgets, manifest entries, exact registration, appearance pairing, fallbacks and unchanged animated HALL registration. Existing appearance test expectations now recognize the eight actually delivered portraits and still verify unpainted race fallbacks.

## Browser review

Desktop Chrome, 1363 × 936 CSS viewport: all fourteen visible image assets loaded with natural sizes; no horizontal overflow; fonts loaded. World selection, robot/boy selection, Wi-Fi Wizard emblem and independent cosmetic equipment toggle verified. World title/background, portrait path, emblem path and overlay changed correctly. No student records were accessed.

Screenshots here show the **artwork review**, built from the existing ContentArt, Avatar, ClassEmblem and animated HallAvatar components. Actual signed-in crawler/character/map navigation remains database-gated on this preview. Authenticated gameplay browser walkthrough and physical Safari/iPad performance are not claimed. Renderer and database regression tests cover existing application behavior; no live student records were used.

- Desktop: [desktop.jpg](desktop.jpg).
- Tablet portrait: [ipad-portrait.jpg](ipad-portrait.jpg), iframe viewport 768 × 1024 (753 usable CSS px after scrollbar), no horizontal overflow.
- Tablet landscape: [ipad-landscape.jpg](ipad-landscape.jpg), iframe viewport 1024 × 768 (1009 usable CSS px), no horizontal overflow.
- Mobile: [mobile.jpg](mobile.jpg), iframe viewport 390 × 844 (375 usable CSS px), no horizontal overflow.
- Portraits: [portraits.jpg](portraits.jpg). Bosses: [bosses.jpg](bosses.jpg).
- Additional worlds: [code-caverns.jpg](code-caverns.jpg), [nexus-heights.jpg](nexus-heights.jpg).

After scrolling through the full review, every image reported complete with a nonzero natural size. Console errors observed were browser-extension metadata messages, not application errors. Responsive tests use real iframe CSS viewports in desktop Chrome, not physical iPad/device emulation.

All panoramas are under 350,000 bytes; all fourteen WebPs total 2,061,802 bytes. Network performance on real school Wi-Fi has not been measured. Reuse uses standard browser asset caching; collection portraits remain lazy-loaded.

## Character grounding follow-up

Teacher feedback identified the floating portrait over distant railings in Worlds 2 and 3. The artwork review now uses an additional original painted foreground deck with a foot-contact shadow and a cyan/violet H.A.L.L. panel; Boot Sector's placement stays unchanged. The sprite is 1152 × 506 RGBA WebP, 139,758 bytes; source/provenance: `foreground-deck.json`. Original fourteen collection assets and gameplay are unchanged. Static export handles webpack font paths as well as Turbopack.

Local production build and its TypeScript step pass; five art/manifest checks pass. Hosted preview of `455bc7d9a767e734439381bbfa51b8853d5921db` is READY: https://dungeon-404-99b2de3rg-degenrates.vercel.app/art-preview.html . Chrome verifies world switching, complete portrait framing and no desktop overflow. The responsive iframe at mobile 390 × 844 also has no horizontal overflow. Existing full-suite baseline above was not rerun for this presentation-only follow-up.

After screenshots: [grounded-code.jpg](grounded-code.jpg), [grounded-nexus.jpg](grounded-nexus.jpg). Earlier screenshots above document the previous composition.
