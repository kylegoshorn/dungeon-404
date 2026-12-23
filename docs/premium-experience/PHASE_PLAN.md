# Premium Experience Sprint: phase plan (derived)

> **Reviewer note.** The detailed "Phase L–R" specification referenced by the authorization was **not available to this session**.
> We searched the conversation history, the repository, the remote branches and the session scratch files, and did not find it.
> The phases below were therefore **derived from the authorization message itself**: the toolbar requirements, design‑quality bar, before/after verification, functional protections and handoff list.
> Please compare them against the original L–R text and flag anything missing.
>
> **Update:** the authoritative L–R requirements were supplied after the sprint. The implementation was verified against them in `REQUIREMENT_MATRIX.md`, which also lists the one correction made (the dashboard's class, calendar and Cookbook strip).

| Phase | Derived scope | Status | Commit |
|---|---|---|---|
| L | Preserve the checkpoint; capture a baseline (20 pages × Chromium desktop, WebKit desktop, iPad portrait, iPad landscape); audit; design tokens | Done | 32b3237 |
| M | Two‑group horizontal teacher toolbar; compact projector cluster with preview, channel popover, Open Display, honest status, options; no sidebars; uninterrupted broadcast | Done | 32b3237 |
| N | Teacher workspace surfaces: type, panels, buttons, fields, notices, states, tables, tabs; remove the duplicate CFU projector link | Done | c158e95 |
| O | Student chrome: glass header and mark, lit tabs, world‑styled empty states, compact H.A.L.L. card on tablets | Done | c158e95 |
| P | Focus ring, 44 px coarse targets, reduced motion, popover keyboard behaviour | Done | c158e95 |
| Q | After capture (same 80 views), full PGlite and PG17 regression, tsc, build, audit, browser matrix | Done (see TEST_RESULTS.md) | — |
| R | Design system, limitations, physical checklist, HANDOFF, sanitized Gemini package | Done | (final) |

## Preserved checkpoint
- `2471c04bd2e7bc0741aa68eaab0a50d598a9f909` is the tip of `feature/classroom-experience-launch`. The branch is untouched, and its review ZIP has SHA‑256 `2884775b…d3c9`.
- A local tag `classroom-experience-checkpoint` was created. Pushing tags is refused by the git proxy (403), so the branch itself is the durable reference.
- This sprint has no migrations: 100–102 are unchanged and no schema change was needed.

## Deferred (non‑essential decoration)
- Animated channel transitions in the live thumbnail.
- A dockable or minimizable H.A.L.L. card (the card is compact now; see KNOWN_LIMITATIONS.md).
- A per‑page empty‑state illustration set.
