import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ITEMS} from '../src/lib/content/items.ts'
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

test('Phase III equipment paintings match existing catalog entries and retain transparency',()=>{
 const ids=["item-helmet-of-selective-hearing","item-traffic-cone-of-authority","item-propeller-cap-of-lift","item-wizard-hat-of-questionable-origin","item-backpack-of-questionable-organization","item-bow-tie-of-presentation-day","item-cape-of-unnecessary-flourish","item-necklace-of-the-semicolon","item-duct-tape-of-questionable-engineering","item-calculator-of-emotional-support","item-floppy-disk-of-ancient-saves","item-rubber-duck-of-infinite-wisdom"]
 const manifest=JSON.parse(readFileSync('docs/art-manifest.json','utf8'))
 for(const id of ids){assert.ok(ITEMS.some(i=>i.id===id),id);assert.equal(paintedArt(id),`/art/crawl/${id}.webp`);assert.deepEqual(webpInfo(readFileSync(`public/art/crawl/${id}.webp`)),{width:768,height:768,alpha:true},id);assert.equal(manifest.find((e:{id:string})=>e.id===id)?.status,'bundled')}
})
