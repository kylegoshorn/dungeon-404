import {test} from 'node:test'
import assert from 'node:assert/strict'
import {previewQuarterCalendar} from '../src/lib/curriculum/quarter-calendar-model.ts'
import {projectorSession} from '../src/lib/bell-work/projector-session.ts'
import type {Entry} from '../src/lib/curriculum/pacing-model.ts'

const entry=(id:string,date:string|null,over:Partial<Entry>={}):Entry=>({id,itemId:id,kind:'lesson',origin:'curriculum',label:id,position:1,plannedDate:date,sameDay:false,status:'planned',completedOn:null,publishedAt:null,...over})
test('quarter calendar shifts only affected suffix and preserves history',()=>{
 const old=['2027-01-05','2027-01-06','2027-01-07','2027-01-08']
 const rows=[entry('a',old[0],{status:'completed'}),entry('b',old[1]),entry('c',old[2])]
 const p=previewQuarterCalendar(rows,old,[old[0],old[2],old[3]],'2027-01-06')
 assert.deepEqual(p.changes.map(c=>[c.id,c.after]),[['b',old[2]],['c',old[3]]])
})
test('quarter calendar rejects removed published dates',()=>{
 const d='2027-01-05'
 assert.throws(()=>previewQuarterCalendar([entry('a',d,{publishedAt:d})],[d],[],'2027-01-01'),/published or completed/)
})
test('quarter calendar fills overflow when extending',()=>{
 const a='2027-01-05',b='2027-01-06'
 const p=previewQuarterCalendar([entry('a',a),entry('b',null)],[a],[a,b],'2027-01-01')
 assert.deepEqual(p.changes.map(c=>[c.id,c.after]),[['b',b]])
})
test('projector moves to the second on-time countdown when windows overlap',()=>{
 const s=(id:string,o:string,d:string,c:string)=>({id,opens_at:'2027-01-05T'+o+'Z',deadline:'2027-01-05T'+d+'Z',closes_at:'2027-01-05T'+c+'Z'})
 const first=s('1','14:00:00','14:18:00','15:00:00'),second=s('2','14:50:00','15:08:00','15:50:00')
 assert.equal(projectorSession([first,second],new Date('2027-01-05T14:15:00Z'))?.id,'1')
 assert.equal(projectorSession([first,second],new Date('2027-01-05T14:55:00Z'))?.id,'2')
 assert.equal(projectorSession([first,second],new Date('2027-01-05T15:05:00Z'))?.id,'2')
 assert.equal(projectorSession([first,second],new Date('2027-01-05T16:00:00Z')),undefined)
})
