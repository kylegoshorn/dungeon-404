import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshDb, newStudent, uuid } from './helpers.ts'
import { awardXp } from '../src/lib/game/engine.ts'
import { allocateOwn, ownProgress, resetForStudent, selectOwnStage } from '../src/lib/ascension/server.ts'
import { emptyAllocation } from '../src/lib/ascension/attributes.ts'
import { startSeason } from '../src/lib/season/rollover.ts'
import type { SessionUser } from '../src/lib/auth.ts'

test('persistent progression survives multi-level gain, retry, correction, seasonal reset and regain', async () => {
 const db=await freshDb()
 try {
  const s=await newStudent(db); const user={id:s.user_id,role:'student'} as SessionUser
  const req=uuid()
  await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:500,actorId:null,requestId:req}))
  await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:500,actorId:null,requestId:req}))
  let p=await db.tx(q=>ownProgress(q,user)); assert.equal(p.highestLevel,11); assert.equal(p.unspent,30)
  const allocation=uuid(), addition={...emptyAllocation(),str:3}
  await db.tx(q=>allocateOwn(q,user,addition,p.version,allocation))
  await db.tx(q=>allocateOwn(q,user,addition,p.version,allocation))
  p=await db.tx(q=>ownProgress(q,user)); assert.equal(p.allocated.str,3); assert.equal(p.unspent,27)
  await assert.rejects(()=>db.tx(q=>allocateOwn(q,user,{...emptyAllocation(),cha:30},p.version,uuid())))
  await assert.rejects(()=>db.tx(q=>allocateOwn(q,user,{...emptyAllocation(),cha:1},0,uuid())))
  await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:-500,actorId:null,requestId:uuid()}))
  p=await db.tx(q=>ownProgress(q,user)); assert.equal(p.highestLevel,11); assert.equal(p.unspent,27)
  await db.tx(q=>selectOwnStage(q,user,'vanguard',p.version,uuid()))
  await assert.rejects(()=>db.tx(q=>selectOwnStage(q,user,'champion',p.version,uuid())))
  const [admin]=await db.query<{id:string}>("select id from app_users where role='admin' limit 1")
  await db.tx(q=>startSeason(q,{id:admin.id,role:'admin'} as SessionUser,{name:'Synthetic season',theme:'',startsOn:'2027-01-01',endsOn:'2027-03-01',copyObjectives:false,carryXp:false}))
  p=await db.tx(q=>ownProgress(q,user)); assert.equal(p.highestLevel,11); assert.equal(p.selectedStage,'vanguard')
  await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:500,actorId:null,requestId:uuid()}))
  p=await db.tx(q=>ownProgress(q,user)); assert.equal(p.unspent,27); assert.equal(p.highestLevel,11)
 } finally { await db.close() }
})

test('authorization, teacher reset, replay collision and audit records are enforced', async () => {
 const db=await freshDb()
 try {
  const s=await newStudent(db);const u={id:s.user_id,role:'student'} as SessionUser
  await db.tx(q=>awardXp(q,{studentId:s.user_id,delta:100,actorId:null,requestId:uuid()}))
  let p=await db.tx(q=>ownProgress(q,u));const id=uuid()
  await db.tx(q=>allocateOwn(q,u,{...emptyAllocation(),dex:2},p.version,id))
  await assert.rejects(()=>db.tx(q=>allocateOwn(q,u,{...emptyAllocation(),dex:1},p.version,id)))
  await assert.rejects(()=>db.tx(q=>resetForStudent(q,u,s.user_id,'bad actor',uuid())))
  const [cls]=await db.query<{teacher_id:string}>('select teacher_id from classrooms where id=$1',[s.classroom_id])
  const t={id:cls.teacher_id,role:'teacher'} as SessionUser;const reset=uuid()
  assert.equal((await db.tx(q=>resetForStudent(q,t,s.user_id,'Student requested reset',reset))).duplicate,false)
  assert.equal((await db.tx(q=>resetForStudent(q,t,s.user_id,'Student requested reset',reset))).duplicate,true)
  p=await db.tx(q=>ownProgress(q,u)); assert.equal(p.allocated.dex,0); assert.equal(p.unspent,6)
  const events=await db.query<{kind:string}>('select kind from ascension_events where student_id=$1 order by id',[s.user_id])
  assert.deepEqual(events.map(x=>x.kind),['level','allocate','reset'])
 } finally { await db.close() }
})
