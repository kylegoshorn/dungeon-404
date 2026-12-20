import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {currentPeriod} from '../src/lib/classroom/current-period.ts'
import {defaultSchedule} from '../src/lib/bell-work/schedule.ts'
import {withDayKind} from '../src/lib/bell-work/school-day-model.ts'

test('current classroom follows Indiana schedule and avoids closures or ambiguous overlap',async()=>{
 const db=await freshDb();try{
  const [c]=await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  assert.equal((await currentPeriod(db,[c],new Date('2027-01-05T14:20:00Z')))?.id,c.id)
  assert.equal(await currentPeriod(db,[c],new Date('2027-01-05T13:00:00Z')),null)
  const schedule=withDayKind(defaultSchedule('8th','1')!,'2027-01-05','none')
  await db.query('insert into classroom_schedules(classroom_id,config,updated_by) values($1,$2::jsonb,$3)',[c.id,JSON.stringify(schedule),c.teacher_id])
  assert.equal(await currentPeriod(db,[c],new Date('2027-01-05T14:20:00Z')),null)
 }finally{await db.close()}
})
