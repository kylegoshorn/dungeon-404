import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freshDb} from './helpers.ts'
import {setClassroomQuiet,classroomQuiet,presentationReady} from '../src/lib/classroom-presentation.ts'
import {staffClassrooms} from '../src/lib/access.ts'
import type {SessionUser} from '../src/lib/auth.ts'
test('classroom presentation: teacher isolation, student denial, defaults, toggle and audit',async()=>{
 const db=await freshDb()
 try {
 const [c]=await db.query('select * from classrooms order by name limit 1')
 const teacher={id:c.teacher_id,role:'teacher'} as SessionUser
 const [other]=await db.query("insert into app_users(role,username,display_name) values('teacher','quiet-other','Other') returning id")
 const unauthorized={id:other.id,role:'teacher'} as SessionUser
 assert.equal(await presentationReady(db),true)
 assert.equal(await classroomQuiet(db,c.id),false)
 assert.equal((await staffClassrooms(db,unauthorized)).length,0)
 await assert.rejects(()=>setClassroomQuiet(db,unauthorized,c.id,true))
 await assert.rejects(()=>setClassroomQuiet(db,{...teacher,role:'student'},c.id,true))
 await db.tx(q=>setClassroomQuiet(q,teacher,c.id,true))
 assert.equal(await classroomQuiet(db,c.id),true)
 const [second]=await db.query('select id from classrooms where id<>$1 limit 1',[c.id])
 assert.equal(await classroomQuiet(db,second.id),false)
 await db.tx(q=>setClassroomQuiet(q,teacher,c.id,false))
 assert.equal(await classroomQuiet(db,c.id),false)
 const [audit]=await db.query("select count(*)::int as n from audit_log where action='classroom.quiet'")
 assert.equal(audit.n,2)
 }finally{await db.close()}
})
