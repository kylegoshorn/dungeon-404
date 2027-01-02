import { readFileSync } from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sharedProjectorSource,cfuProjectorKey,eastTimeChoice,eastTimeTeamKey,setCfuProjector,clearCfuProjector} from '../src/lib/classroom/shared-projector.ts'
import {showEastTimeProjector} from '../src/lib/classroom/east-time-projector.ts'
import {roomProjectorKey,setRoomProjector} from '../src/lib/classroom/timer-projector.ts'
import {previewKey} from '../src/lib/cfu/projector-preview.ts'
const base={cfu:null,periods:['period-3'],timer:false,choice:{kind:'lesson',grade:'7th',scale:1.15},grades:['6th','7th','8th']}
test('CFU uses the same projector, overriding lesson and timer without changing their state',()=>{
 assert.equal(sharedProjectorSource({...base,cfu:'period-3',timer:true}),'/display/checkpoint?c=period-3&clean=1')
 assert.equal(sharedProjectorSource({...base,timer:true}),'/display/timer?clean=1&room=1')
 assert.equal(sharedProjectorSource(base),'/display/lesson?clean=1&grade=7th&scale=1.15')
})
test('ignore unauthorized period and restore fixed grade after CFU',()=>{
 assert.equal(sharedProjectorSource({...base,cfu:'unassigned',fixedGrade:'6th'}),'/display/lesson?clean=1&grade=6th&scale=1')
 assert.equal(sharedProjectorSource({...base,cfu:'period-3',fixedGrade:'6th'}),'/display/checkpoint?c=period-3&clean=1')
 assert.equal(cfuProjectorKey('teacher-1'),'teacher-1:cfu-active')
})

test('East Time is a safe base display; timer and CFU can override it and restore it',()=>{
 const east={...base,choice:eastTimeChoice(base.choice,'team-1')}
 assert.equal(sharedProjectorSource(east),'/display/east-time?clean=1&team=team-1')
 assert.equal(sharedProjectorSource({...east,timer:true}),'/display/timer?clean=1&room=1')
 assert.equal(sharedProjectorSource({...east,cfu:'period-3',timer:true}),'/display/checkpoint?c=period-3&clean=1')
 assert.equal(sharedProjectorSource({...east,cfu:'not-assigned'}),'/display/east-time?clean=1&team=team-1')
 assert.equal(sharedProjectorSource({...east,fixedGrade:'6th'}),'/display/lesson?clean=1&grade=6th&scale=1')
 assert.equal(sharedProjectorSource({...base,choice:eastTimeChoice(base.choice,'https://evil.example')}),'/display/east-time?clean=1')
 assert.equal(east.choice.scale,1.15)
})
test('quick East Time selection remembers the team and hides timer/CFU without deleting countdown or activities',()=>{
 const values=new Map<string,string>()
 const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)}
 Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
 Object.defineProperty(globalThis,'window',{value:new EventTarget(),configurable:true})
 try{
  const key='d404.projector.v1:teacher',room=key+':room-timer',timerKey=roomProjectorKey(room)
  storage.setItem(key,JSON.stringify(base.choice));storage.setItem(room,'running-countdown');storage.setItem('d404.east-display.v1:teacher:team-1','published')
  setRoomProjector(room,true);setCfuProjector(key,'period-3','question-1')
  assert.equal(storage.getItem(previewKey('period-3')),'question-1')
  const selected=showEastTimeProjector(key,'team-1')
  assert.deepEqual(selected,{kind:'east-time',scale:1.15,team:'team-1'})
  assert.equal(storage.getItem(cfuProjectorKey(key)),null)
  assert.equal(storage.getItem(previewKey('period-3')),null)
  assert.equal(storage.getItem(timerKey),null)
  assert.equal(storage.getItem(room),'running-countdown')
  assert.equal(storage.getItem('d404.east-display.v1:teacher:team-1'),'published')
  setRoomProjector(room,true)
  assert.equal(sharedProjectorSource({...base,choice:JSON.parse(storage.getItem(key)!),timer:true}),'/display/timer?clean=1&room=1')
  setRoomProjector(room,false);setCfuProjector(key,'period-3');clearCfuProjector(key)
  assert.equal(sharedProjectorSource({...base,choice:JSON.parse(storage.getItem(key)!)}),'/display/east-time?clean=1&team=team-1')
  storage.setItem(key,JSON.stringify(base.choice))
  assert.equal(showEastTimeProjector(key).team,'team-1')
  assert.equal(storage.getItem(eastTimeTeamKey(key)),'team-1')
  assert.equal(showEastTimeProjector(key,null).team,undefined)
  assert.equal(storage.getItem(eastTimeTeamKey(key)),null)
 }finally{Reflect.deleteProperty(globalThis,'localStorage');Reflect.deleteProperty(globalThis,'window')}
})

test('music channel is a presentation route and CFU or timer still override it', () => {
 const base={cfu:null,periods:[],timer:false,choice:{kind:'music',scale:1},grades:['7th']}
 assert.equal(sharedProjectorSource(base),'/display/music')
 assert.equal(sharedProjectorSource({...base,timer:true}),'/display/timer?clean=1&room=1')
})


test('music projector queries only public presentation fields', () => {
 const source = readFileSync(new URL('../src/app/display/music/page.tsx', import.meta.url), 'utf8')
 const query = source.match(/select b\.song_title[\s\S]*?limit 1/)?.[0] ?? ''
 assert.ok(query, 'projector has an explicit allowlisted query')
 for (const privateField of ['video_url', 'comment', 'student_id', 'real_name']) assert.equal(query.includes(privateField), false, privateField)
 assert.match(source, /await requireStaff\(\)/)
})
