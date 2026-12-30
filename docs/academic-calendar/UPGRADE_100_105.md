# Calendar upgrade 100–105 — guarded operational runbook

Original engineering correction checkpoint: 0d0a5926eac38cad87c5f068739962dd9ae40ef8 (recoverable historical checkpoint). Authorized V1.3 catalog-only correction: db3f35a039c75593dacd3b004029eaabffa85205 (feature/calendar-upgrade-tooling). See [V1.3 correction and outstanding gates](V1_3_CATALOG_CANONICALIZATION.md) and [physical Mac V1.3 handoff](MAC_CALENDAR_VAULT_ACCEPTANCE_V1_3.md). Neither checkpoint is production authorization.

**NOT AUTHORIZED FOR PRODUCTION.** Independent acceptance of the corrected tool, genuine disposable Mac encrypted-volume rehearsal, application acceptance outstanding from the previous review, physical classroom checks, and Kyle's written production authorization are separate gates. Do not operate on a hosted database from the engineering or acceptance package.

Frozen checkpoints: application b9011bd49ec093499285de340b8465ef245e8b5d; calendar review 22ec72124293f66ebec349985585f2f99075ffed; starting tool e1a02b036ea7a426b1225a532b7efaec8dc8b82e; January fallback e614036bc4b8281ca91621ba7288e48c8c59d66d. No original migration or application runtime change.

## Exact supported states

| Ledger | Pending | Meaning |
|---|---|---|
| 22 files | 100–105 | Converted database before January upgrade |
| 25 files | 103–105 | January fallback already used |
| 28 files | None | Diagnostic or receipt-bound final verification only |

All 28 migration file SHA-256 digests are pinned against original approved bytes. The frozen ledger has no hash column; its names and exact original applied-at values are checked, and the new ledger entries carry the durable operation's commit timestamp. Do not add or rewrite ledger columns merely to make the tool pass.

Catalog references were generated on a freshly initialized isolated PostgreSQL 17 from the original migrations and converted-baseline ledger RLS hardening. They cover public application tables, sequences, columns (types, defaults, nullability, identity/generation, collation, options and grants), owners, effective ACLs including PUBLIC, schema ACL, RLS flags/policies, constraints, indexes, functions/security, rules, triggers, types, extensions, default privileges, namespace-dependent objects, storage, security labels, publications, owner membership and database event triggers. Unknown schemas are refused. Explicitly named managed platform namespaces in the SQL are not treated as application objects; their internals are outside this application comparison. This does not independently validate all Supabase platform security. Only exact internal pg_attver=<digits> column metadata and five explicitly listed equivalent PG dump/restore CHECK expression renderings are normalized. Never regenerate expectations from a live database to excuse drift. An unverified hosted ACL, ownership, schema, role, version, permission or catalog discrepancy must STOP for independent investigation.

## Before any later authorized operation

1. Obtain independent acceptance and written permission. Verify code checkpoint, repository tree and migration digests. Keep the fallback branch frozen.
2. Obtain the correct trusted CA certificate/bundle via the approved administration channel. Set D404_TLS_ROOT_CERT to that file, not an untrusted server certificate. The tool accepts only the approved project direct host or session-pooler hostname/user, port 5432 and database postgres; forces verify-full TLS; refuses alternate routing, duplicate query parameters and weak modes; clears inherited PG connection variables. All source libpq clients use the canonical URI. Private restore clients use isolated local Unix sockets.
3. Verify the genuine encrypted image and private passphrase file; never use an ordinary folder/emulated volume for production. Never alter real quarantine/deletion records.
4. Freeze **every** application writer, scheduled job, service, migration runner and administrative DDL path before prepare and keep maintenance through final verification. The frozen app cannot enforce an external maintenance gate before/after the transaction. The tool adds a per-vault operator lock, application's migration advisory lock and ACCESS EXCLUSIVE locks on the existing public data tables (including ledger), held through checks, DDL and COMMIT; conflicting writers/lock waiters cause refusal. It cannot stop a privileged operator who ignores the maintenance window or writes after COMMIT. Independently verify the actual external write freeze; an acknowledgement is not proof the app is stopped.
5. Do not run ordinary migration, deploy, automatic migration, seed, conversion or destructive rollback during this window.

## Future command sequence (not authorized now)

Only Kyle may separately authorize a future hosted session. Commands prompt for the connection string without displaying it.

| Step | Command | Result |
|---|---|---|
| 1 | bash scripts/hosted-upgrade-calendar.sh production-preflight | Exact catalog, ledger and staff; read-only |
| 2 | ACK_ACCOUNTS="admin=… teacher=… team_teacher=… student=…" bash scripts/hosted-upgrade-calendar.sh production-prepare | Exact counts from preflight; encrypted restore-verified backup and real rehearsal inside image; compare restored/source state |
| 3 | ACK_MAINTENANCE="ALL WRITERS STOPPED" ACK_ACCOUNTS="…" bash scripts/hosted-upgrade-calendar.sh production-migrate | Typed confirmation, receipt recheck, durable operation identity, pre/post hashes, one guarded transaction |
| 4 | ACK_MAINTENANCE="ALL WRITERS STOPPED" ACK_ACCOUNTS="…" bash scripts/hosted-upgrade-calendar.sh production-verify | Exact receipt, archive checksum, committed operation ledger, identity, catalog, fingerprints and active staff |
| 5 | bash scripts/hosted-upgrade-calendar.sh rollback-check | Read-only state recognition, not rollback permission |

Use production-diagnostic for an **unbound diagnostic**, never final verification. Final verification without real preparation and committed receipt is refused. Confirm operation UUID and pre/post SHA-256; retain run/report, operation journal, receipt, encrypted archive, and checksum. Final exact verification is valid only before subsequent application writes. No deployment is performed.

## Disconnection / stale receipt

- A refused confirmation means no attempt. Once a transaction was attempted, a transport or command error means outcome **UNKNOWN**, never assume rollback from missing COMMIT acknowledgement.
- Keep maintenance active. Run ACK_MAINTENANCE="ALL WRITERS STOPPED" bash scripts/hosted-upgrade-calendar.sh production-reconcile with the same target/vault. It takes the same migration advisory lock without DDL, refuses if the previous operation is still active, and compares exact original and operation-bound post state.
- COMMITTED: do not reapply; verify the receipt-bound state.
- NOT_COMMITTED: exact original state only. New prepare, receipt, rehearsal and confirmed operation required. No blind retry.
- UNKNOWN, expired/damaged receipt, or unexpected state: preserve evidence/archive; no migration, fallback, cleanup or restore. Obtain independent forward-recovery direction.
- If a process was forcibly killed holding .calendar-operation-lock, leave it in place until independent verification of the exact PID/process (including children), database locks, genuine mounted image, and no live operation. Only then may an authorized reviewer remove stale lock metadata (not the run/receipt) and reconcile. Never remove a live lock.
- Snapshots retain aggregate counts, catalog, per-table hashes and operation fingerprints, not individual row values. Keep them private inside the image.

## Fallback decision procedure (P1-F1)

| State | Permitted next action after separate authorization |
|---|---|
| Original 22 files | No calendar migrations for fallback launch; independently approved January procedure only |
| Approved 25-file January schema | Frozen fallback on its approved schema after its own gates |
| 28 files; all seven candidate tables empty, including history | Empty-table observation, NOT permission. Freeze writes and obtain independent state/fingerprint/rollback acceptance |
| 28 files; any override, school year/quarter, pacing change, makeup, closure or closure-row record exists (including removed/history/approved roster/times), or unknown state | **Do not deploy or operate the frozen fallback.** Freeze writes; preserve archive rows, approved times, prepared Bell Work, roster and XP. Recover forward under exact candidate or separately approved correction |

Do not delete records to manufacture SAFE, run destructive schema rollback, or restore an old backup to solve an application issue. Original rollback SQL is unchanged and tested only on fictional copies; a future destructive decision requires independent evidence and authorization. Original populated closure probe showed the older app could save standard-day changes without restoring archive/approved roster; this was reproduced. Frozen fallback was not edited.

## Handoff

Native tests: bash scripts/rehearse-hosted-upgrade-calendar.sh --native-only, bash scripts/rehearse-calendar-operational-core.sh and bash scripts/rehearse-calendar-tls.sh. See correction report and original-case matrix for actual results. Never use the legacy Linux vault emulation for acceptance. Use the separate Mac ZIP and its START_HERE.md. It creates a genuine disposable image, private HOME, fictional data and isolated PG17, refuses inherited DB/vault variables, and never uses the real backup vault. The genuine receipt/prepare/migrate/reconcile/verify path remains **NOT EXECUTED in engineering** and release-blocking until independently completed.
