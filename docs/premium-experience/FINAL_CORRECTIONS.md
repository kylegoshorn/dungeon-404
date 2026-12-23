# Final mandatory release corrections (independent review of `c3227fa`): closure

Review: *Dungeon 404 Final Independent Release Review (`c3227fa`)*, verdict **APPROVED WITH CONDITIONS**.

| Branch and baselines | Value |
|---|---|
| Branch | `feature/premium-unified-experience`, continued from `c3227faac01d9835a97e0a99689a55355bce0fa9` |
| Preserved checkpoints (untouched) | `2471c04` (classroom experience) and `ab6e745` (production baseline; `origin/main` = `origin/staging`) |

**Nothing was deployed or merged.** No hosted database was accessed, and no credentials were used or changed. No real student data was used: every test used fictional records on throwaway local databases. The pre-conversion quarantine was not touched.

## Commits
| Commit | Kind | Content |
|---|---|---|
| `48e6d6e` | **migration safety** (C1, C2) | post-conversion production mode in `scripts/hosted-upgrade-launch.sh`; mounted-encrypted-vault enforcement and receipt binding in `scripts/d404-backup.sh`; `scripts/d404-restore-gate.sh` brought into the repository; real-volume rehearsal vault |
| `ab4a9a5` | **UI correction** (H1) | Teach Live selector directly above the 26-seat room; strengthened placement test |
| `a68a995` | **verification** (M2) | Mac runbook, read-only SQL preflight (+5 rehearsal checks), local Mac + iPad acceptance (LAN sandbox mode), corrected deployment docs, date-split checklist, requirement matrix |
| branch head | **verification** (M1) | this file, test results, curated screenshots, handoff |

## Closure matrix
| Item | Requirement | Closed by | Evidence | Status |
|---|---|---|---|---|
| **C1** | Post-conversion production upgrade mode (read-only preflight; exact project identity; exact 22-file state from `ab6e745`; conversion marker; legitimate staff accounts; aggregate checks; operator confirmation; fail closed; interrupted/partial handling; post-verification); fictional guard preserved; no `prod:convert`, reset or reseed | `production-preflight` / `-prepare` / `-migrate` / `-verify` / `rollback-check`. Identity is parsed exactly from the host or pooler user. All 25 files are pinned by full SHA-256 and extra files are refused. `ACK_ACCOUNTS` must equal the aggregate per-role counts. A typed `MIGRATE jlcadmjgqupqjjjfajma` is required. A `MIGRATING` marker plus the single-transaction runner handles interruptions. Fictional `prepare`/`migrate` keep the non-demo guard and also refuse the marker. Exact read-only hosted commands: runbook step 1 plus `db/ops/launch-preflight-readonly.sql` | launch rehearsal **104/104** on a post-conversion stand-in converted by the `ab6e745` `prod:convert` | **Closed** (hosted run pending the teacher's authorization) |
| **C2** | Verified encrypted pre-migration backup; no plaintext dumps or clusters outside the vault; vault actually mounted and encrypted; refuse if verification fails; receipt bound to database, migration state and artifact; full restore rehearsal; cleanup; no credential disclosure; deletion ledger and restore gate kept; quarantine never touched; duplicate `q()` removed | The vault check requires a mount point on its own device, not a symlink, encrypted per `diskutil`, attached per `hdiutil` from `~/Documents/D404-Backups.dmg`, with no non-Mac bypass. The receipt adds the migration count, history SHA-256, marker and image. Migrate re-checks the receipt, the encrypted file's SHA-256 and the **live** content fingerprint. The rehearsal copy and reports live inside the vault on a Unix socket. The quarantine listing is hashed before and after. There is a single `q`/`ro` helper | backup rehearsal **53/53**; launch rehearsal vault, receipt, quarantine and plaintext checks | **Closed** |
| **H1** | Selector directly above the actual 26-seat chart; nothing between; geometry, auto, manual, pending-action, the three actions, grade behaviour, isolation and toolbar preserved; test measures `.oasis-room` and is strengthened; fresh desktop + iPad captures | The selector renders as the element immediately before `.oasis-room-scroll`. The test checks: gap ≥ 0 and ≤ 48 px; horizontal overlap; immediate sibling; no focusable control or group in between; 26 seats plus desk, board and door; inside `.oasis-seating` | class-selection **4/4** (gap 32–37 px), teach-live **6/6**, unified-cockpit **6/6**; screenshots in `screenshots/final-corrections/` | **Closed** |
| **M2** | Deployment docs corrected; 10-step Mac runbook; staging not assumed separate; no fictional data on production; local Mac + physical iPad procedure; no paid infrastructure; Package A checksum | `LAUNCH_RUNBOOK_MAC.md`, `LOCAL_ACCEPTANCE_MAC_IPAD.md` (`LAN=1` sandbox), rewritten `DEPLOYMENT.md` and `PRODUCTION_MIGRATION_100_102.md`, superseded notices on the completed runbooks, `BACKUP_AND_RECOVERY.md`, `HANDOFF.md`, date-split `PHYSICAL_ACCEPTANCE_CHECKLIST.md` | Package A ZIP still available and **re-verified**: SHA-256 `2884775bb65d82e281e39c4ccbee364f890f6d93d47bf86a07ed46fedc03d3c9` matches | **Closed** |
| **M1** | Full regression after the corrections, with the named negative tests, fictional only, 100–102 byte-identical, honest counts | See *Regression results* | below | **Closed** (physical-only items remain TODO) |

## Exact migration hashes (`sha256sum db/migrations/*`, all identical to `ab6e745` for the 22 and to `2471c04` for 100–102)
| File | SHA-256 |
|---|---|
| 001_dungeon_core.sql | `1b103f6a3224d806d535d749545985b5bc969dd9d40708206419fe5936d6893a` |
| 002_live_checkpoint.sql | `8acc9e9dd67ba00e3a6b966a53d070a3f50cc2a427dbdad1cfd19195e140b55f` |
| 003_broadcast_room.sql | `183fb2e4bdf31d4dc0d398585820e37f52415b84a6b52dfee33afa56b1309263` |
| 004_weekly_xp_import.sql | `25a2b0faed585b2496fe8c5d8016c8f6ec030808d0c123ed8f2fd02da7744d15` |
| 005_season_automation.sql | `45241b51b25dbae10aa60b9739641d086f718a62615ca2f1404b87e0e4f032e6` |
| 006_classroom_quiet.sql | `c0d86b0c135a34d365299b127170b7a68db8a4841e5b6621d8f330401520ec2a` |
| 007_lesson_library.sql | `920a7f8f32ad3a2bbb4e95c2b26ef43fc9f3dbcc61b1004cbcb2a9f2049b2a21` |
| 008_bell_work.sql | `6f15c97e8bcdc1133d47385c7ca6606181cb21c9c8acfc4f38837dbee443783d` |
| 009_bell_attendance.sql | `5c022f278f5807801af7aca56198d95af556b87ff7555ade03b2be65a4f44de9` |
| 010 | `0e49a6d019489cefc41a7835359c755c8e266dbcee22f8063349c41b28727056` |
| 011 | `750fe6685e9aede9240e491c3ce3f33b81c586b4eb3b9b02b4b09c24755f6cc4` |
| 012 | `6c7610173f761bc8bcc1b5180346dabfe4f08424f327510cf53bf38d9b9f3c60` |
| 013_student_identity_minimization.sql | `40e12b1b5438587392b5f6620a2a5fab8060c764a38cf735d93e7183ae73c54d` |
| 014 | `60ca07de39540ff914bc683f80bb11fcfbaab7cc70ecbffbfd55f648c9e47560` |
| 015_bell_guidance_history.sql | `6eafe1d6435a6e22d6aa68398c4c3883d931f1de64300d867979be398b11aa8b` |
| 016_non_bell_attendance.sql | `9055ae5755c6d19bd751c02f24ac2177427dbe266078f68abf65b4c87ada45fe` |
| 050 | `a4247b276b277f579ac0a7803b7ed413a5e3ee94b52de7251859761dfdf3b07d` |
| 060 | `c41a7aadb77767edaa212e55ff8bb6471a66645b54f7fc579f7c5a8edd847f6b` |
| 070 | `087a416d058dac9421afe95d4dc90794843efe6190ede9cf4963ac292409e74d` |
| 080_student_pin_policy.sql | `f9b5b0ec116049e62319e8fb1df55af6b884aafa932529ae85d96c3f6b0b5e91` |
| 090_ascension_progression.sql | `905d5fd550f09f1ab99f43dc2e4b7468124b64a1b1b40ccb5e6604acf48b4df7` |
| 091_ascension_row_security.sql | `9a069567ab7a746662139a4a36f519a1a1ed244ab31637fd6f8306e124573c17` |
| **100_student_registration.sql** | `9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac` |
| **101_academic_calendar.sql** | `b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed` |
| **102_cookbook.sql** | `14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5` |

- The review quoted 100 as `9f6c7ae7ddf647dab…`. That has a dropped `e`; the file is unchanged.
- Approved 22-file history hash: `ea99f8adfeaf548549ccea5ccce1861b20b6c31b5e48fa1d87fc1ad4a1940278`.
- No migration file was changed in this assignment: `git diff c3227fa -- db/migrations` is empty.

## Regression results (23 Dec 2026, Node 22, fictional data, local)
| Check | Result | At `c3227fa` |
|---|---|---|
| TypeScript `tsc --noEmit` | clean | clean |
| Production build (`next build`) | success | success |
| `npm audit` (all and `--omit=dev`) | 0 vulnerabilities | 0 |
| PGlite full suite (`npm test`, 114 files) | **621 tests: 543 pass, 0 fail, 70 skipped, 8 todo** | 621: 543 / 0 / 70 / 8 |
| PostgreSQL 17.12 full suite (file by file) | **621 tests: 591 pass, 0 fail, 22 skipped (opt-in benchmarks), 8 todo** | 621: 591 / 0 / 22 / 8 |
| Browser matrix (15 scripts × Chromium/WebKit × iPad portrait, landscape, desktop) | **76 / 76 on the first pass**; no reruns, no intermittent failures | 76 / 76 after rerun |
| — of which class-selection | 4 / 4 (selector 32–37 px above the room) | 4 / 4 (old assertion) |
| — unified-cockpit / morning-setup / teach-live | 6 / 6 · 6 / 6 · 6 / 6 | same |
| Capture (20 views × 4 configurations, `QA_LABEL=final`) | 80 / 80 | 80 / 80 |
| Launch upgrade rehearsal, production mode (PG17, fictional, real mounted vault) | **104 passed, 0 failed** (was 33 checks in the fictional-only version) | n/a |
| Encrypted backup rehearsal (`scripts/rehearse-backup.sh`) | **53 passed, 0 failed** (was 42) | 42 / 42 |
| Restore gate | in the launch rehearsal: refuses the quarantine, passes a verified post-conversion backup | n/a |
| LAN sandbox (emulated iPad over `https://<LAN IP>`) | signs in, keeps the secure cookie, Teach Live picks 8th P1 automatically; app port not reachable on the LAN address | n/a |

- Skips are unchanged: PostgreSQL-only tests on PGlite, and opt-in benchmarks on PG17.
- The 8 TODOs are physical-only items.
- No test was weakened. The class-selection placement assertion was **strengthened**, with its functional assertions unchanged.
- **One defect was found and fixed during verification.** The new SQL preflight first truncated the history hash to 63 characters: the `UNION` column took the `name` type from `current_database()`. Cast to `text`; the rehearsal check caught it.
- **Interrupted session.** A container worker restart killed one full matrix run partway through. The matrix was re-run from the start; the 76/76 above is that complete run.

### Negative tests required by the review (all in the launch rehearsal unless noted)
| Required | Check(s) |
|---|---|
| Wrong database project | another pooler project ref; ref only in password/path; right pooler user on a non-Supabase host; not a URL |
| Original OASIS project | OASIS pooler string refused; OASIS inside a local test URL refused |
| Missing conversion marker | marker removed → refused; unconverted demo database → refused; a fictional-mode receipt cannot be used for a production migrate |
| Unexpected migration state | 17-file, partial 100–102, unknown extra file, hand-made launch table, already 25 files; edited or missing migration files (full SHA-256) |
| Unverified backup | receipt for another database, other migration state, no marker, status not verified, older than 24 h, flipped encrypted byte, missing receipt, data changed after the backup |
| Unmounted or unencrypted destination | plain folder with the right name, symlink, not mounted, unencrypted, not attached, attached from another image, image missing, not a Mac, readable passphrase. Backup rehearsal: the same through `d404-backup.sh`. Nothing is written by any refusal |
| Interrupted migration | migrate killed while waiting on the migration lock → 22 files, 0 new tables, `MIGRATING` left → re-run completes; committed-then-interrupted → verified, "Nothing was re-applied" |
| Unsafe rollback | `rollback-check` UNSAFE (exit 3) once a new table holds data; the rollback SQL refuses and leaves the data intact; restore gate refuses the quarantine |
| Unexpected account state | demo accounts back, no active administrator, missing `ACK_ACCOUNTS`, wrong `ACK_ACCOUNTS`, counts changed between prepare and migrate; fictional mode refuses real accounts and the marker |

## Physical-only TODOs (not verified by Claude)
- Real iPads: Safari, touch, keyboard, VoiceOver, sleep and resume.
- School Wi‑Fi.
- The classroom projector.
- Classroom audio.
- The Mac's real `diskutil`/`hdiutil` report on the teacher's own image. On Linux only that report is emulated; on a Mac the rehearsal uses a real AES-256 image.
- Every hosted step in `LAUNCH_RUNBOOK_MAC.md`.

All of these are listed in `PHYSICAL_ACCEPTANCE_CHECKLIST.md` (Home before Jan 4 / School rehearsal Jan 4 / Mandatory before Jan 5).

## Deferred (optional cosmetics, per the review)
- H.A.L.L. orientation minimize control.
- The redundant in-page projector buttons on the Dashboard and Morning Setup.

No other redesign was done.
