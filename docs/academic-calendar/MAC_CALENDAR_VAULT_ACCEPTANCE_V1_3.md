# Physical Mac disposable encrypted-vault acceptance

**Fictional acceptance only. Do not enter a hosted connection string, use an existing production backup/vault or deploy anything.** V1.3 corrects the authorized catalog canonicalization defect while preserving exact references and the unchanged production vault gate. Exact tooling and documentation checkpoints are in CHECKPOINT.txt. See V1_3_ENGINEERING_REPORT.md, V1_2_DUAL_ENCRYPTION_AND_GATE.md (historical procedure retained), and V1_3_ORIGINAL_127_CASES.csv. Extract to a fresh folder, never over V1.2. **Do not execute before independent package review.**

**Before restarting:** V1.2 cleanup was independently verified from the genuine evidence: PostgreSQL stopped, image detached, temporary directory removed. As an additional read-only current-state confirmation after setting PATH (step 4), run:

       /bin/bash scripts/check-v1-2-disposable-cleanup.sh

Expected: directory absent, no matching disposable image attachment, no matching disposable filesystem mount. If the path or anything relevant remains, STOP and send output to the independent reviewer. This is only current-state verification, not proof of historical cleanup. Do not force-detach, stop arbitrary processes, or remove files.

## One command at a time

1. Extract the ZIP to a unique new folder (e.g. Downloads). Open Terminal, type cd followed by a space and drag the extracted folder into Terminal, then Return. Run:

       pwd

   Expected: extracted test directory, NOT the production checkout, vault or backup directory.

2. Verify the ZIP SHA-256 against the separately delivered checksum with shasum -a 256 and the downloaded ZIP path. Then verify the extracted manifest:

       shasum -a 256 -c MAC_MANIFEST.sha256

   Expected: all entries say OK. Stop on any mismatch or missing file.

3. Check prerequisites:

       brew --version

   Expected: Homebrew version. If missing, use official Homebrew instructions or ask for help. If packages are missing:

       brew install postgresql@17 node@22 openssl@3

   Expected: installs required packages or reports already installed. Do not start an existing PostgreSQL service.

4. Use these versions only in this Terminal session:

       export PATH="$(brew --prefix postgresql@17)/bin:$(brew --prefix node@22)/bin:$(brew --prefix openssl@3)/bin:$PATH"

   Expected: no output.

5. Verify versions:

       postgres --version; pg_dump --version; pg_restore --version; psql --version; pg_ctl --version; initdb --version; node --version; openssl version

   Expected: all six PostgreSQL tools report 17.x (the optional `(Homebrew)` suffix is accepted), Node v22.x, OpenSSL 3.x. Engineering used native Linux PG17.12 and Node24; the physical package strictly requires Node22. Check installed non-C UTF8 locale with `locale -a | grep -i "en_US"`; expect en_US.UTF-8 or en_US.utf8. Stop if absent; the non-C native regression is mandatory. These are output lines, not commands to paste back into Terminal. Stop if any major differs; stop on a catalog mismatch rather than regenerating expectations.

6. Check this Terminal has no production variables:

       env | cut -d= -f1 | grep -E '^(DATABASE_URL|TEST_DATABASE_URL|D404_TEST_DATABASE_URL|D404_VAULT|D404_VAULT_IMAGE)$' || true

   Expected: no names. If any appear, open a clean Terminal, repeat path setup and check again. Do not print values. The existing production vault can remain mounted; the package never uses it.

7. Install locked dependencies:

       NEXT_TELEMETRY_DISABLED=1 npm ci

   Expected: completes exit 0. Stop on errors; do not edit lockfile, use production credentials or install alternate versions.

8. Run the acceptance script:

       /bin/bash scripts/mac-calendar-vault-acceptance.sh

   Expected: environment/checkpoint report; version-parser fixture tests (84 passed, 0 failed), original compatibility fixtures (49 passed, 0 failed), new stage-ledger and long-output regression fixtures, native TLS, transaction/archive cases, native C/non-C catalog regressions (all unchanged 22/25/28 references; original non-C query refusal is an expected reproduction, not a failure of the new verifier), historical 22-/25-/28-file diagnostics, genuine dual-layer encrypted-image tests. MAC REHEARSAL SCRIPT COMPLETED appears only if all required stages and cleanup succeed and evidence checksums verify. The script checks the manifest, rejects non-Mac/root/production URL/vault variables, uses loopback and private temporary HOME, creates a new AES-256 APFS disk image. After read-only tests it verifies the expected image-only refusal, encrypts only the newly verified APFS volume through native diskutil, independently verifies both encryption layers plus the APFS passphrase and requires the unchanged production backup helper to accept. Only then can it execute backup/decryption/restore, receipts, a separate genuine unencrypted negative-test image and real COMMIT-boundary backend interruptions. If the new dual-encryption procedure or the unchanged gate refuses, it stops before any backup. V1.2 stopped before the inner APFS procedure; V1.3 has not yet been executed on the physical Mac. There are 58 original vault-dependent cases outstanding. Case 51 is a Linux-only gate rejection, verified in engineering; all other 126 original cases must execute and pass on the Mac. It never emulates diskutil/hdiutil.

9. Go to the actual printed evidence directory:

       cd mac-evidence-YYYYMMDD-HHMMSS

   Replace placeholder with the actual name. Then:

       shasum -a 256 -c LOG_SHA256SUMS.txt

   Expected: all logs OK even after a catchable failed suite or interrupt. Read SUITE_STATUS.tsv, RUN_STATUS.txt, CLEANUP_STATUS.txt, vault-artifacts/VAULT_STAGE_STATUS.tsv, ORIGINAL_127_CASE_STATUS.tsv and CASE_EVENTS.tsv. Stage statuses: NOT_REACHED = no evidence execution began; FAILED = started but completion not established or verified failure; COMPLETED = required evidence collected. The initial encrypted-image metadata is captured immediately on attach, not overwritten by later metadata. Preserve all stage-specific exit files, actual native metadata, and catalog-base22-22.json, catalog-prod-22.json, catalog-january-25.json and catalog-already-28.json. If LOG_SHA256SUMS.txt is absent, CHECKSUM_FAILED.txt is present, or any checksums fail, preserve all partial logs and do not infer success. Uncatchable interruption, power loss, disk-full or inability to write evidence can prevent finalization. Return whole evidence directory, including failures, to the independent reviewer. Do not upload the private temporary database/image directory or passphrase files. The vault-artifacts subdirectory records actual disposable diskutil and filtered hdiutil attachment metadata, fictional receipt JSON/checksums/fingerprints, PREPARED/operation/commit markers and reports, and actual interruption logs before safe cleanup. It excludes passphrases and raw or decrypted archives. Do not infer approval from the final line.

## Created files and cleanup

The script creates a unique private /private/tmp/d404-calendar-upgrade.* folder, new disposable-calendar-vault.dmg, encrypted mount at its own mount subdirectory, isolated native PostgreSQL clusters on loopback or private Unix sockets, fictional quarantine, and private temporary HOME. The native script independently checks encrypted-image and encrypted-volume metadata, then the unchanged backup helper must affirmatively pass. Separate random image, APFS and archive passphrases are confined to disposable space and are never evidence files. All archive data is fictional. The real vault, real backups and actual quarantine are never opened/scanned. Image passphrase is random and local to the disposable folder.

On catchable exit, the rehearsal attempts verified cluster stops, exact image/mount detach verification and removal only after cleanup is established. It logs each outcome. Unresolved cleanup preserves the path. Never upload the temporary directory or either passphrase; return only the evidence directory. Evidence logs remain outside it. If detach fails or a process is interrupted, **do not use broad cleanup, killall, sudo, or delete a mounted directory**. Preserve the temporary path/logs. Ask the reviewer to confirm the exact disposable image/mount and PostgreSQL PID. Only after verification detach the named disposable mount via hdiutil detach "/private/tmp/d404-calendar-upgrade.<exact>/mount"; expected exit 0. Stop on failure. Remove only the verified detached disposable folder after review. Never erase, repair, eject or alter the production image.

## Stop conditions

- Unexpected non-loopback connection, hosted password prompt, hash mismatch, inherited production variables, port conflict, encryption/attachment failure.
- Failed test, checksum mismatch, partial receipt, unknown commit state, unrecognized catalog/owner/ACL, fingerprint change, unexpected plaintext outside designated disposable test space, inactive staff or cleanup failure.
- Never rewrite references, bypass encryption, retry ambiguous commits, or access real DB. Preserve all logs.
- Mac success is evidence for independent acceptance, never production authorization. Stop at handoff.
