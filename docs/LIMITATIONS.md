# Known limitations and recommendations

## Not completed in this build
1. **The hosted environment was not created.** This build environment had no access to create a GitHub repository, Supabase project or Vercel project in your accounts. The GitHub CLI token was invalid, and no Supabase or Vercel connector was available. The code is ready, and [DEPLOYMENT.md](DEPLOYMENT.md) covers the roughly 15 minutes of steps (all free tiers). Until then the app runs locally with an embedded database.
2. **The Supabase and Postgres code path has not been tested against a hosted database.** The SQL is standard Postgres and is exercised by every test on PGlite (Postgres compiled to WASM), but connection pooling and latency on Supabase haven't been verified.
3. **AI drafting has not been tested against the live API.** No API key was used, to avoid charges. The code uses the official Anthropic SDK with structured output and a server-side refusal fallback. Treat it as untested until you enable it with a small monthly limit.
4. **Authentication is custom (scrypt + database sessions), not Supabase Auth.** This keeps the experiment fully separate and lets students log in with a crawler tag and a code. There is no password-reset email; teachers reset student codes, and the admin manages staff.
5. **The art is procedural SVG, not painted or AI-generated images.** Image-generation credits were not spent. The SVG art is consistent, original and scales to a projector, but it is simpler than illustrated art.
6. **There is no Canvas integration**, by design. Canvas stays the gradebook. Game data never changes grades, and the help tracker's point deductions are recorded for the teacher to enter in Canvas by hand.
7. **The projector refreshes every 15 seconds** instead of updating live in real time.
8. **The voice uses the browser's built-in text-to-speech**, so quality and available voices vary by device. Sound effects are synthesized with WebAudio.
9. **Hardware testing:** only emulated iPad, desktop and projector sizes in Chromium were tested, not physical iPads or Safari.

## Recommendations
- Before sharing a public URL, set `DEMO_PASSCODE`, and set `DEMO_MODE=false` when you aren't demonstrating.
- If you ever pilot with real students, do it as a **new decision**. Review it with your district first (student data privacy), use crawler tags rather than real names, keep AI drafting off or theme-only, and turn on Supabase backups.
- Start AI drafting (if wanted) with a monthly limit of around 20 requests, and check `ai_usage` and your Anthropic console.
- Keep OASIS and Dungeon 404 in separate Vercel and Supabase projects permanently, and never copy environment variables between them.
