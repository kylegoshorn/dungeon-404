/** QA_SET=girl adds six human girls instead, who wear her six other hats and both capes, and two girls who own everything: qa-artifacts/looks-girl.json and owners-girl.json.
 *  Six fictional students, one per rarity, and two who own nearly everything, dressed through the game's own equip function; for scripts/qa/student-looks-browser.mjs. Local only; runs after
 *  seed-morning-fixtures.ts, seed-teach-live.ts, seed-rpg.ts and seed-premium.ts (QA_PREMIUM=extras).
 *  In this temporary database (and nowhere else) box n always holds rarity n, so every rarity's reveal can be photographed. */
import {readFileSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
import {awardXp,equip,grantBox,grantContent} from '../../src/lib/game/engine.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const LOOKS:Record<string,{race:string;look:'boy'|'girl';aura:string;platform:string;wear:Record<string,string>}>={
 common:{race:'human',look:'boy',aura:'none',platform:'none',wear:{headwear:'item-party-hat-of-scheduled-fun',accessory:'item-medal-of-participation-plus',tool:'item-stapler-of-binding-agreements',artifact:'item-banana-for-scale',companion:'comp-cool-slime',frame:'frame-hazard-tape',background:'bg-server-room',title:'title-hall-pass-holder'}},
 uncommon:{race:'lizardfolk',look:'girl',aura:'none',platform:'server-dais',wear:{headwear:'item-top-hat-of-corporate-formality',accessory:'item-scarf-of-dramatic-wind',tool:'item-flask-of-mystery-juice',artifact:'item-gem-of-uncommon-sense',companion:'comp-raccoon-accountant',frame:'frame-circuit-trace',background:'bg-cafeteria-of-doom',title:'title-snack-diplomat'}},
 rare:{race:'raccoonfolk',look:'boy',aura:'none',platform:'none',wear:{headwear:'item-pirate-hat-of-legal-sailing',accessory:'item-cape-of-unnecessary-flourish',tool:'item-keyboard-of-unreasonable-confidence',artifact:'item-orb-of-mild-foresight',companion:'comp-emotionally-stable-capybara',frame:'frame-neon-portal',background:'bg-deep-space',title:'title-floor-champion'}},
 epic:{race:'human',look:'boy',aura:'arcane-current',platform:'floating-rune-stone',wear:{headwear:'item-crown-of-temporary-royalty',accessory:'item-cape-of-the-overachiever',tool:'item-sword-of-refactoring',artifact:'item-the-missing-semicolon',companion:'comp-wizard-duck',frame:'frame-starfield',background:'bg-forbidden-library',title:'title-dungeon-celebrity'}},
 legendary:{race:'robot',look:'boy',aura:'legendary-radiance',platform:'legendary-stage',wear:{headwear:'item-propeller-crown-of-ascension',accessory:'item-scarf-of-infinite-length',tool:'item-laptop-of-zero-updates',artifact:'item-heart-of-the-dungeon',companion:'comp-his-royal-starchness',frame:'frame-gold-filigree',background:'bg-game-show-stage',title:'title-legend-of-floor-nine'}},
 mythic:{race:'slime',look:'boy',aura:'data-stream',platform:'glacier-pedestal',wear:{headwear:'item-the-thinking-cap',accessory:'item-the-golden-lanyard',tool:'item-the-universal-adapter',artifact:'item-the-sacred-chicken-nugget',companion:'comp-tiny-ufo',frame:'frame-mythic-prism',background:'bg-blueprint',title:'title-the-chosen-crawler'}},
}
const GIRL=process.env.QA_SET==='girl',END=GIRL?'-girl':'',HER=['item-top-hat-of-corporate-formality','item-the-thinking-cap','item-pirate-hat-of-legal-sailing','item-crown-of-temporary-royalty','item-propeller-crown-of-ascension','item-wizard-hat-of-questionable-origin'],CAPES=['item-cape-of-the-overachiever','item-cape-of-unnecessary-flourish']
// The legendary look keeps the scarf: the two owners start with it, and the browser check puts on capes and takes them off again.
if(GIRL)for(const [n,l] of Object.values(LOOKS).entries()){l.race='human';l.look='girl';l.wear={...l.wear,headwear:HER[n],...(n===4?{}:{accessory:CAPES[n%2]})}}
const db=await openDb(),out:Record<string,unknown>={}
try{
 const [teacher]=await db.query<{id:string}>("select id from app_users where username='demo.teacher'"),{collector}=JSON.parse(readFileSync('qa-artifacts/premium.json','utf8')),[{classroom_id:room}]=await db.query<{classroom_id:string}>('select classroom_id from students where user_id=$1',[collector])
 const kind=new Map((await db.query<{id:string;rarity:string}>("select id,rarity from content where status='published'")).map(r=>[r.id,r.rarity])),boxes=await db.query<{id:string;name:string}>("select id,name from content where kind='box' order by (data->>'tier')::int")
 const rar=Object.keys(LOOKS);for(const [n,b] of boxes.entries())await db.query("update content set data=jsonb_set(data,'{odds}',$2::jsonb) where id=$1",[b.id,JSON.stringify(Object.fromEntries(rar.map((r,k)=>[r,k===n?100:0])))])
 for(const [n,r] of rar.entries()){const l=LOOKS[r]
  const [u]=await db.query<{id:string}>("insert into app_users(role,username,display_name,is_demo) values('student',$1,$1,true) returning id",[`Fictional${END}${r}`])
  await db.query("insert into students(user_id,classroom_id,real_name,crawler_name,race_id,level,prefs) values($1,$2,$3,$4,$5,20,$6::jsonb)",[u.id,room,`Fictional Student ${END}${r}`,`${GIRL?"Girl":"Fictional"}-${r}`,`race-${l.race}`,JSON.stringify({avatarAppearance:l.look,crawlerAura:l.aura,crawlerPlatform:l.platform})])
  await db.tx(q=>awardXp(q,{studentId:u.id,delta:200+n*50,reason:'Fictional start',actorId:teacher.id,requestId:crypto.randomUUID()}))
  for(const [slot,id] of Object.entries(l.wear)){if(!kind.has(id))throw Error('Not a live item: '+id);await db.tx(q=>grantContent(q,u.id,id,'Fictional fixture'));await db.tx(q=>equip(q,u.id,slot as never,id))}
  for(let i=0;i<8;i++)await db.tx(q=>grantBox(q,u.id,boxes[n].id,'Fictional box',`qa-looks${END}:${r}:${i}`))
  out[r]={id:u.id,name:`${GIRL?"Girl":"Fictional"}-${r}`,portrait:`race-${l.race}-${l.look}`,box:boxes[n].id,boxName:boxes[n].name,wear:l.wear,rarities:Object.fromEntries(Object.entries(l.wear).map(([s,i])=>[s,kind.get(i)]))}
 }
 // Students who own nearly everything: three per layout, one for each browser that runs at the same time (QA_OWNER=2, 3), so that two test runs never change the same student's clothes.
 const owners:Record<string,unknown>={}
 for(const v of ['portrait','landscape','portrait-2','landscape-2','portrait-3','landscape-3']){const l=LOOKS.legendary,[way,n]=v.split('-')
  const [u]=await db.query<{id:string}>("insert into app_users(role,username,display_name,is_demo) values('student',$1,$1,true) returning id",[`Fictionalowner${END}${v}`])
  await db.query("insert into students(user_id,classroom_id,real_name,crawler_name,race_id,level,prefs) values($1,$2,$3,$4,$5,20,$6::jsonb)",[u.id,room,`Fictional Owner ${END}${v}`,`Own${n??'er'}${END}-${way}`,`race-${l.race}`,JSON.stringify({avatarAppearance:l.look,crawlerAura:l.aura,crawlerPlatform:l.platform})])
  await db.tx(async q=>{for(const id of [...kind.keys()].filter(i=>/^(item|comp|frame|bg|title)-/.test(i)))await grantContent(q,u.id,id,'Fictional fixture');for(const [slot,id] of Object.entries(l.wear))await equip(q,u.id,slot as never,id)})
  owners[v]={id:u.id,portrait:`race-${l.race}-${l.look}`,wear:l.wear}
 }
 writeFileSync(`qa-artifacts/looks${END}.json`,JSON.stringify(out));writeFileSync(`qa-artifacts/owners${END}.json`,JSON.stringify(owners));console.log('Prepared six fictional looks.')
}finally{await db.close()}
