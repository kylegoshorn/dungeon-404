import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sharedProjectorSource,cfuProjectorKey} from '../src/lib/classroom/shared-projector.ts'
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
