# Calendar operational engineering corrections — December 29, 2026

Corrected tooling: 0d0a5926eac38cad87c5f068739962dd9ae40ef8. Branch feature/calendar-upgrade-tooling. Starting tooling e1a02b036ea7a426b1225a532b7efaec8dc8b82e. Independent review and final operational authorization are NOT performed by this engineering session.
Tested tooling tree: 5ba06532a21768d54f870366de4bc87c43ddde87 (local test commit 81cee6d082b92e452b5bf277bb4566eb9441b958; authenticated GitHub commit has identical tree).

## Findings individually

| Finding | Engineering correction | Actual verification / remaining gate |
|---|---|---|
| P1-OP1 exact schema | Checked-in PG17 reference catalog for 22/25/28, full migration byte hashes, exact ledger names/applied timestamps, object definitions, owners, ACLs including PUBLIC, sequences, RLS, policies and security; exact transaction pre/post state assertions. | Real native drift negatives: disabled ledger RLS, rogue SECURITY DEFINER function, missing unique index, wrong type/default, owner, table/sequence PUBLIC grant, policy, unknown schema, owner membership and extra table. Original false accepts reproduced separately. Real hosted managed catalog not inspected; unexpected objects or permissions STOP. |
| P1-OP2 final verify bypass | Separate unbound diagnostic; final requires genuine vault, bound prepared receipt, encrypted archive/SHA, exact target/DB incarnation, accurate archived table/row counts, current receipt age, durable operation and matching committed ledger/post fingerprint and active staff. | Native missing-vault/receipt refusal, inactive staff diagnostic refusal, exact post state and different-operation identity refusal. Actual valid-vault positive and final staff refusal using authentic committed receipt remain Mac tests. |
| P1-OP3 TLS enforcement | Strict URL parse/project endpoint, explicit trusted CA, verify-full only hosted; alternate routing/duplicates refused, inherited PG connection vars cleared; calendar transaction uses native psql, so no unchecked Node DB runner; source backup uses same URI. | Real PG17 TLS: trusted chain/hostname, native psql/pg_dump/pg_restore; all three refuse wrong host and unrelated CA; expired certificate refusal. Five weak modes refused without hosted connection. Original independent TLS fail-opens retained in evidence. No hosted TLS attempted. |
| P1-OP4 atomic coordination | Per-vault operator lock, durable fsync'd operation UUID and timestamp with pre/post digests; receipt check after typed confirmation; one native transaction holds migration advisory lock and all existing table locks, verifies exact pre and post before COMMIT; lock waiters fail. Read-only reconciliation takes same advisory lock, recognizes exact original or exact committed operation; ambiguous outcome never blindly retries/restores. | Real backend termination before/after COMMIT on native transaction emitter, stale data and ledger timestamps, competing operator, live writer, in-progress reconciliation refusal, distinct operation identity, from 22 and used 25. External maintenance gate must be independently established; cannot enforce against a privileged actor who ignores it or writes after COMMIT. Authentic full-wrapper vault interruptions planned on Mac, not yet executed. |
| P1-F1 populated fallback | State-aware rollback-check refuses calendar-specific populated tables including archives/history and explicitly forbids blind fallback operation. Empty tables are observation, not release authorization. Updated forward-recovery decision procedure. | Actual frozen candidate/fallback closure failure repeated on isolated native PG, preserving one approved-time archive and demonstrating no restored roster. Native historical populated closure/override checks refuse rollback and original rollback SQL rejects data loss; historical rows preserved. Frozen app code unchanged. |

## Actual engineering execution

- Native historical fixture: 71 passed, 0 failed, 0 skipped; 69 of original 127 executed and passed (58 original cases NOT EXECUTED — ENVIRONMENTAL LIMITATION; two additional no-vault/no-receipt guards passed). Original case-by-case CSV is authoritative. Old automatic-retry expectation is replaced by explicit reconciliation/new prepare; it is not relabeled as passed.
- Native corrected core: 35 passed, 0 failed, 0 skipped. This includes real archive encryption/decryption/hash and restore; this is **not** genuine mounted encrypted-vault verification. Eight original e1a02b0 false accepts reproduced (exit 0); these are historical defects, not passes of corrected logic.
- Native TLS: 25 passed, 0 failed, 0 skipped. Actual loopback TLS only. Original independent TLS log retained.
- Original populated fallback diagnostic rerun: demonstrates the original defect, not a passing application test.
- Native PG17.12, existing Node 24.24.0 in engineering; physical Mac package requires Node 22 per repository engines. This major-version difference must be covered on Mac.
- Catalog generation verifies all migration digests; fresh reference data only, no hosted inspection. SHA output/logs retained.
- Exact original operational rehearsal was split by capability. 58 original cases remain not executed; full physical Mac workflow and independent review required. No claim of final acceptance.

The historical tests include actual 22-file production-shaped fixture converted with approved historical Git code and 25-file state with real fictional calendar use, all original migration/rollback operations only on disposable local PG. Some checks overlap the native core; do not add counts to assert a larger unique suite.

## Scope preservation and limitations

No hosted DB access, production credentials, backups, migrations, deployments, registrations, image/artwork/achievement/Ascension development, frozen app changes or original migration changes. No merging. All work on the authorized branch only. Genuine Mac mounted encrypted-volume, actual receipt workflow and complete physical classroom/production acceptance are release-blocking. The earlier independent review's incomplete full application regression/lock matrix etc. are not closed by this narrow correction. No independently approved release status.

See UPGRADE_100_105.md, MAC_CALENDAR_VAULT_ACCEPTANCE.md, CALENDAR_ORIGINAL_127_CASES.csv and delivered review evidence. STOP here for independent review.
