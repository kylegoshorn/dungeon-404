import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchesBellFilter} from '../src/lib/classroom/bell-filter.ts'

test('seating status highlights reflect submissions, exceptions and check-ins without changing records',()=>{
 const states=[
  {disposition:'required',responseStatus:'on time'},
  {disposition:'required',responseStatus:'late'},
  {disposition:'required',responseStatus:null,checkin:'just arrived'},
  {disposition:'excused',responseStatus:null},
  {disposition:'not required',responseStatus:null},
  {disposition:'required',responseStatus:'makeup submitted'},
  {disposition:'required',responseStatus:null,technical:true},
 ]
 assert.equal(states.filter(s=>matchesBellFilter('on-time',s)).length,1)
 assert.equal(states.filter(s=>matchesBellFilter('late',s)).length,1)
 assert.equal(states.filter(s=>matchesBellFilter('attention',s)).length,2)
 assert.equal(states.filter(s=>matchesBellFilter('excused',s)).length,1)
 assert.equal(states.filter(s=>matchesBellFilter('not-submitted',s)).length,2)
 assert.equal(matchesBellFilter('not-submitted',states[5]),false)
 assert.equal(matchesBellFilter('all',null),true)
})
