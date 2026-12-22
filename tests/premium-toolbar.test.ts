// Premium Experience: teacher toolbar groups and the display-link state shown in the projector control.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { displayLink, DISPLAY_STALE_MS, DISPLAY_LINK_LABEL } from '../src/lib/classroom/shared-projector.ts'
import { cockpitToolbar } from '../src/components/navigation/groups.ts'

test('display link: a recent heartbeat is live; otherwise the window state decides, never a guess', () => {
  const now = 1_000_000
  assert.equal(displayLink(now - 500, now, 'unknown'), 'live')
  assert.equal(displayLink(now - DISPLAY_STALE_MS + 1, now, 'closed'), 'live') // a live heartbeat wins over a stale reference
  assert.equal(displayLink(now - DISPLAY_STALE_MS, now, 'open'), 'none') // an open reference without a heartbeat is not "live"
  assert.equal(displayLink(null, now, 'blocked'), 'blocked')
  assert.equal(displayLink(null, now, 'closed'), 'closed')
  assert.equal(displayLink(null, now, 'unknown'), 'none')
  assert.equal(displayLink(now + 60_000, now, 'unknown'), 'none') // a heartbeat from the future (clock change) is ignored
  assert.equal(displayLink(Number.NaN, now, 'unknown'), 'none')
  assert.equal(DISPLAY_LINK_LABEL.live, 'Display live')
})

test('toolbar: workspace links on the left, projector control on the right, every channel kept', () => {
  assert.deepEqual(cockpitToolbar.map(([label]) => label), ['Morning Setup', 'Teach Live', 'CFU', 'Broadcast', 'Timer'])
  const shell = readFileSync(new URL('../src/components/navigation/shell.tsx', import.meta.url), 'utf8')
  const left = shell.indexOf('className="tb-left"'), right = shell.indexOf('className="tb-right"')
  assert.ok(left > 0 && right > left, 'left group precedes the right group')
  assert.ok(shell.indexOf('aria-label="Daily tools"') > left && shell.indexOf('aria-label="Daily tools"') < right, 'workspace links are in the left group')
  assert.ok(shell.indexOf('<ProjectorRemote') > right, 'projector control is in the right group')
  const remote = readFileSync(new URL('../src/components/navigation/projector-remote.tsx', import.meta.url), 'utf8')
  for (const id of ['6th', '7th', '8th', 'cfu', 'music', 'east-time', 'timer']) assert.match(remote, new RegExp(`\\['${id}',`), id)
  for (const control of ['Open Display', 'Reconnect', 'Full screen', 'Display settings', 'Preview']) assert.ok(remote.includes(control), control)
})
