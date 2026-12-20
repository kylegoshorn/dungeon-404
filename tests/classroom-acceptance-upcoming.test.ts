/** Acceptance items without sufficient automated evidence remain explicitly pending.
 * A TODO is not a passing acceptance scenario. Physical-device and hosted checks are separate gates.
 */
import { test } from 'node:test'

// Upcoming work: no source-pattern assertions that could spuriously pass.
test.todo('IPAD-16: offline check-in protection — pending implementation and behavioral test')
test.todo('IPAD-17: draft visibility after close, countdown boundaries and Broadcast hold — pending behavioral tests')
test.todo('IPAD-15: touch targets, VoiceOver and Reduce Motion — pending implementation and physical iPad')
test.todo('DAY-17 / TCHR-02 / TCHR-08: all-grade lock, retry and editing modal — pending behavioral integration')
test.todo('TCHR-06 / TCHR-10: desk actions and bulk XP — pending behavioral integration')
test.todo('TCHR-12: concurrent undo conflict protection — pending behavioral integration')
test.todo('TCHR-03 / DAY-15: unified cockpit and projector connection — pending integration')

// Device/hosting evidence cannot be replaced by unit tests or source scans.
test.todo('IPAD-01: physical Safari sign-in keyboard and no auto-zoom')
test.todo('IPAD-03 / IPAD-04: physical iPad readability, keyboard and rotation')
test.todo('IPAD-06: real offline/reconnect on a physical iPad')
test.todo('IPAD-10 / IPAD-11 / IPAD-12 / IPAD-13: character, navigation, music and inventory on physical iPad')
test.todo('TCHR-15: teacher school laptop and physical iPad usability')
test.todo('DAY-16 / TCHR-07: hosted schedule changes with verified isolated database')
test.todo('GRAD-08: Canvas export mapping with isolated hosted preview and actual gradebook')
