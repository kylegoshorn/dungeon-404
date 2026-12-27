/** Fictional students for scripts/qa/hat-check.mjs: the Slime's three tall fitted hats, other fitted hats, a hat without a painting, and characters without any equipment. Local only; runs after seed-student-looks.ts. */
import {readFileSync,writeFileSync} from 'node:fs'
import {openDb} from '../../src/lib/db.ts'
import {awardXp,equip,grantContent} from '../../src/lib/game/engine.ts'
if(process.env.QA_FIXTURE_LOCAL!=='1'||process.env.DATABASE_URL||process.env.VERCEL)throw Error('Local fictional fixture only')
const CAP='item-the-thinking-cap',PIRATE='item-pirate-hat-of-legal-sailing',VIKING='item-viking-helmet-of-indoor-voice'
const WHO:[string,string,string,string|null][]=[['cap','slime','boy',CAP],['pirate','slime','boy',PIRATE],['viking','slime','boy',VIKING],['girl-viking','slime','girl',VIKING],
 ['wizard','slime','boy','item-wizard-hat-of-questionable-origin'],['girl-cap-badge','slime','girl',CAP],['bare','slime','boy',null],['girl-bare','slime','girl',null],
 ['human-cap','human','boy',CAP],['robot-pirate','robot','boy',PIRATE],['raccoon-viking','raccoonfolk','girl',VIKING],['human-bare','human','boy',null],
 ...(['boy','girl'] as const).flatMap(l=>[['wizard','item-wizard-hat-of-questionable-origin'],['tophat','item-top-hat-of-corporate-formality'],['propeller','item-propeller-crown-of-ascension']].map(([k,h]):[string,string,string,string]=>[`human-${l}-${k}`,'human',l,h])),['human-girl-cap','human','girl',CAP],['human-girl-pirate','human','girl',PIRATE]]
const db=await openDb(),out:Record<string,unknown>={}
try{
 const [teacher]=await db.query<{id:string}>("select id from app_users where username='demo.teacher'"),{collector}=JSON.parse(readFileSync('qa-artifacts/premium.json','utf8')),[{classroom_id:room}]=await db.query<{classroom_id:string}>('select classroom_id from students where user_id=$1',[collector])
 const [klass]=await db.query<{id:string}>("select id from content where kind='class' and status='published' order by id limit 1")
 for(const [key,race,look,hat] of WHO){
  const [u]=await db.query<{id:string}>("insert into app_users(role,username,display_name,is_demo) values('student',$1,$1,true) returning id",[`Hat${key}`])
  await db.query("insert into students(user_id,classroom_id,real_name,crawler_name,race_id,class_id,level,prefs) values($1,$2,$3,$4,$5,$6,20,$7::jsonb)",[u.id,room,`Fictional Hat ${key}`,`Hat-${key.replace("human-","h-")}`,`race-${race}`,klass.id,JSON.stringify({avatarAppearance:look})])
  await db.tx(q=>awardXp(q,{studentId:u.id,delta:200,reason:'Fictional start',actorId:teacher.id,requestId:crypto.randomUUID()}))
  for(const [slot,id] of [['companion','comp-wizard-duck'],...(hat?[['headwear',hat]]:[])]){await db.tx(q=>grantContent(q,u.id,id,'Fictional fixture'));await db.tx(q=>equip(q,u.id,slot as never,id))}
  out[key]={id:u.id,portrait:`race-${race}-${look}`,hat,tall:race==='slime'&&[CAP,PIRATE,VIKING].includes(hat??'')&&!(look==='girl'&&hat===CAP)}
 }
 writeFileSync('qa-artifacts/hats.json',JSON.stringify(out));console.log(`Prepared ${WHO.length} fictional students with and without hats.`)
}finally{await db.close()}
