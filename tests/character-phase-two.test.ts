import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {RACES} from '../src/lib/content/races.ts'
import {APPEARANCE_PAINTED,appearanceArt} from '../src/lib/art/painted.ts'
import {webpInfo} from '../scripts/webp-info.ts'
const json=(p:string)=>JSON.parse(readFileSync(p,'utf8'))
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
test('Phase II: all 62 exact appearance slots resolve to distinct real transparent 768px WebPs',()=>{
 const ids=['crawler-recruit',...RACES.map(r=>r.id)].flatMap(r=>['boy','girl'].map(a=>r+'-'+a))
 assert.equal(ids.length,62);assert.deepEqual([...APPEARANCE_PAINTED].sort(),ids.sort())
 const manifest=json('docs/art-manifest.json'),hashes=new Set<string>()
 for(const id of ids){const a=id.endsWith('-boy')?'boy':'girl',base=id.slice(0,-a.length-1),path=appearanceArt(base,a);assert.equal(path,'/art/crawl/'+id+'.webp');const b=readFileSync('public'+path),info=webpInfo(b);assert.deepEqual(info,{width:768,height:768,alpha:true},id);hashes.add(sha(b));const m=manifest.find((r:any)=>r.id===id);assert.equal(m.status,'bundled',id);assert.deepEqual(m.size,[768,768],id)}
 assert.equal(hashes.size,62,'each appearance has actual distinct artwork, never a fallback copy')
 assert.equal(appearanceArt('race-not-approved','boy'),undefined)
 assert.equal(appearanceArt('../race-human','girl'),undefined)
})
test('Phase II: every new output has matching hashes, provenance, dimensions and alignment metadata',()=>{
 const report=json('docs/character-phase-2/assets.json');assert.equal(report.length,54)
 for(const r of report){const b=readFileSync(r.path);assert.equal(sha(b),r.sha256,r.id);assert.equal(b.length,r.bytes,r.id);assert.ok(r.source&&r.prompt&&/^[a-f0-9]{64}$/.test(r.source_sha256),r.id);assert.equal(r.foot_baseline,722);assert.equal(r.alpha,true)}
 for(const r of json('docs/character-phase-2/approved-baseline.json').portraits)assert.equal(sha(readFileSync(r.path)),r.sha256,r.id)
 // The approved Phase I paintings must remain byte-for-byte unchanged.
 for(const r of json('docs/premium-art/assets.json'))assert.equal(sha(readFileSync(r.path)),r.sha256,r.id)
})
const require=createRequire(import.meta.url)
const compiled=buildSync({entryPoints:['src/components/character-studio.tsx'],bundle:true,platform:'node',format:'cjs',jsx:'automatic',packages:'external',loader:{'.css':'empty'},write:false,tsconfig:'tsconfig.json'}).outputFiles[0].text
const module={exports:{} as any};new Function('require','module','exports',compiled)(require,module,module.exports)
const Studio=module.exports.CharacterStudio
const race={id:'race-slime',kind:'race',name:'Slime',rarity:'common',description:'Fictional friendly gelatinous recruit.',available:true,requirement:'',data:{art:'slime',lore:'The paperwork remains suspiciously dry.'}}
const props={crawler:{name:'Fictional crawler',level:1,palette:'violet',raceId:null,classId:null},races:[race],classes:[],appearance:'girl',classUnlock:5,cooldownUntil:null,cooldownDays:7}
test('character studio: new recruits retain an explicit appearance, every race is open without rarity or level, and nothing is confirmed by itself',()=>{
 const h=renderToStaticMarkup(React.createElement(Studio,props));assert.match(h,/crawler-recruit-girl.webp/);assert.match(h,/aria-label="Preview Slime"/);assert.doesNotMatch(h,/Slime · Locked|Rarity|Level 3/);assert.match(h,/aria-pressed="true"[^>]*>Girl character/);assert.match(h,/<button[^>]*disabled=""[^>]*>Current identity/)
})
test('character studio: equipped layers stay independent, and public review never offers account writes',()=>{
 const h=renderToStaticMarkup(React.createElement(Studio,{...props,readOnly:true,crawler:{...props.crawler,level:10,raceId:'race-slime'},cosmetics:{frameArt:'hazard-tape',backgroundArt:'server-room',headwear:{id:'fixture-hat',kind:'item',name:'Fictional helmet',data:{glyph:'helmet',color:'#ffc177'}},accessory:{id:'fixture-bag',kind:'item',name:'Fictional pack',data:{glyph:'backpack',color:'#66dddd'}}}}));assert.match(h,/race-slime-girl.webp/);assert.match(h,/Fictional helmet/);assert.match(h,/Fictional pack/);assert.match(h,/Frame: hazard-tape/);assert.match(h,/Background: server-room/);assert.doesNotMatch(h,/Confirm class|lock in|Manage equipped cosmetics|<form/)
})
test('review bundle contains no private server modules and is built from the actual character studio',()=>{
 const b=json('docs/character-phase-2/review-bundle.json');const s=JSON.stringify(b);assert.match(s,/character-studio.tsx/);assert.doesNotMatch(s,/app\/actions\/|lib\/db\.|lib\/auth\./)
})

test('world review clips the foreground deck without a focus-scroll container in all three worlds',()=>{
 const css=readFileSync('src/app/art-preview/preview.css','utf8');assert.match(css,/\.pa-hero\{overflow:clip\}/);assert.doesNotMatch(css,/\.pa-hero\{overflow:hidden\}/);assert.match(css,/data-world="boot-sector"/);assert.match(css,/foreground-deck\.webp/);assert.doesNotMatch(css,/:not\(\[data-world="boot-sector"\]\)/)
})
