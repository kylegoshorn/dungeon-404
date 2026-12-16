import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolveActivity,savedOverride,availablePrompts,type Published} from '../src/lib/east-time/display-model.ts'

test('East Time automatic activities follow weekdays',()=>{
  assert.deepEqual(['14','15','16','17','18'].map(d=>resolveActivity('2026-12-'+d,true)),['ela','math','ela','math','friday'])
})
test('a teacher can override the activity without changing other days',()=>{
  assert.equal(resolveActivity('2026-12-16',true,'math'),'math')
  assert.equal(resolveActivity('2026-12-17',true,'ela'),'ela')
  assert.equal(resolveActivity('2026-12-14',true,'friday'),'friday')
  assert.equal(resolveActivity('2026-12-16',true,'announcements'),'announcements')
  assert.equal(resolveActivity('2026-12-17',true),'math')
})
test('no student activities are scheduled on noninstructional days',()=>{
  assert.equal(resolveActivity('2026-12-16',false),null)
  assert.equal(resolveActivity('2026-12-16',false,'math'),null)
  assert.equal(resolveActivity('2026-12-16',false,'announcements'),'announcements')
})
test('saved overrides are per date; old snapshots remain automatic',()=>{
  const day:Published={date:'2026-12-16',slides:'',kind:'math',activityOverride:'math'}
  assert.equal(savedOverride(day),'math')
  assert.equal(savedOverride(undefined),'auto')
  assert.equal(savedOverride({date:day.date,slides:'',kind:'ela'}),'auto')
  assert.equal(availablePrompts({[day.date]:day},'2026-12-17').length,72)
})
