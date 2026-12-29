# Dungeon 404: the one launch checklist

Launch Package Version 4, December 29, 2026. All times are Indianapolis time. Work from top to bottom. The page number tells you where the exact steps are.

**Version to release:** `e614036bc4b8281ca91621ba7288e48c8c59d66d`
**Approved by the independent engineering review: yes. Allowed to go live: not yet.** Only Kyle's written approvals in part 4 allow that.

## 1. Already done
```text
[x] Independent review of e614036 approved, December 29
[x] Migrations 100, 101 and 102 unchanged; no other migration waiting
[x] Previous approved version afcb4cb kept as the first fallback
```

## 2. At home, Wednesday, December 30 to Friday, January 1
Fictional students only.
```text
[ ] Mac check complete (page 1)
[ ] iPad check complete, Safari crash checks first (page 2)
[ ] VoiceOver and accessibility check complete (page 2)
[ ] Every failure written down and sent to Claude; none left open
```

## 3. At school, on any day you can get in; otherwise Monday morning
```text
[ ] dungeon-404.vercel.app opens on a school iPad on school Wi-Fi, no filter page (page 4)
[ ] It opens on the teacher computer; no pop-up blocker message (page 4)
[ ] Class bell times match the school's real bells (page 5)
[ ] School approval to use Dungeon 404 with real students is recorded
```
The live site is still the old version before the release. These checks only show that the address is reachable.

## 4. Release, Saturday, January 2 or Sunday, January 3, nobody signed in
All in one sitting, following page 9. Fill in each approval on page 10 **before** its step.
```text
[ ] Parts 1 and 2 of this list are complete
[ ] APPROVAL 1 written: look at the live database and make the backup
[ ] Preflight says PREFLIGHT PASSED; the account counts are the ones you expect
[ ] Vault opened; VAULT OK; PREPARE PASSED (encrypted backup, restore test, rehearsal)
[ ] APPROVAL 2 written: migrations 100-102
[ ] LAUNCH MIGRATION APPLIED AND VERIFIED (25 migrations); production-verify has no STOP
[ ] APPROVAL 3 written: deploy e614036
[ ] fast-forward OK, pushed, Vercel says Ready
[ ] Read-only look at the live site; every class says LOCKED
[ ] Backup vault closed
```
**Stop at the first unexpected message.** The old version stays live and nothing is lost.

## 5. Monday, January 4: teacher rehearsal
```text
[ ] Live site with your real teacher account, look only (page 5)
[ ] Projector and privacy, seen from the back row (page 4)
[ ] School Wi-Fi with three iPads and the teacher computer (page 4)
[ ] School iPad check, if it could not be done at home (page 2)
[ ] Practice run with fictional students on the Mac copy (page 5)
[ ] Paper Bell Work printed
[ ] GO or NO-GO written down
[ ] APPROVAL 4 written: open registration for real students
```

## 6. Tuesday, January 5: students
```text
[ ] Before 9:00: every class LOCKED, lessons confirmed, projector on, paper slips ready
[ ] For each class: open registration, approve students, lock again (page 6)
[ ] First class: note how long sign-in takes (page 4)
[ ] End of day: all classes locked, no request left waiting, problems written down
```

## 7. The rest of the week
```text
[ ] Wednesday, January 6: late-start bells are automatic; look once before 9:40
[ ] Thursday, January 7: register students who were absent
[ ] Friday, January 8: Weekly Bell Work Export for Grade 7 and Grade 8 (page 7)
```

## Until told otherwise
- **Never reorder lessons in the Cookbook while a pacing workbook is being imported**, also not in a second tab. One of the two would be cancelled. Refresh, look, and do it again.
- A crawler name that ends in 69: change it in **Student Management > Crawler name**.
- Sign-in slower than usual: wait, do not tap again. Paper Bell Work after two minutes.

**Miller Bell Work is a separate decision.** Nothing in this list approves, changes or deploys it.
