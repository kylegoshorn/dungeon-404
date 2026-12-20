// Isolated fictional records. Set TEST_DATABASE_URL to a throwaway local PostgreSQL server for independent connections.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {defaultSchedule,sessionWindow} from '../src/lib/bell-work/schedule.ts'
import {saveSchedule} from '../src/lib/bell-work/server.ts'
import {classSchedule,setSchoolDay} from '../src/lib/bell-work/school-day.ts'
import {withDayKind} from '../src/lib/bell-work/school-day-model.ts'
import type {SessionUser} from '../src/lib/auth.ts'

test('full schedule saves reject stale tabs and concurrent writers without losing changes',async()=>{
 const db=await freshDb()
 try{
  const [c]=await db.query("select * from classrooms where campaign_grade='8th' and period='1'")
  const teacher={id:c.teacher_id,role:'teacher'} as SessionUser
  const initial=defaultSchedule('8th','1')!
  const newer=withDayKind(initial,'2027-01-06','delay')
  const stale=withDayKind(initial,'2027-01-07','delay')
  await db.tx(q=>saveSchedule(q,teacher,c.id,newer,initial))
  await assert.rejects(()=>db.tx(q=>saveSchedule(q,teacher,c.id,newer,initial)),/updated in another tab/,'a repeated request must not overwrite subsequent state')
  await assert.rejects(()=>db.tx(q=>saveSchedule(q,teacher,c.id,stale,initial)),/updated in another tab/)
  assert.deepEqual(await classSchedule(db,c as never),newer)
  const a=withDayKind(newer,'2027-01-08','none'),b=withDayKind(newer,'2027-01-11','delay')
  const results=await Promise.allSettled([db.tx(q=>saveSchedule(q,teacher,c.id,a,newer)),db.tx(q=>saveSchedule(q,teacher,c.id,b,newer))])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(results.filter(r=>r.status==='rejected').length,1)
  const winner=results[0].status==='fulfilled'?a:b
  const actual=await classSchedule(db,c as never)
  assert.deepEqual(actual,winner)
  await assert.rejects(()=>db.tx(q=>setSchoolDay(q,teacher,[c.id],'2027-01-12','none',[{id:c.id,config:newer}])),/updated in another tab/)
  assert.deepEqual(await classSchedule(db,c as never),winner)
  await db.tx(q=>setSchoolDay(q,teacher,[c.id],'2027-01-12','none',[{id:c.id,config:winner}]))
  const closed=await classSchedule(db,c as never)
  await assert.rejects(()=>db.tx(q=>saveSchedule(q,teacher,c.id,winner,winner)),/updated in another tab/,'a stale full save cannot undo a closure')
  await assert.rejects(()=>db.tx(q=>setSchoolDay(q,teacher,[c.id],'2027-01-12','automatic',[{id:c.id,config:winner}])),/updated in another tab/,'a stale tab cannot restore a closed day')
  assert.deepEqual(await classSchedule(db,c as never),closed)
  const full=withDayKind(closed!,'2027-01-13','delay')
  const raced=await Promise.allSettled([
   db.tx(q=>saveSchedule(q,teacher,c.id,full,closed)),
   db.tx(q=>setSchoolDay(q,teacher,[c.id],'2027-01-14','none',[{id:c.id,config:closed}]))
  ])
  assert.equal(raced.filter(r=>r.status==='fulfilled').length,1,'only one concurrent update may commit')
  assert.equal(raced.filter(r=>r.status==='rejected').length,1)
  assert.deepEqual(await classSchedule(db,c as never),raced[0].status==='fulfilled'?full:withDayKind(closed!,'2027-01-14','none'))
  assert.equal(sessionWindow(actual,'2027-01-06').deadline.toISOString(),'2027-01-06T15:43:00.000Z')
  const [other]=await db.query("insert into app_users(role,username,display_name,password_hash,is_demo) values ('teacher','fictional_schedule_other','Other','x',true) returning id")
  await assert.rejects(()=>db.tx(q=>saveSchedule(q,{id:other.id,role:'teacher'} as SessionUser,c.id,initial,closed)))
  assert.deepEqual(await classSchedule(db,c as never),raced[0].status==='fulfilled'?full:withDayKind(closed!,'2027-01-14','none'))
 }finally{await db.close()}
})
