import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCheckinSubmitter} from '../src/lib/bell-work/checkin-client.ts'
import {bellClock} from '../src/lib/bell-work/clock.ts'
import {clearBellDrafts,clearSubmittedDraft,submitWithDraft} from '../src/lib/bell-work/draft.ts'

test('IPAD-16: failed check-in can retry the same selection and concurrent taps send once',async()=>{
 let calls=0,resolve!:(value:{ok:boolean})=>void
 const submit=createCheckinSubmitter(async(reason:string)=>{calls++;assert.equal(reason,'need help');if(calls===1)throw Error('offline');return new Promise<{ok:boolean}>(r=>{resolve=r})})
 assert.deepEqual(await submit('need help'),{kind:'network'})
 const retry=submit('need help');assert.deepEqual(await submit('need help'),{kind:'pending'});assert.equal(calls,2)
 resolve({ok:true});assert.deepEqual(await retry,{kind:'result',result:{ok:true}})
})

test('IPAD-17: server window boundaries and accommodated deadline use existing clock',()=>{
 const open=Date.parse('2027-01-04T14:00:00Z'),deadline=Date.parse('2027-01-04T14:18:00Z'),close=Date.parse('2027-01-04T15:00:00Z')
 assert.equal(bellClock(open-1,deadline,open,close).state,'waiting')
 assert.equal(bellClock(open,deadline,open,close).state,'open')
 assert.equal(bellClock(deadline,deadline,open,close).state,'late')
 assert.equal(bellClock(deadline,deadline+300000,open,close).state,'open')
 assert.equal(bellClock(close,deadline,open,close).state,'closed')
})

test('IPAD-17: offline submission preserves draft, successful retry clears only matching text and signout clears all private drafts',async()=>{
 const map=new Map([['d404:bell-draft:one:session','My answer'],['d404:bell-draft:two:session','Other answer'],['unrelated','keep']])
 const store={get length(){return map.size},key:(i:number)=>[...map.keys()][i]??null,getItem:(key:string)=>map.get(key)??null,removeItem:(key:string)=>{map.delete(key)}}
 const key='d404:bell-draft:one:session'
 assert.equal(await submitWithDraft(async()=>{throw Error('offline')},()=>clearSubmittedDraft(store,key,'My answer')),null)
 assert.equal(store.getItem(key),'My answer')
 map.set(key,'Newer answer');await submitWithDraft(async()=>({ok:true}),()=>clearSubmittedDraft(store,key,'My answer'))
 assert.equal(store.getItem(key),'Newer answer')
 await submitWithDraft(async()=>({ok:true}),()=>clearSubmittedDraft(store,key,'Newer answer'))
 assert.equal(store.getItem(key),null);assert.equal(store.getItem('d404:bell-draft:two:session'),'Other answer')
 clearBellDrafts(store);assert.deepEqual([...map.keys()],['unrelated'])
})
