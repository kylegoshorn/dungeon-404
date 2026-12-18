import assert from 'node:assert/strict'
import test from 'node:test'
import { DEMO_DATES, DEMO_MEMBERS, demoDay, demoHistory, filterDemoReports } from '../src/lib/east-time/demo-data.ts'

test('demonstration has 24 fictional students, 20 reports and four missing on the initial date',()=>{
  const d=demoDay(DEMO_DATES[0])
  assert.equal(d.enrolled,24)
  assert.equal(d.submitted,20)
  assert.equal(d.missing.length,4)
  assert.equal(new Set(DEMO_MEMBERS.map(m=>m.user_id)).size,24)
  for (const date of DEMO_DATES) {
    const day=demoDay(date)
    assert.equal(day.reports.length+day.missing.length,24)
    assert.ok(day.reports.every(r=>r.id.startsWith(date) && r.user_id.startsWith('sample-')))
    assert.ok(day.reports.every(r=>r.assignments && r.accomplishments && r.remaining))
    assert.ok(day.missing.every(m=>!day.reports.some(r=>r.user_id===m.user_id)))
  }
})
test('fictional reports can be filtered by student, subject and progress',()=>{
  const {reports}=demoDay(DEMO_DATES[0])
  assert.equal(filterDemoReports(reports,' Amira ').length,1)
  assert.ok(filterDemoReports(reports,'','Math').every(r=>r.subjects.includes('Math')))
  assert.equal(filterDemoReports(reports,'','Science','Attempted my work but got stuck').length,1)
  assert.deepEqual(filterDemoReports(reports,'nonexistent'),[])
})
test('history covers sample dates only and includes a student missing a current report',()=>{
  assert.equal(demoHistory('sample-2').length,3)
  assert.ok(demoHistory('sample-22').some(r=>r.report_date!==DEMO_DATES[0]))
  assert.deepEqual(demoHistory('real-user-id'),[])
})
