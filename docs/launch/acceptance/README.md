# Independent approval of the January classroom version

**Approved December 29, 2026: `e614036bc4b8281ca91621ba7288e48c8c59d66d`, frozen.** This is an engineering approval. **Kyle has not authorized the release.**

| | |
|---|---|
| Correction inside it | `93d48b11f73b0fc5d82ba392546bbdd0898a31ad` |
| Previous frozen version, kept unchanged | `afcb4cb5ff0452150713435bc4cc258a86dcef60` |
| Reviewed package, SHA-256 | `de645fb3d5f400765bcc0c94f75755e1b185e8b56c00b6bb1a42f7f8d56a9843` |
| Evidence, 46 files, unchanged | `Dungeon_404_e614036_Independent_January_Lock_Acceptance_Evidence.zip` |
| Evidence, SHA-256 | `e397f7ffef28c95126062b0dca376ed1ba66ed7bed3ce9ae322179b394ab9885` |

## The reviewers' results
| Check | Result |
|---|---|
| Files of the package | 1,914 of 1,914 match |
| Original deadlock probe | 30 of 30 without deadlock |
| Collision matrix | 240 of 240 without deadlock |
| Extra lesson-lock check | 80 of 80, on the second run. The first run failed because the check itself was too strict; the application was not changed |
| Eight tabs for 40 seconds | 1,909 operations, 0 deadlocks |
| Related tests on PostgreSQL 17.12, Node 22.24.0 | 620 of 620 |
| Types, lint, build | Passed |
| Changes outside the authorized correction | None |

The full classroom rehearsal was not repeated, because one application file changed. Real Mac, iPad, VoiceOver, projector and school Wi‑Fi were **not** tested.

## Open findings
None that block. Three small ones (P3) stay as they are until Kyle decides otherwise:

| Finding | Until then |
|---|---|
| Importing a pacing workbook and saving a permanent lesson order in the same instant: one is cancelled | Never do both at once |
| A suggested crawler name can end in 69 | Change it in Student Management |
| Sign-in time varies | Measure on school Wi‑Fi (page 4) |

## Migrations, checked again December 29
Identical in `afcb4cb`, in `e614036`, in the release script and in the reviewers' evidence. No other migration is waiting or authorized.

| File | SHA-256 |
|---|---|
| `100_student_registration.sql` | `9f6c7ae7ddf6e47dabb31bbe1be7a110f4993b4877771707ada639932b3c80ac` |
| `101_academic_calendar.sql` | `b9e8b8bd27cbd28c10ba6e42a2af7740e115a035317c098ea02c5c3c9338a3ed` |
| `102_cookbook.sql` | `14ae44f0e40f4bea669b9f9ac1aabb61e3c5385defbd0563ab5788e496c45db5` |

## Separate work, not in January
- **Stage B** (`35d7549`) is rejected: 6 deadlocks in 48 tries. It needs the complete correction from this version.
- **Stage A** (`ec74b73`) is not approved. Open there: a day set to Off after Bell Work was prepared, and makeup for a single class.
