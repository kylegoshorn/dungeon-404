# Dungeon 404: Premium Experience Sprint review package

Please independently review the **Premium Experience Sprint**, a UI and UX redesign of the teacher toolbar, teacher workspaces and student chrome, against its authorization.

- **Branch:** `feature/premium-unified-experience`. The commit is in `PACKAGE_INFO.txt`.
- **Base (preserved functional checkpoint):** `2471c04bd2e7bc0741aa68eaab0a50d598a9f909`, on `feature/classroom-experience-launch`, which is untouched.
- **Change set:** `CHANGES.patch` and `CHANGES.stat.txt` (base..head) and `COMMITS.txt`.
- **Not merged, not deployed. No database migrations. No credentials, real student data or production database contents.**
  All screenshots use fictional local seed data.

## What to read
0. `docs/premium-experience/REQUIREMENT_MATRIX.md`: every authoritative Phase L–R requirement, with location, evidence and status (57 PASS, 3 PARTIAL, 0 FAIL), plus the corrections made during verification.
1. `docs/premium-experience/PHASE_PLAN.md`: the phases derived during the sprint. The authoritative L–R specification arrived afterwards and was verified in the matrix above.
2. `docs/premium-experience/DESIGN_SYSTEM.md`: the teacher and student tokens and components.
3. `evidence/screenshots/before|after/<config>/*.jpg`: 20 views × 4 configurations (Chromium 1440×900, WebKit 1440×900, WebKit 768×1024, WebKit 1024×768), plus curated side‑by‑sides in `docs/premium-experience/screenshots/`.
4. `docs/premium-experience/TEST_RESULTS.md`, `KNOWN_LIMITATIONS.md` and `PHYSICAL_ACCEPTANCE_CHECKLIST.md`.

## Mandatory toolbar requirements: where to verify
| Requirement | Where |
|---|---|
| Horizontal top toolbar kept; no three‑column layout; no new permanent vertical sidebar | `src/components/navigation/shell.tsx` (`tb-left` / `tb-right` inside one `header`); `tests/premium-toolbar.test.ts` |
| Left: Morning Setup, Teach Live, CFU, Broadcast, Timer; compact icons, labels, subtle active state | `cockpitToolbar` (unchanged labels); `.tb .daily-tools` in `src/app/teacher/premium.css` |
| Right: preview, channel selector, Open Display, status, settings, full screen, reconnect | `src/components/navigation/projector-remote.tsx` |
| All existing projector channels kept | `CHANNELS` (6th, 7th, 8th, Live CFU, Music, East Time, Timer); test asserts each |
| Secondary controls in popovers | `usePopover` (`popover.ts`); "On screen" and "Display options" dialogs |
| Full width below the toolbar | `.workspace.staff .main { max-width: none }` |
| Switching teacher pages does not interrupt the broadcast | separate named window plus `localStorage` channel; `scripts/qa/unified-cockpit-browser.mjs` asserts no new window and an unchanged display |

## Functional protections to verify
- No files under `db/` changed. Migrations 100–102 are unchanged.
- No server action, route handler, permission check or data query changed. The diff touches CSS, the toolbar and projector‑remote client components, `/display/remote` (a heartbeat and a preview flag), and one CFU link removal.
- One test selector changed (TCHR‑03). It matches the same Music control in its new list form, and its assertion strength is unchanged.

## Emulation vs physical
Every browser check is Playwright emulation. Physical iPad Safari, VoiceOver, school Wi‑Fi, the projector, pop‑up policy and audio are **not verified** (`PHYSICAL_ACCEPTANCE_CHECKLIST.md`).
