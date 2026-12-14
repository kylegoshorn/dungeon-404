# Known limitations and recommendations

## Not completed in this build
1. **Hosting.** Dungeon 404 has its own GitHub repository and Vercel project. Hosted database connectivity and provider-specific policies still need independent verification for this branch.
2. **The Supabase and Postgres code path has not been tested against a hosted database.** The SQL is standard Postgres and is exercised by every test on PGlite (Postgres compiled to WASM), but connection pooling and latency on Supabase haven't been verified.
3. **AI drafting has not been tested against the live API.** No API key was used, to avoid charges. The code uses the official Anthropic SDK with structured output and a server-side refusal fallback. Treat it as untested until you enable it with a small monthly limit.
4. **Authentication is custom (scrypt + database sessions), not Supabase Auth.** This keeps the experiment fully separate and lets students log in with a crawler tag and a code. There is no password-reset email; teachers reset student codes, and the admin manages staff.
5. **Artwork coverage.** All 30 starter species, 30 class emblems and nine floors use original painted assets. Companions, equipment and bosses in the Next.js app currently use the vector kit.
6. **There is no Canvas integration**, by design. Canvas stays the gradebook. Game data never changes grades, and the help tracker's point deductions are recorded for the teacher to enter in Canvas by hand.
7. **The projector refreshes every 15 seconds** instead of updating live in real time.
8. **The voice uses the browser's built-in text-to-speech**, so quality and available voices vary by device. Sound effects are synthesized with WebAudio.
9. **Live Checkpoint (CFU) uses polling, not Realtime.** Teacher and projector views poll every 3 seconds and students every 4 seconds. Timers are enforced by the server clock, so late answers are rejected whatever the browser shows. The interface is functional only; the visual redesign is pending. The 115-item True/False wording revision from OASIS is not imported because it is still pending approval there. Migration `002_live_checkpoint.sql` is applied to the hosted database (Sprint 3); the bank is imported on the first staff visit to the CFU page.
10. **Broadcast Room (music):** video links are shown as links only (never embedded), and the interface is functional, not styled. Migration `003_broadcast_room.sql` is applied to the hosted database (Sprint 3 finalization).
11. **Weekly XP CSV import:** migration `004_weekly_xp_import.sql` is applied to the hosted database (Sprint 3 finalization). Demo student IDs are fictional (NEMS-9001+). Do not upload real OASIS CSVs to this experiment: real IDs will not match and posting is blocked, but the browser would still show those IDs in the preview.
12. **Hardware testing:** only emulated iPad, desktop and projector sizes in Chromium were tested, not physical iPads or Safari.

## Recommendations
- Before sharing a public URL, set `DEMO_PASSCODE` and `ADMIN_PASSCODE`, and set `DEMO_MODE=false` when you aren't demonstrating. Without `ADMIN_PASSCODE`, administrator access is disabled on deployments.
- If you ever pilot with real students, do it as a **new decision**. Review it with your district first (student data privacy), use crawler tags rather than real names, keep AI drafting off or theme-only, and turn on Supabase backups.
- Start AI drafting (if wanted) with a monthly limit of around 20 requests, and check `ai_usage` and your Anthropic console.
- Keep OASIS and Dungeon 404 in separate Vercel and Supabase projects permanently, and never copy environment variables between them.

## Sprint 7 additions

- **Painted artwork is not generated.** Paid image tools are not allowed. See `ART_MANIFEST.md` and `docs/art-prompts.md`; 189 assets are still needed.
- **Hosted signed-in checks need a person with the demo passcode.** Every Sprint 7 signed-in test ran locally against the same commit.
- **Sound effects are synthesized tones,** not recorded audio.
