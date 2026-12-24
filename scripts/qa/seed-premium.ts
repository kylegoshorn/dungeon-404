/** Fictional collectors for scripts/qa/premium-art-browser.mjs and premium-art-capture.mjs. Local only; runs after
 *  seed-morning-fixtures.ts, seed-teach-live.ts and seed-rpg.ts.
 *  QA_RACE=race-human, QA_LOOK=girl and QA_JOB=<character>__<item> are for scripts/qa/fitted-painting.sh (default: the Robot boy).
 *  QA_PREMIUM=default (the switches as shipped) | extras (auras, platforms and one preview-only expansion) | off (approved look). */
import {mkdirSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
import {awardXp,grantBox,grantContent} from '../../src/lib/game/engine.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const mode=process.env.QA_PREMIUM??'default'
const race=process.env.QA_RACE??'race-robot';if(!/^race-[a-z]+$/.test(race))throw Error('QA_RACE')
const look=process.env.QA_LOOK==='girl'?'girl':'boy',job=process.env.QA_JOB?.split('__')[1]
const db=await openDb()
try{
 const [teacher]=await db.query<{id:string}>("select id from app_users where username='demo.teacher'")
 const rows=await db.query<{id:string}>("select s.user_id as id from students s join classrooms c on c.id=s.classroom_id where c.teacher_id=$1 and c.campaign_grade='8th' order by s.user_id",[teacher.id])
 const collector=rows[1].id,newcomer=rows[2].id
 await db.query("update students set race_id=$2,level=greatest(level,18),salvage=400,equipped='{}'::jsonb,prefs=(prefs-'raceLock')||'{\"avatarAppearance\":\"boy\"}'::jsonb where user_id=$1",[collector,race])
 if(look==='girl')await db.query("update students set prefs=prefs||'{\"avatarAppearance\":\"girl\"}'::jsonb where user_id=$1",[collector])
 await db.query("update students set race_id=null,equipped='{}'::jsonb,salvage=0,prefs=prefs-'raceLock'-'avatarAppearance' where user_id=$1",[newcomer])
 await db.query('delete from inventory where student_id=any($1::uuid[])',[[collector,newcomer]])
 // One complete set (Break Room Banquet) except its last item, plus something for every slot.
 const own=['item-crown-of-temporary-royalty','item-top-hat-of-corporate-formality','item-viking-helmet-of-indoor-voice','item-astronaut-helmet-of-deep-space','item-headphones-of-focus','item-cape-of-the-overachiever','item-sunglasses-of-being-unbothered','item-scarf-of-infinite-length','item-socks-of-mild-inconvenience',
  'item-sword-of-refactoring','item-legendary-pencil-of-finding','item-heart-of-the-dungeon','item-orb-of-mild-foresight','comp-his-royal-starchness','comp-suspicious-toaster','comp-wizard-duck','frame-gold-filigree','frame-neon-portal','bg-forbidden-library','bg-portal-chamber','title-certified-crawler']
 const live=new Set((await db.query<{id:string}>("select id from content where status='published'")).map(r=>r.id))
 for(const id of [...own,'item-top-hat-of-corporate-formality',...(job&&!own.includes(job)?[job]:[])])if(live.has(id))await db.tx(q=>grantContent(q,collector,id,'Fictional fixture'))
 for(const b of await db.query<{id:string}>("select id from content where kind='box' order by (data->>'tier')::int"))await db.tx(q=>grantBox(q,collector,b.id,'Fictional '+b.id,'qa-premium:'+b.id))
 for(let i=0;i<8;i++)await db.tx(q=>awardXp(q,{studentId:collector,delta:500,reason:'Fictional head start',actorId:teacher.id,requestId:crypto.randomUUID()}))
 const patch=mode==='extras'?{premium:{auras:true,platforms:true},collections:{'neon-awakening':{status:'preview'}}}:mode==='off'?{premium:{fitted:false,loot:false,gallery:false}}:null
 if(patch){const r=await db.query("update settings set config=config||$1::jsonb returning 1",[JSON.stringify(patch)]);if(!r.length)throw Error('settings row expected')}
 mkdirSync('qa-artifacts',{recursive:true});writeFileSync('qa-artifacts/premium.json',JSON.stringify({collector,newcomer,mode}))
 if(job){const [i]=await db.query<{name:string;slot:string}>("select name,slot from content where id=$1 and status='published'",[job]);if(!i)throw Error('Not a live item: '+job);writeFileSync('qa-artifacts/fitted.json',JSON.stringify({collector,itemName:i.name,slot:i.slot}))}
 console.log('Prepared the premium art fixture.')
}finally{await db.close()}
