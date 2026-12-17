import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkpointPhase,checkpointQuip,CHECKPOINT_QUIPS} from '../src/lib/hall/checkpoint-quips.ts'

const now=Date.parse('2026-12-17T15:00:00Z')
const open={status:'open',expiresAt:new Date(now+30000).toISOString(),serverNow:now,revealed:false}
test('HALL checkpoint phase is driven solely by public timing and reveal state',()=>{
 assert.equal(checkpointPhase(false,[]),'standby')
 assert.equal(checkpointPhase(true,[open]),'preview')
 assert.equal(checkpointPhase(false,[open]),'answering')
 assert.equal(checkpointPhase(false,[{...open,serverNow:now+21000}]),'final-seconds')
 assert.equal(checkpointPhase(false,[{...open,status:'closed'}]),'closed')
 assert.equal(checkpointPhase(false,[{...open,status:'closed',revealed:true}]),'revealed')
 assert.equal(checkpointPhase(false,[{...open,status:'open',revealed:true}]),'answering')
 assert.equal(checkpointPhase(false,[{...open,expiresAt:null}]),'answering')
})
test('quips remain stable between polls and vary by question and phase',()=>{
 for(const phase of Object.keys(CHECKPOINT_QUIPS) as (keyof typeof CHECKPOINT_QUIPS)[]){
  assert.deepEqual(checkpointQuip(phase,'question-1'),checkpointQuip(phase,'question-1'))
  assert.ok(new Set(Array.from({length:20},(_,i)=>checkpointQuip(phase,'question-'+i).text)).size>1)
 }
})
