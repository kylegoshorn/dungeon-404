// Does the rule `.cst .cst-item { max-width: none }` in src/components/character-stage.css change characters that wear nothing painted on them?
// It draws every portrait with and without the rule, inside a page that squeezes pictures, and compares the pictures pixel by pixel:
// plain = nothing worn, both layouts; dressed = today's companion, crown, artifact, aura and platform; fitted = a piece painted on the character,
// which must differ (that is what the rule is for). Run: node scripts/premium/stage-rule-check.cjs. Exit 0 = as described.
const ENTRY=`import { createRoot } from 'react-dom/client'
import { CharacterStage } from './src/components/character-stage.tsx'
import { PORTRAIT_IDS } from './src/lib/art/production/compat.ts'
const it = (id: string, slot: string) => ({ id, name: id, slot, rarity: 'rare', data: {} }) as any
const mode = new URLSearchParams(location.search).get('m')
const eq: any = { 'race-robot-boy': { bare: true, items: { 'item-viking-helmet-of-indoor-voice': { front: true } } } }
const cell = (k: string, el: any) => <div key={k} data-k={k} style={{ width: 200, display: 'inline-block', margin: 4 }}>{el}</div>
const P = [...PORTRAIT_IDS]
const all = mode === 'plain' ? P.flatMap(id => (['card', 'hero'] as const).map(l => cell(id + '-' + l, <CharacterStage layout={l} portrait={\`/art/crawl/\${id}.webp\`} raceArt={id.replace(/^race-|-(boy|girl).*$/g, '')} pixels={200} />)))
  : mode === 'dressed' ? P.map(id => cell(id, <CharacterStage portrait={\`/art/crawl/\${id}.webp\`} pixels={200} aura="data-stream" platform="server-dais" companion={it('comp-pet-rock', 'companion')} headwear={it('item-crown-of-temporary-royalty', 'headwear')} artifact={it('item-orb-of-mild-foresight', 'artifact')} background={it('bg-server-room', 'background')} />))
  : [cell('fitted', <CharacterStage portrait="/art/crawl/race-robot-boy.webp" pixels={200} equipped={eq} headwear={it('item-viking-helmet-of-indoor-voice', 'headwear')} />)]
createRoot(document.getElementById('root')!).render(<main className="workspace">{all}</main>)
`
const R=require('path').resolve(__dirname,'../..')+'/', esbuild=require('esbuild'), OUT=require('fs').mkdtempSync(require('os').tmpdir()+'/stage-rule-'), { chromium }=require('playwright'), http=require('http'), fs=require('fs'), path=require('path'), crypto=require('crypto')
;(async()=>{
  await esbuild.build({ stdin:{ contents:ENTRY, resolveDir:R, loader:'tsx' }, bundle:true, outfile:OUT+'/a.js', jsx:'automatic', tsconfig:R+'tsconfig.json', loader:{'.svg':'dataurl','.woff2':'dataurl'}, define:{'process.env':'{}','process.env.NODE_ENV':'"production"'}, logLevel:'error' })
  const rule=/\.cst \.cst-item\s*\{\s*max-width:\s*none;?\s*\}/, css=fs.readFileSync(OUT+'/a.css','utf8'); if(!rule.test(css)) throw 'rule not in the bundle'
  const staged=R+'art-production/staging/race-robot-boy__item-viking-helmet-of-indoor-voice/art'
  const srv=http.createServer((r,s)=>{ const u=new URL(r.url,'http://x'); if(u.pathname==='/'){ const c=u.searchParams.get('r')==='1'?css:css.replace(rule,''); s.setHeader('content-type','text/html'); return s.end(`<style>*{box-sizing:border-box}${c}\n.workspace img{max-width:100%}*,*::before,*::after{animation:none!important;transition:none!important}</style><div id=root></div><script src=/a.js></script>`) }
    const f=u.pathname==='/a.js'?OUT+'/a.js':[staged+u.pathname.replace(/^\/art/,''),R+'public'+u.pathname].find(x=>fs.existsSync(x)); if(!f){ s.statusCode=404; return s.end() } if(f.endsWith('webp')) s.setHeader('content-type','image/webp'); s.end(fs.readFileSync(f)) }).listen(0)
  await new Promise(r=>srv.on('listening',r)); const b=await chromium.launch(), out={}
  await Promise.all(['plain','dressed','fitted'].map(async m=>{ const H=[]; for(const r of (process.argv[2]||'0,1').split(',').map(Number)){ const p=await b.newPage({viewport:{width:1000,height:800}}); p.on('pageerror',e=>console.error(m,String(e).slice(0,300))); p.setDefaultTimeout(12000); await p.goto(`http://127.0.0.1:${srv.address().port}/?m=${m}&r=${r}`); await p.waitForFunction(()=>document.images.length&&[...document.images].every(i=>i.complete),null,{polling:200}); await p.evaluate(()=>Promise.all([document.fonts.ready,...[...document.images].map(i=>i.decode())])); const n=await p.evaluate(()=>({cells:document.querySelectorAll('[data-k]').length,items:document.querySelectorAll('.cst-item').length,broken:[...document.images].filter(i=>!i.naturalWidth).length,rects:JSON.stringify([...document.querySelectorAll('.cst *')].map(e=>{const q=e.getBoundingClientRect();return[q.x,q.y,q.width,q.height]}))})); const s=await p.screenshot({fullPage:true}); H.push({...n,rects:crypto.createHash('sha1').update(n.rects).digest('hex').slice(0,10),png:crypto.createHash('sha1').update(s).digest('hex').slice(0,10)}) } out[m]={without:H[0],with:H[1],same_picture:H[0].png===H[1].png,same_layout:H[0].rects===H[1].rects} }))
  console.log(JSON.stringify(out,null,1)); await b.close(); srv.close(); process.exitCode = out.plain.same_picture && out.dressed.same_picture && !out.fitted.same_picture ? 0 : 1 })().catch(e=>{console.error(e);process.exit(1)})
