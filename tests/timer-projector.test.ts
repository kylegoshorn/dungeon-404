import {test} from 'node:test'
import assert from 'node:assert/strict'
import {timerProjectorIntent,roomProjectorKey} from '../src/lib/classroom/timer-projector.ts'
test('timer starts, fixed-time starts, resume and running extensions present the timer',()=>{
 assert.equal(timerProjectorIntent({op:'start',ms:60000},'running'),true)
 assert.equal(timerProjectorIntent({op:'until',at:'13:30'},'running'),true)
 assert.equal(timerProjectorIntent({op:'resume'},'running'),true)
 assert.equal(timerProjectorIntent({op:'extend',ms:60000},'running'),true)
})
test('reset restores lessons; pause and settings leave projection unchanged',()=>{
 assert.equal(timerProjectorIntent({op:'reset'},'idle'),false)
 assert.equal(timerProjectorIntent({op:'pause'},'paused'),null)
 assert.equal(timerProjectorIntent({op:'extend',ms:60000},'paused'),null)
 assert.equal(timerProjectorIntent({op:'settings',sound:true},'running'),null)
 assert.equal(roomProjectorKey('room'),'room:projector-active')
})
