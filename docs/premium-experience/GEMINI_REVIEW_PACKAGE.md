# Dungeon 404: focused delta review: final mandatory release corrections

Please review **only the corrections** requested by the *Final Independent Release Review (`c3227fa`)*: C1, C2, H1, M1 and M2. This is not a new sprint.

| Item | Value |
|---|---|
| Branch | `feature/premium-unified-experience`; the head commit is in `PACKAGE_INFO.txt` |
| Delta base | `c3227faac01d9835a97e0a99689a55355bce0fa9` (the reviewed checkpoint). `CHANGES.patch`, `CHANGES.stat.txt` and `COMMITS.txt` are `c3227fa..head` |
| Preserved checkpoints (untouched) | `2471c04`; `ab6e745` (= `origin/main` = `origin/staging`) |

**Not merged. Not deployed.** No hosted database access. No credentials, real student data, production database contents or quarantine contents. All evidence uses fictional local data.

## Start here
1. `docs/premium-experience/FINAL_CORRECTIONS.md`: the closure matrix, exact migration hashes, complete regression counts, and the negative-test map.
2. **C1 / C2:**
   - `scripts/hosted-upgrade-launch.sh` (production mode);
   - `scripts/d404-backup.sh` (vault and receipt);
   - `scripts/d404-restore-gate.sh`;
   - `scripts/rehearse-hosted-upgrade-launch.sh`, `scripts/rehearse-backup.sh`, `scripts/rehearsal-vault.sh`;
   - `db/ops/launch-preflight-readonly.sql`.

   Evidence: `evidence/rehearsals/launch-final.log` (104/104) and `evidence/rehearsals/backup-final.log` (53/53).
3. **H1:** `src/app/teacher/seating/view.tsx`, `seating.tsx` and `scripts/qa/class-selection-browser.mjs`. Evidence:
   - screenshots in `docs/premium-experience/screenshots/final-corrections/`;
   - `evidence/screenshots/final/`;
   - `evidence/matrix/`.
4. **M2:**
   - `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`;
   - `LOCAL_ACCEPTANCE_MAC_IPAD.md`;
   - `PHYSICAL_ACCEPTANCE_CHECKLIST.md`;
   - `docs/classroom-experience/DEPLOYMENT.md` and `PRODUCTION_MIGRATION_100_102.md`;
   - `docs/BACKUP_AND_RECOVERY.md`;
   - `HANDOFF.md`.
5. **M1:** `evidence/matrix/summary.txt` (76/76), `evidence/pg17/summary.txt`, and `evidence/pglite-summary.txt`.

## Points worth checking in particular
- **Project identity:** the ref is parsed from the host or the pooler user only (`url_ref`), and OASIS is refused anywhere in the string.
- **Expected state:** exactly the 22 recorded names; full SHA-256 pins for all 25 files; no extra files.
- **Receipt binding** (`check_receipt`):
  - target;
  - migration count and history hash;
  - marker;
  - status;
  - age;
  - the encrypted file's SHA-256;
  - the **live** content fingerprint.
- **Interrupted migration:** the `MIGRATING` marker plus the single-transaction runner; the rehearsal kills a waiting migrate.
- **Vault check** (`check_vault`): a mount point on its own device, not a symlink, `diskutil` encrypted, `hdiutil` image path. On Linux CI only the macOS report is emulated; the mount is real.
- **H1 test:** placement is measured against `.oasis-room`, and the functional assertions are unchanged.
- **Migrations:** `git diff c3227fa -- db/migrations` is empty.

## Emulation vs physical
Every browser result is Playwright emulation. Physical iPads, Wi‑Fi, the projector, audio, the Mac's real `diskutil`/`hdiutil` output and every hosted step are **not verified**. They are scheduled in `PHYSICAL_ACCEPTANCE_CHECKLIST.md` and `LAUNCH_RUNBOOK_MAC.md`.

## Deferred by the review (optional cosmetics, not done)
- H.A.L.L. minimize control.
- Redundant in-page projector buttons.

---

## Previous package (Premium Experience Sprint, base `2471c04`): kept for reference

### Premium Experience Sprint review package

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
