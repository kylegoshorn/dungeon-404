import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {COMPANIONS} from '../src/lib/content/world.ts'
import {paintedArt} from '../src/lib/art/painted.ts'
import {webpInfo} from '../scripts/webp-info.ts'

test('Phase III companion paintings resolve to real transparent WebPs for existing catalog entries',()=>{
  const ids=['comp-sir-sleeps-a-lot','comp-emotionally-stable-capybara','comp-wizard-duck','comp-outdated-robot','comp-cool-slime','comp-tiny-ufo']
  const manifest=JSON.parse(readFileSync('docs/art-manifest.json','utf8'))
  for(const id of ids){
    assert.ok(COMPANIONS.some(c=>c.id===id),id)
    assert.equal(paintedArt(id),`/art/crawl/${id}.webp`)
    assert.deepEqual(webpInfo(readFileSync(`public/art/crawl/${id}.webp`)),{width:768,height:768,alpha:true},id)
    assert.equal(manifest.find((entry:{id:string})=>entry.id===id)?.status,'bundled',id)
  }
  assert.equal(paintedArt('comp-not-in-catalog'),undefined)
})
