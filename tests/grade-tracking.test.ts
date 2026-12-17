import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gradeTracking,type TrackClass,type TrackRow} from '../src/lib/curriculum/grade-tracking.ts'
const row=(id:string,position:number,date:string,status='planned'):TrackRow=>({id,itemId:'item-'+position,origin:'curriculum',kind:'lesson',position,label:'Day '+position,date,status,published:false})
const cls=(id:string,rows:TrackRow[],planned=true):TrackClass=>({id,label:id,grade:'7th',version:1,rows,flex:2,overflow:0,planned})
test('two periods count the same lessons once per grade',()=>{
 const a=cls('a',[row('a1',1,'2027-01-05','completed'),row('a2',2,'2027-01-06')])
 const b=cls('b',[row('b1',1,'2027-01-05','completed'),row('b2',2,'2027-01-06')])
 const [g]=gradeTracking([a,b],'2027-01-06')
 assert.equal(g.aligned,true);assert.equal(g.total,2);assert.equal(g.completed,1);assert.equal(g.todayRows.length,1)
})
test('partial completion remains pending; publication does not count as taught',()=>{
 const a=cls('a',[row('a1',1,'2027-01-05','completed')])
 const b=cls('b',[{...row('b1',1,'2027-01-05'),published:true}])
 const [g]=gradeTracking([a,b],'2027-01-06')
 assert.equal(g.aligned,true);assert.equal(g.completed,0);assert.equal(g.behind,1);assert.equal(g.rows[0].partial,true)
})
test('missing plans and differing dates are not silently combined',()=>{
 const a=cls('a',[row('a1',1,'2027-01-05')])
 assert.equal(gradeTracking([a,cls('b',[],false)],'2027-01-05')[0].aligned,false)
 assert.equal(gradeTracking([a,cls('b',[row('b1',1,'2027-01-06')])],'2027-01-05')[0].aligned,false)
})
