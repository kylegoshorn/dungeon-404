# Physical Mac disposable encrypted-vault acceptance (historical instructions)

**Superseded for V1.3 by [MAC_CALENDAR_VAULT_ACCEPTANCE_V1_3.md](MAC_CALENDAR_VAULT_ACCEPTANCE_V1_3.md).** Obtain independent review before running the V1.3 ZIP. This previous checkpoint is retained for audit only.

**Fictional acceptance only. Do not enter a hosted connection string, use an existing production backup/vault or deploy anything.** Exact tooling and documentation checkpoints are in CHECKPOINT.txt. The separate Mac evidence-collection tooling checkpoint is 4061240d2e1721abec54b585033e7532e48e77b5.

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

       postgres --version; pg_dump --version; psql --version; node --version; openssl version

   Expected: PostgreSQL 17.x, Node v22.x, OpenSSL 3.x. Engineering used PG17.12. Stop if major differs; stop on a catalog mismatch rather than regenerating expectations.

6. Check this Terminal has no production variables:

       env | cut -d= -f1 | grep -E '^(DATABASE_URL|TEST_DATABASE_URL|D404_TEST_DATABASE_URL|D404_VAULT|D404_VAULT_IMAGE)$' || true

   Expected: no names. If any appear, open a clean Terminal, repeat path setup and check again. Do not print values. The existing production vault can remain mounted; the package never uses it.

7. Install locked dependencies:

       NEXT_TELEMETRY_DISABLED=1 npm ci

   Expected: completes exit 0. Stop on errors; do not edit lockfile, use production credentials or install alternate versions.

8. Run the acceptance script:

       bash scripts/mac-calendar-vault-acceptance.sh

   Expected: environment/checkpoint report; native TLS, transaction/archive cases, historical 22-/25-file fixtures, genuine encrypted-image tests. MAC REHEARSAL SCRIPT COMPLETED appears only if all three suites return exit 0. The script checks the manifest, rejects non-Mac/root/production URL/vault variables, uses loopback and private temporary HOME, creates a new AES-256 APFS disk image and separate genuine unencrypted negative-test image, checks actual attachment/encryption through unchanged helper, exercises actual backup/decryption/restore, receipts and real COMMIT-boundary backend interruptions. It never emulates diskutil/hdiutil.

9. Go to the actual printed evidence directory:

       cd mac-evidence-YYYYMMDD-HHMMSS

   Replace placeholder with the actual name. Then:

       shasum -a 256 -c LOG_SHA256SUMS.txt

   Expected: all logs OK after complete run. If stopped early, retain partial logs even without final checksums. Return whole evidence directory, including failures, to the independent reviewer. The vault-artifacts subdirectory records actual disposable diskutil and filtered hdiutil attachment metadata, fictional receipt JSON/checksums/fingerprints, PREPARED/operation/commit markers and reports, and actual interruption logs before safe cleanup. It excludes passphrases and raw or decrypted archives. Do not infer approval from the final line.

## Created files and cleanup

The script creates a unique private /private/tmp/d404-calendar-upgrade.* folder, new disposable-calendar-vault.dmg, encrypted mount at its own mount subdirectory, isolated native PostgreSQL clusters on loopback or private Unix sockets, fictional quarantine, and private temporary HOME. Actual image attachment and encrypted metadata are checked by the unchanged backup helper. All archive data is fictional. The real vault, real backups and actual quarantine are never opened/scanned. Image passphrase is random and local to the disposable folder.

On normal exit, isolated clusters stop, only the disposable mounts detach and the test folder is removed. Evidence logs remain outside it. If detach fails or a process is interrupted, **do not use broad cleanup, killall, sudo, or delete a mounted directory**. Preserve the temporary path/logs. Ask the reviewer to confirm the exact disposable image/mount and PostgreSQL PID. Only after verification detach the named disposable mount via hdiutil detach "/private/tmp/d404-calendar-upgrade.<exact>/mount"; expected exit 0. Stop on failure. Remove only the verified detached disposable folder after review. Never erase, repair, eject or alter the production image.

## Stop conditions

- Unexpected non-loopback connection, hosted password prompt, hash mismatch, inherited production variables, port conflict, encryption/attachment failure.
- Failed test, checksum mismatch, partial receipt, unknown commit state, unrecognized catalog/owner/ACL, fingerprint change, unexpected plaintext outside designated disposable test space, inactive staff or cleanup failure.
- Never rewrite references, bypass encryption, retry ambiguous commits, or access real DB. Preserve all logs.
- Mac success is evidence for independent acceptance, never production authorization. Stop at handoff.
