import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolveActivity,savedOverride,availablePrompts,slideLinks,isSlideImage,isTeamLogo,defaultEastLogo,eastProjectorSize,type Published} from '../src/lib/east-time/display-model.ts'

test('East Time automatic activities follow weekdays',()=>{
  assert.deepEqual(['14','15','16','17','18'].map(d=>resolveActivity('2026-12-'+d,true)),['ela','math','ela','math','friday'])
})
test('a teacher can override the activity without changing other days',()=>{
  assert.equal(resolveActivity('2026-12-16',true,'math'),'math')
  assert.equal(resolveActivity('2026-12-17',true,'ela'),'ela')
  assert.equal(resolveActivity('2026-12-14',true,'friday'),'friday')
  assert.equal(resolveActivity('2026-12-16',true,'announcements'),'announcements')
  assert.equal(resolveActivity('2026-12-17',true),'math')
})
test('no student activities are scheduled on noninstructional days',()=>{
  assert.equal(resolveActivity('2026-12-16',false),null)
  assert.equal(resolveActivity('2026-12-16',false,'math'),null)
  assert.equal(resolveActivity('2026-12-16',false,'announcements'),'announcements')
})
test('saved overrides are per date; old snapshots remain automatic',()=>{
  const day:Published={date:'2026-12-16',slides:'',kind:'math',activityOverride:'math'}
  assert.equal(savedOverride(day),'math')
  assert.equal(savedOverride(undefined),'auto')
  assert.equal(savedOverride({date:day.date,slides:'',kind:'ela'}),'auto')
  assert.equal(availablePrompts({[day.date]:day},'2026-12-17').length,72)
})

test('East Time loads only the first slide, not a deck or a selected later slide',()=>{
  const link=slideLinks('https://docs.google.com/presentation/d/abcdef123456789/edit?usp=sharing#slide=id.g1234')
  assert.ok(link)
  assert.equal(link.image,'https://docs.google.com/presentation/d/abcdef123456789/export/png')
  assert.equal(link.view,'https://docs.google.com/presentation/d/abcdef123456789/edit')
  assert.equal(slideLinks('https://docs.google.com/presentation/d/abcdef123456789/edit?resourcekey=0-abc',123)?.image,'https://docs.google.com/presentation/d/abcdef123456789/export/png?resourcekey=0-abc&v=123')
  for(const value of ['https://evil.example/presentation/d/abcdef123456789/edit','https://docs.google.com.evil.example/presentation/d/abcdef123456789/edit','http://docs.google.com/presentation/d/abcdef123456789/edit','https://docs.google.com/presentation/d/e/abcdef123456789/pub','https://docs.google.com/other/d/abcdef123456789/edit'])assert.equal(slideLinks(value),null)
})
test('East Time accepts only bounded raster image data for a local first-slide copy',()=>{
  assert.equal(isSlideImage('data:image/png;base64,AAAA'),true)
  assert.equal(isSlideImage('data:image/jpeg;base64,AAAA'),true)
  assert.equal(isSlideImage('data:image/webp;base64,AAAA'),true)
  assert.equal(isSlideImage('data:image/svg+xml;base64,AAAA'),false)
  assert.equal(isSlideImage('https://example.test/slide.png'),false)
  assert.equal(isSlideImage('data:image/png;base64,'+'A'.repeat(3_000_000)),false)
  assert.equal(isSlideImage(null),false)
})

test('East Time defaults to projector-safe 90% and validates saved sizes',()=>{
 assert.equal(eastProjectorSize(undefined),90)
 assert.equal(eastProjectorSize(85),85)
 assert.equal(eastProjectorSize(100),100)
 for(const invalid of [-5,101,'80',null,NaN])assert.equal(eastProjectorSize(invalid),90)
})

test('Team logo accepts only a small local raster image; no external URL or SVG',()=>{
 assert.equal(isTeamLogo('data:image/png;base64,AAAA'),true)
 assert.equal(isTeamLogo('data:image/jpeg;base64,AAAA'),true)
 assert.equal(isTeamLogo('data:image/webp;base64,AAAA'),true)
 assert.equal(isTeamLogo('data:image/png;base64,'+'A'.repeat(800_000)),false)
 assert.equal(isTeamLogo('data:image/svg+xml;base64,AAAA'),false)
 assert.equal(isTeamLogo('https://example.test/logo.png'),false)
 assert.equal(isTeamLogo(undefined),false)
})

test('The supplied Stanford logo is scoped to Team Stanford rather than other school teams',()=>{
 assert.equal(defaultEastLogo('Team Stanford'),'/images/east-time/team-stanford.webp')
 assert.equal(defaultEastLogo(' stanford '),'/images/east-time/team-stanford.webp')
 assert.equal(defaultEastLogo('Team Purdue'),undefined)
 assert.equal(defaultEastLogo(null),undefined)
})
