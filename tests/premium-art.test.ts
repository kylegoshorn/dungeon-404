import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {webpInfo} from '../scripts/webp-info.ts'
import {ADDED_PAINTED,APPEARANCE_PAINTED,HALL_PORTRAIT,appearanceArt,paintedArt} from '../src/lib/art/painted.ts'
const report=JSON.parse(readFileSync('docs/premium-art/assets.json','utf8'))
const manifest=JSON.parse(readFileSync('docs/art-manifest.json','utf8'))
test('all 14 generated assets have real matching WebP dimensions, alpha, provenance and manifest entries',()=>{
 assert.equal(report.length,14);assert.equal(new Set(report.map((r:any)=>r.id)).size,14)
 for(const r of report){const b=readFileSync(r.path),info=webpInfo(b);assert.equal(createHash('sha256').update(b).digest('hex'),r.sha256,r.id);assert.equal(info.width,r.width,r.id);assert.equal(info.height,r.height,r.id);assert.equal(info.alpha,r.alpha,r.id);const m=manifest.find((x:any)=>x.id===r.id);assert.equal(m.status,'bundled');assert.deepEqual(m.size,[info.width,info.height]);if(r.id.startsWith('world-')){assert.deepEqual(m.size,[2560,1080]);assert.ok(b.length<=350000)}else assert.deepEqual(m.size,r.id.startsWith('boss-')?[1024,1024]:[768,768])}
})
test('pilot registration preserves 3 worlds, 3 bosses and its 8 appearance slots; HALL stays animated',()=>{
 assert.deepEqual(ADDED_PAINTED.filter(id=>id.startsWith('world-')).sort(),['world-boot-sector','world-code-caverns','world-nexus-heights'])
 assert.deepEqual(ADDED_PAINTED.filter(id=>id.startsWith('boss-')).sort(),['boss-buffering-beast','boss-conditional-committee','boss-final-compiler'])
 assert.equal(new Set(ADDED_PAINTED).size,ADDED_PAINTED.length);assert.ok(APPEARANCE_PAINTED.length>=8);assert.equal(HALL_PORTRAIT,null)
 for(const id of ADDED_PAINTED)assert.equal(paintedArt(id),'/art/crawl/'+id+'.webp')
 for(const base of ['crawler-recruit','race-human','race-robot','race-goosefolk'])for(const a of ['boy','girl'])assert.equal(appearanceArt(base,a),'/art/crawl/'+base+'-'+a+'.webp')
 assert.equal(appearanceArt('race-future-crawler','girl'),undefined)
})
