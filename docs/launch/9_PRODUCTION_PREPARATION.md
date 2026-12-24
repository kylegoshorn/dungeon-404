# Before the release: fresh preparation

**Not authorized yet.** Claude has done none of this on the live database or Vercel.

The full instructions are in `docs/premium-experience/LAUNCH_RUNBOOK_MAC.md`. This version adds **no migration**: 100, 101 and 102 are still the only ones waiting, with the same fingerprints.

## Everything has to be fresh
| Must be repeated | Why |
|---|---|
| Read-only check of the live database | Accounts or data may have changed |
| Encrypted backup and restore test | It is valid for 24 hours, and only for the exact commit it was made from |
| Any preparation made for `b8ba79e`, `b6bdb15`, `96b1a1a` or `7319cb1` | It does not count for another commit |

```text
[ ] 1. Gemini approved the exact commit. Write it here: ______________________________
[ ] 2. Mac, iPad and artwork checks are done
[ ] 3. A quiet time: suggested Saturday, January 2 or Sunday, January 3. Nobody signed in
[ ] 4. New Terminal window, exact commit checked out, git status shows nothing
[ ] 5. Read-only check: PREFLIGHT PASSED, and the account counts are what you expect
[ ] 6. Backup vault opens and says VAULT OK
[ ] 7. Backup and restore test: PREPARE PASSED
[ ] 8. Written approval for the migration
[ ] 9. Migration applied and verified: 25 migrations
[ ] 10. Written approval for the deployment
[ ] 11. Deployed; Vercel says Ready; read-only look at the live site
[ ] 12. Every class says LOCKED; vault closed
```
Stop at the first ✘ or `STOP:` and send Claude that message. Never paste a database address or password into the chat.

Miller Bell Work has its own preparation. Do not do both in one Terminal window.
