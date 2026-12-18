import test from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_DATES, DEMO_MEMBERS, demoDay } from '../src/lib/east-time/demo-data.ts'
import { studentStatus } from '../src/lib/east-time/report-status.ts'

test('class overview keeps all 24 students, visually distinguishes four missing and three submitted concerns',()=>{
  const d=demoDay(DEMO_DATES[0])
  const statuses=DEMO_MEMBERS.map(m=>studentStatus(d.reports.find(r=>r.user_id===m.user_id)))
  assert.equal(statuses.length,24)
  assert.equal(statuses.filter(s=>s==='missing').length,4)
  assert.equal(statuses.filter(s=>s==='help').length,2)
  assert.equal(statuses.filter(s=>s==='incomplete').length,1)
  assert.ok(statuses.includes('finished'))
  assert.ok(statuses.includes('progress'))
})
test('received assistance is not automatically flagged and caught-up is complete',()=>{
  const d=demoDay(DEMO_DATES[0])
  const received=d.reports.find(r=>r.first_name==='Gia')
  const caught=d.reports.find(r=>r.first_name==='Felix')
  assert.equal(studentStatus(received),'finished')
  assert.equal(studentStatus(caught),'finished')
  assert.equal(studentStatus(undefined),'missing')
})
