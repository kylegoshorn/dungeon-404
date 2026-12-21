/** Acceptance items without sufficient automated evidence remain explicitly pending.
 * A TODO is not a passing acceptance scenario. Physical-device and hosted checks are separate gates.
 *
 * January release candidate classification (docs/CLASSROOM_ACCEPTANCE_EVIDENCE.md). Seven earlier TODOs were
 * automation gaps that the integrated branch now covers with behavioral tests and browser runs. They are
 * listed here with their evidence instead of being kept as TODOs. Nothing was weakened, and no source-pattern
 * stand-ins were added:
 *  - IPAD-16  tests/student-ipad-p2.test.ts (failed check-in retry; concurrent taps send once)
 *  - IPAD-17  tests/student-ipad-p2.test.ts (window boundaries; offline draft kept, retry, sign-out clears)
 *             + scripts/qa/student-ipad-browser.mjs
 *  - IPAD-15  touch targets: scripts/qa/student-ipad-browser.mjs and scripts/ascension-e2e.cjs (48 × 48 px);
 *             reduced motion: scripts/qa/prompt-a-interface.mjs (animation stops under prefers-reduced-motion)
 *             and tests/classroom-audio.test.ts. VoiceOver on a physical iPad stays a gate below.
 *  - DAY-17 / TCHR-02 / TCHR-08  tests/morning-confirm.test.ts (confirm all keeps successes and retries only
 *             the failed grade) + tests/schedule-concurrency.test.ts + scripts/qa/morning-setup-browser.mjs
 *  - TCHR-06  lockouts: tests/account-security.test.ts (visible to the class teacher, cleared only with an audited
 *             reason) + scripts/qa/lockout-recovery-browser.mjs (real sign-in form locks one account; teacher clears
 *             it in Sign-in Security; the leading-zero PIN then works)
 *  - TCHR-10  mid-class review: scripts/qa/teach-live-browser.mjs (private desk shows the live answer; check-ins,
 *             technical issue, timing exception, reviewed bulk XP with undo) + tests/bell-attendance.test.ts
 *  - TCHR-12  tests/engine.test.ts (stale-revision undo refusal; concurrent award and guarded undo) +
 *             tests/bell-attendance.test.ts (stale attendance undo) + unified-cockpit-browser.mjs (two tabs)
 *  - TCHR-03 / DAY-15  tests/shared-projector.test.ts + tests/timer-projector.test.ts +
 *             unified-cockpit-browser.mjs (one projector window reused; reconnect state)
 */
import { test } from 'node:test'

// Device/hosting evidence cannot be replaced by unit tests or source scans. These are launch gates
// for the January 4 rehearsal or for separately authorized hosted checks.
test.todo('IPAD-15: VoiceOver and Reduce Motion on a physical iPad')
test.todo('IPAD-01: physical Safari sign-in keyboard and no auto-zoom')
test.todo('IPAD-03 / IPAD-04: physical iPad readability, keyboard and rotation')
test.todo('IPAD-06: real offline/reconnect on a physical iPad')
test.todo('IPAD-10 / IPAD-11 / IPAD-12 / IPAD-13: character, navigation, music and inventory on physical iPad')
test.todo('TCHR-15: teacher school laptop and physical iPad usability')
test.todo('DAY-16 / TCHR-07: hosted schedule changes with verified isolated database')
test.todo('GRAD-08: Canvas export mapping with isolated hosted preview and actual gradebook')
