import {test} from 'node:test'
import assert from 'node:assert/strict'
import {confirmMorningGrades} from '../src/lib/classroom/morning-confirm.ts'
test('confirm all preserves successes and retries only the failed grade',async()=>{
 const calls:string[]=[]
 const tasks=['6th','7th','8th'].map(grade=>({grade,locked:false,partial:false,noInstruction:false,plan:grade}))
 const first=await confirmMorningGrades(tasks,async grade=>{calls.push(grade);return grade==='7th'?{ok:false,error:'Fictional failure'}:{ok:true}})
 assert.deepEqual(first.map(x=>x.status),['confirmed','requires-attention','confirmed'])
 const retry=tasks.map(t=>({...t,locked:first.find(r=>r.grade===t.grade)?.status==='confirmed'}))
 const second=await confirmMorningGrades(retry,async grade=>{calls.push(grade);return {ok:true}})
 assert.deepEqual(second.map(x=>x.status),['already-confirmed','confirmed','already-confirmed'])
 assert.deepEqual(calls,['6th','7th','8th','7th'])
})
test('closures, existing confirmations, partial periods and invalid plans cannot create records',async()=>{
 const tasks=[{grade:'6th',locked:false,partial:false,noInstruction:true,plan:'x'},{grade:'7th',locked:true,partial:false,noInstruction:false,plan:'y'},{grade:'8th',locked:false,partial:true,noInstruction:false,plan:'z'},{grade:'other',locked:false,partial:false,noInstruction:false,plan:null}]
 let count=0;const result=await confirmMorningGrades(tasks,async()=>{count++;return {ok:true}})
 assert.equal(count,0);assert.deepEqual(result.map(x=>x.status),['no-instruction','already-confirmed','requires-attention','requires-attention'])
})
