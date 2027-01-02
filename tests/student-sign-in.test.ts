import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {studentSignInName,uniquePinMatch,attemptStudentPin} from '../src/lib/security/student-sign-in.ts'
import {hashSecret} from '../src/lib/seed.ts'
import {emptyDb} from './helpers.ts'
import {studentBucket} from '../src/lib/security/accounts.ts'

test('first name and last initial normalize without a surname',()=>{
 assert.deepEqual(studentSignInName('  ALEX  ','g.'),{first:'alex',initial:'g'})
 assert.throws(()=>studentSignInName('Alex','Goshorn'))
})
test('PIN distinguishes same-name students; ambiguous identical PINs never log in',()=>{
 const a={id:'a',password_hash:hashSecret('482915')},b={id:'b',password_hash:hashSecret('673824')}
 assert.equal(uniquePinMatch([a,b],'482915')?.id,'a')
 assert.equal(uniquePinMatch([a,b],'673824')?.id,'b')
 assert.equal(uniquePinMatch([a,b],'111111'),null)
 assert.equal(uniquePinMatch([a,{id:'c',password_hash:hashSecret('482915')}],'482915'),null)
})

test('student sign-in records only failures and enforces existing per-account limits',async()=>{
 const db=await emptyDb()
 try{
  await db.exec('create table login_attempts(bucket text not null, attempted_at timestamptz not null default now())')
  const a={id:'a',crawler_name:'CrawlerA',password_hash:hashSecret('482915')}
  const b={id:'b',crawler_name:'CrawlerB',password_hash:hashSecret('673824')}
  const count=async(bucket:string)=>(await db.query<{n:number}>('select count(*)::int as n from login_attempts where bucket=$1',[bucket]))[0].n
  for(let i=0;i<10;i++)assert.equal((await attemptStudentPin(db,[a,b],'482915','student:fictional-network')).status,'matched')
  assert.equal(await count(studentBucket(a.crawler_name)),0)
  assert.equal(await count(studentBucket(b.crawler_name)),0)
  assert.equal(await count('student:fictional-network'),0)
  const duplicate={id:'c',crawler_name:'CrawlerC',password_hash:hashSecret('482915')}
  assert.equal((await attemptStudentPin(db,[a,duplicate],'482915','student:fictional-network')).status,'invalid')
  assert.equal(await count(studentBucket(a.crawler_name)),0)
  assert.equal(await count(studentBucket(duplicate.crawler_name)),0)
  assert.equal((await attemptStudentPin(db,[],'111111','student:oversized-group')).status,'invalid')
  assert.equal(await count('student:oversized-group'),1)
  assert.equal((await attemptStudentPin(db,[a],'111111','student:fictional-network',a.crawler_name)).status,'invalid')
  assert.equal(await count(studentBucket(a.crawler_name)),1)
  assert.equal(await count(studentBucket(b.crawler_name)),0)
  assert.equal((await attemptStudentPin(db,[b],'673824','student:fictional-network',b.crawler_name)).status,'matched')
  for(let i=0;i<7;i++)assert.equal((await attemptStudentPin(db,[a,b],'111111','student:fictional-network')).status,'invalid')
  assert.equal(await count(studentBucket(a.crawler_name)),8)
  assert.equal(await count(studentBucket(b.crawler_name)),7)
  assert.equal((await attemptStudentPin(db,[a],'482915','student:fictional-network',a.crawler_name)).status,'locked')
  assert.equal((await attemptStudentPin(db,[b],'673824','student:fictional-network',b.crawler_name)).status,'matched')
  assert.equal((await attemptStudentPin(db,[a,b],'673824','student:fictional-network')).status,'locked', 'ambiguous name path remains closed while any candidate is locked')
 }finally{await db.close()}
})

test('unmatched PINs count against both same-name candidates, as explicitly selected',async()=>{
 const db=await emptyDb()
 try{
  await db.exec('create table login_attempts(bucket text not null, attempted_at timestamptz not null default now())')
  const a={crawler_name:'Alpha',password_hash:hashSecret('482915')},b={crawler_name:'Beta',password_hash:hashSecret('673824')}
  for(let i=0;i<8;i++)assert.equal((await attemptStudentPin(db,[a,b],'111111','student:test-network')).status,'invalid')
  const rows=await db.query<{bucket:string;n:number}>('select bucket,count(*)::int as n from login_attempts group by bucket')
  assert.equal(rows.find(r=>r.bucket===studentBucket('Alpha'))?.n,8)
  assert.equal(rows.find(r=>r.bucket===studentBucket('Beta'))?.n,8)
  assert.equal((await attemptStudentPin(db,[a,b],'482915','student:test-network')).status,'locked')
  const c={crawler_name:'Concurrent',password_hash:hashSecret('192837')}
  const attempts=await Promise.all(Array.from({length:12},()=>attemptStudentPin(db,[c],'111111','student:another-network',c.crawler_name)))
  assert.equal(attempts.filter(r=>r.status==='invalid').length,8)
  assert.equal(attempts.filter(r=>r.status==='locked').length,4)
 }finally{await db.close()}
})

test('P1-E: a wrong demonstration passcode after a correct demo PIN is a counted failure',async()=>{
 const db=await emptyDb()
 try{
  await db.exec('create table login_attempts(bucket text not null, attempted_at timestamptz not null default now())')
  const demo={id:'d',crawler_name:'DemoCrawler',password_hash:hashSecret('482915'),is_demo:true}
  const twin={id:'t',crawler_name:'DemoTwin',password_hash:hashSecret('673824'),is_demo:true}
  const net='student:fictional-demo-network'
  const count=async(bucket:string)=>(await db.query<{n:number}>('select count(*)::int as n from login_attempts where bucket=$1',[bucket]))[0].n
  let passcode='wrong-guess'
  const gate=()=>passcode==='fictional-pass'
  for(let i=0;i<8;i++)assert.deepEqual(await attemptStudentPin(db,[demo,twin],'482915',net,undefined,gate),{status:'invalid',reason:'confirm'})
  assert.equal(await count(studentBucket(demo.crawler_name)),8,'each wrong passcode is charged to the matched demo account')
  assert.equal(await count(net),8,'and to the network')
  assert.equal(await count(studentBucket(twin.crawler_name)),0,'the other same-name candidate is not charged')
  passcode='fictional-pass'
  assert.equal((await attemptStudentPin(db,[demo,twin],'482915',net,undefined,gate)).status,'locked','correct passcode refused while locked')
  assert.equal((await attemptStudentPin(db,[demo],'482915',net,demo.crawler_name)).status,'locked','crawler path shares the lockout')
  assert.equal((await attemptStudentPin(db,[demo,twin],'673824',net,undefined,gate)).status,'locked','name path stays closed while a candidate is locked (approved policy)')
  await db.query('delete from login_attempts where bucket=$1',[studentBucket(demo.crawler_name)])
  const ok=await attemptStudentPin(db,[demo,twin],'482915',net,undefined,gate)
  assert.equal(ok.status,'matched')
  assert.equal(await count(studentBucket(demo.crawler_name)),0,'a fully successful sign-in records nothing')
  assert.equal(await count(net),8)
  // A wrong PIN never reaches the passcode check and keeps the approved both-candidates rule.
  let called=0
  assert.deepEqual(await attemptStudentPin(db,[demo,twin],'111111',net,undefined,()=>{called++;return true}),{status:'invalid'})
  assert.equal(called,0)
  assert.equal(await count(studentBucket(demo.crawler_name)),1)
  assert.equal(await count(studentBucket(twin.crawler_name)),1)
 }finally{await db.close()}
})

test('P1-E: simultaneous wrong demonstration passcodes cannot exceed the account limit',async()=>{
 const db=await emptyDb()
 try{
  await db.exec('create table login_attempts(bucket text not null, attempted_at timestamptz not null default now())')
  const demo={id:'d',crawler_name:'DemoRace',password_hash:hashSecret('482915'),is_demo:true}
  const results=await Promise.all(Array.from({length:12},()=>attemptStudentPin(db,[demo],'482915','student:race-network',undefined,()=>false)))
  assert.equal(results.filter(r=>r.status==='invalid').length,8)
  assert.equal(results.filter(r=>r.status==='locked').length,4)
 }finally{await db.close()}
})

test('P1-E: name sign-in routes the demonstration passcode through the counted check',()=>{
 const src=readFileSync(new URL('../src/app/actions/auth.ts',import.meta.url),'utf8')
 const body=src.slice(src.indexOf('async function studentNameLogin'),src.indexOf('export async function demoLogin'))
 assert.match(body,/await attemptStudentPin\(db,.*,undefined,demoGate\)\n/)
 assert.equal((body.match(/DEMO_PASSCODE/g)??[]).length,1,'the passcode is read once, only for the counted gate')
 assert.doesNotMatch(body.slice(body.indexOf("const u=attempt.student")),/demoPasscode|safeEqual/,'no uncounted passcode check after a match')
})
