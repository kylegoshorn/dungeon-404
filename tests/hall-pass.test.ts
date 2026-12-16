import assert from 'node:assert/strict'
import {test} from 'node:test'
import {HALL_PASS_QUIPS,hallPassOf} from '../src/lib/hall/pass-quips.ts'
import {HALL_MOODS} from '../src/lib/hall/look.ts'
import {schoolDate} from '../src/lib/season/calendar.ts'
test('50 unique hall-pass jokes and valid mascot expressions',()=>{
 assert.equal(HALL_PASS_QUIPS.length,50)
 assert.equal(new Set(HALL_PASS_QUIPS.map(q=>q.text)).size,50)
 assert.ok(HALL_PASS_QUIPS.every(q=>HALL_MOODS.includes(q.mood)&&q.text.length<=85))
})
test('deterministic date rotation visits every quip before repeating',()=>{
 const start=Date.parse('2026-12-16T00:00:00Z')
 const day=(i:number)=>new Date(start+i*86400000).toISOString().slice(0,10)
 assert.deepEqual(Array.from({length:50},(_,i)=>hallPassOf(day(i))),HALL_PASS_QUIPS)
 assert.equal(hallPassOf(day(50)),hallPassOf(day(0)))
 assert.equal(hallPassOf(day(-1)),HALL_PASS_QUIPS[49])
 assert.equal(hallPassOf('invalid'),HALL_PASS_QUIPS[0])
})
test('school midnight changes the quip, not UTC midnight',()=>{
 const a=schoolDate(new Date('2026-12-17T04:59:59Z'))
 const b=schoolDate(new Date('2026-12-17T05:00:00Z'))
 assert.equal(a,'2026-12-16');assert.equal(b,'2026-12-17')
 assert.notEqual(hallPassOf(a).text,hallPassOf(b).text)
})
