import {test} from 'node:test'
import assert from 'node:assert/strict'
import {missionLines,progressPercent,hasWrittenPrompt,showTypingReminder,fitProjector,projectorSafeArea} from '../src/app/display/lesson/mission-model.ts'
test('mission cards preserve every agenda line',()=>{assert.deepEqual(missionLines('1. Bell Work\n- Python\n• Exit ticket\n\nProject time'),['Bell Work','Python','Exit ticket','Project time'])})
test('curriculum completion is bounded and not inferred from the date',()=>{assert.equal(progressPercent(0,44),0);assert.equal(progressPercent(22,44),50);assert.equal(progressPercent(0,0),0);assert.equal(progressPercent(45,44),100)})

test('Typing.com reminder is sixth grade only',()=>{assert.equal(showTypingReminder('6th'),true);assert.equal(showTypingReminder('7th'),false);assert.equal(showTypingReminder('8th'),false)})
test('literal no Bell Work text never displays a written timer',()=>{for(const t of ['No Bell Work!','No written Bell Work today.','none','N/A',' '])assert.equal(hasWrittenPrompt(t),false);assert.equal(hasWrittenPrompt('Explain why a firewall is useful.'),true)})
test('fit scales both dimensions without cropping, including a short projector',()=>{const p=fitProjector(1280,720,1280,900);assert.equal(p.scale,.8);assert.equal(p.left,128);assert.equal(fitProjector(1024,768,1024,700).scale,1);assert.equal(fitProjector(800,600,1000,500).scale,.8)})

test('projector safe rectangle protects all edges at 4:3 and 16:9',()=>{
 for(const [width,height] of [[1024,768],[1280,720],[1920,1080],[1366,768]]){
  const safe=projectorSafeArea(width,height)
  assert.ok(safe.x>=width*.04&&safe.y>=height*.03)
  assert.equal(safe.width+2*safe.x,width);assert.equal(safe.height+2*safe.y,height)
  for(const contentHeight of [safe.height,safe.height*1.4]){
   const fit=fitProjector(safe.width,safe.height,safe.width,contentHeight)
   assert.ok(safe.x+fit.left+safe.width*fit.scale<=width-safe.x+.0001)
   assert.ok(contentHeight*fit.scale<=safe.height+.0001)
  }
 }
})
