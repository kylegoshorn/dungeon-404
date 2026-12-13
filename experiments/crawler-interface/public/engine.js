import {catalog,floors,level,thresholds,notices,types,tiers} from './catalog.js';
export function check(ok,msg){if(!ok)throw Error(msg)}
const short=(v,n=120)=>{check(typeof v==='string'&&v.trim().length>0&&v.trim().length<=n,'Enter 1–'+n+' characters.');return v.trim()};
const integer=(v,min,max)=>{check(Number.isInteger(v)&&v>=min&&v<=max,'Value must be between '+min+' and '+max+'.');return v};
const aliases=['Rivet','Nimbus','Pixel','Waffle','Comet','Bramble','Button','Orbit','Widget','Miso','Bolt','Tinker','Fern','Pepper','Echo','Fable','Grit','Puddle','Moth','Doodle','Cinder','Quill','Pipkin','Tango','Rook'];
const grades=['Web Workshop','Signal Lab','Python Foundry'];
export const eventNames=['Operation Rubber Duck','The Great Wi-Fi Incident','The Nugget Recovery','Suspiciously Productive Tuesday','Corporate Productivity Audit','Unexpected Generosity'];
const projects=['Design a class website','Build a safety briefing','Paint a neighborhood'];
const objectives=['Use a heading and two working links.','Explain a safe response to a suspicious message.','Use a loop to repeat a painter action.'];
export function seed(){
 const classes=grades.map((name,i)=>({id:'g'+(6+i),name,grade:6+i,floor:i+2,objective:objectives[i],projects:[projects[i]],season:'s1',ranks:false,events:[],seats:[],verified:[],floorWins:[],milestoneRace:2,milestoneClass:3,changes:true}));
 const students=classes.flatMap((c,g)=>aliases.map((n,i)=>{const id=c.id+'-'+i;c.seats.push(id);const race=i===0?3:(i+g*3)%30,job=i===0?2:(i*3+g)%30,xp=i===24?0:i===0?128:(i*19+g*41)%440;
 const owned=['items-'+((i+4)%100),'items-'+((i+10)%100),'companions-'+((i+6)%20),'frames-0','backgrounds-0'];
 if(xp>=90)owned.push('classes-'+job,'titles-'+job);if(xp>=45)owned.push('species-'+race);if(i!==24)owned.push('achievements-0');
 return {id,classId:c.id,name:n+[' Relay',' Vector',' Byte'][g],xp,keys:i===24?0:2,boxes:i===24?0:2,race:xp>=45?'species-'+race:null,job:xp>=90?'classes-'+job:null,owned,equipped:{Companions:owned[2],Frames:'frames-0',Backgrounds:'backgrounds-0',Titles:xp>=90?'titles-'+job:null},color:'amber',history:[],help:{},exempt:false};
 }));
 const state={schema:1,serial:0,classes,students,custom:[],audit:[],receipts:[],seasons:[{id:'s1',name:'The Educational Incident',start:'2026-10-12',end:'2026-12-13',archived:false}],presets:[7,2],curve:[...thresholds],copperXP:100,rules:{bell:3,typing:15},archivedCampaigns:[]};
 for(const c of classes){c.verified=[c.seats[2]];const kid=students.find(s=>s.id===c.seats[2]);kid.help[c.projects[0]]=[{id:'sample',counted:true,deduction:false}];c.events.push({id:'sample-event-'+c.id,name:eventNames[0],announcement:'The listening ducks have taken their stations.',goal:'Explain a bug to a partner.',target:12,progress:3,start:'',end:'',mode:'Collective',participants:[],reward:'items-0',active:true})}
 return state;
}
export function library(state){return [...catalog,...state.custom.filter(x=>x.status==='Published')]}
const grant=(s,id)=>{if(id&&!s.owned.includes(id))s.owned.push(id)};
const log=(s,type,detail)=>{s.history.unshift({type,detail,message:notices[type][s.history.length%notices[type].length],time:new Date().toISOString()});s.history=s.history.slice(0,150)};
export function authorize(actor,role){check(actor.role==='admin'||actor.role===role,'This action requires '+role+' access.')}
function auto(s,curve){[2,5,10,15,20].forEach((n,k)=>{if(level(s.xp,curve)>=n)grant(s,'achievements-'+(30+k))});[5,12,25,50,100].forEach((n,k)=>{if(s.owned.length>=n)grant(s,'achievements-'+(35+k))})}
export function execute(state,actor,a){
 check(a&&typeof a==='object'&&typeof a.rid==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(a.rid),'Invalid request ID.');
 if(state.receipts.includes(a.rid))return 'Already recorded.';
 const studentOps=['character','equip','redeem','color'];const isStudent=studentOps.includes(a.kind);
 if(isStudent){check(actor.role==='student','Open a crawler view first.');check(a.student===actor.id,'Only your own crawler can change.')}else authorize(actor,'teacher');
 const c=state.classes.find(v=>v.id===a.classId);
 const s=state.students.find(v=>v.id===a.student);
 if(a.student)check(s&&c?.id===s.classId,'Choose a crawler from this class.');
 if(actor.role==='teacher')check(c&&actor.classes.includes(c.id),'Class access required.');
 if(a.kind!=='reset')check(c,'Choose a class.');
 const lib=library(state),find=id=>lib.find(x=>x.id===id);let message='Saved.';
 const roster=()=>{check(Array.isArray(a.ids)&&a.ids.length>0&&a.ids.length<=25,'Choose at least one crawler.');const arr=[...new Set(a.ids)].map(id=>state.students.find(v=>v.id===id&&v.classId===c.id));check(arr.every(Boolean),'Roster has changed.');return arr};
 const xp=(kid,n)=>{const old=level(kid.xp,state.curve);kid.xp+=n;log(kid,'xp','+'+n+' XP');const now=level(kid.xp,state.curve);if(now>old){kid.boxes+=now-old;kid.keys+=now-old;log(kid,'level','Reached level '+now+' • guaranteed crate and key per level.')}auto(kid,state.curve)};
 switch(a.kind){
 case 'xp':case 'key':case 'crate':case 'grant':case 'verify':case 'boss':{
 const kids=roster();if(a.kind==='grant')check(find(a.item),'Choose a published collectible.');
 for(const kid of kids){if(a.kind==='xp')xp(kid,state.presets[integer(a.preset,0,1)]);
 if(a.kind==='key'){kid.keys++;if(state.copperXP)xp(kid,state.copperXP)}
 if(a.kind==='crate')kid.boxes++;
 if(a.kind==='grant'){grant(kid,a.item);log(kid,'achievement',find(a.item).name)}
 if(a.kind==='verify'){if(!c.verified.includes(kid.id)){c.verified.push(kid.id);log(kid,'objective',c.objective)}}
 if(a.kind==='boss'){const key=c.season+'/'+c.floor+'/'+kid.id;if(!c.floorWins.includes(key)){c.floorWins.push(key);grant(kid,'seasonal-'+(c.floor===9?2:c.floor>=5?1:0));log(kid,'floor','Challenge verified for Floor '+c.floor)}}}
 message='Recorded for '+kids.length+' crawler'+(kids.length===1?'':'s')+'.';break}
 case 'redeem':{check(s.keys>0&&s.boxes>0,'A key and an unopened crate are required.');const item=find(a.item);check(item&&['Items','Companions','Frames','Backgrounds'].includes(item.type)&&!s.owned.includes(item.id),'Choose a missing reward.');s.keys--;s.boxes--;grant(s,item.id);log(s,'loot',item.name);auto(s,state.curve);message=item.name;break}
 case 'character':{const item=find(a.item);check(item&&['Species','Classes'].includes(item.type),'Choose a published character card.');const race=item.type==='Species',slot=race?'race':'job';check(level(s.xp,state.curve)>=(race?c.milestoneRace:c.milestoneClass),'Milestone has not been reached.');check(!s[slot]||s[slot]===item.id||c.changes,'Character changes are closed.');s[slot]=item.id;grant(s,item.id);if(!race&&item.title){grant(s,'titles-'+item.i);s.equipped.Titles='titles-'+item.i}log(s,'character',item.name);message='Badge issued to '+s.name+'.';break}
 case 'equip':{const item=find(a.item);check(item?.slot&&s.owned.includes(item.id),'You need to discover this item first.');s.equipped[item.slot]=item.id;log(s,'equip',item.name);break}
 case 'color':check(['amber','mint','violet','blue'].includes(a.color),'Choose an accent.');s.color=a.color;break;
 case 'help':{check(c.projects.includes(a.project),'Choose a project.');const entries=s.help[a.project]??=[];const counted=!s.exempt&&!a.exempt;const deduction=counted&&entries.filter(e=>e.counted).length>=3&&a.deduct===true;entries.push({id:a.rid,counted,deduction});message=deduction?'Private one-point adjustment recorded.':'Assistance recorded.';break}
 case 'undoHelp':{check(c.projects.includes(a.project)&&s.help[a.project]?.length,'There is no entry to undo.');s.help[a.project].pop();message='Last assistance entry reversed.';break}
 case 'override':{check(c.projects.includes(a.project),'Choose a project.');const entries=s.help[a.project]??[];const e=entries.find(x=>x.id===a.entry);check(e,'Entry unavailable.');e.deduction=false;message='Deduction waived.';break}
 case 'exempt':s.exempt=!!a.enabled;break;
 case 'project':{const p=short(a.name,70);check(!['__proto__','constructor','prototype','toString'].includes(p)&&!Object.hasOwn(Object.prototype,p)&&!c.projects.includes(p),'Choose a different project name.');c.projects.push(p);break}
 case 'seat':{const i=integer(a.from,0,24),j=integer(a.to,0,24);[c.seats[i],c.seats[j]]=[c.seats[j],c.seats[i]];break}
 case 'settings':{c.milestoneRace=integer(a.race,1,20);c.milestoneClass=integer(a.job,1,20);c.changes=!!a.changes;c.ranks=!!a.ranks;state.presets=[integer(a.first,1,100),integer(a.second,1,100)];state.copperXP=integer(a.copper,0,100);state.rules={bell:integer(a.bell,1,30),typing:integer(a.typing,1,150)};break}
 case 'campaign':{const n=integer(a.floor,1,9),objective=short(a.objective,240);if(c.floor!==n||c.objective!==objective){state.archivedCampaigns.push({classId:c.id,season:c.season,floor:c.floor,objective:c.objective,verified:[...c.verified]});c.verified=[]}c.floor=n;c.objective=objective;break}
 case 'event':{const start=String(a.start||''),end=String(a.end||'');check((!start||Number.isFinite(Date.parse(start)))&&(!end||Number.isFinite(Date.parse(end)))&&(!start||!end||Date.parse(end)>Date.parse(start)),'Check event dates.');check(['Collective','Individual'].includes(a.mode),'Choose a progress mode.');check(find(a.reward)?.slot,'Choose a cosmetic reward.');c.events.unshift({id:a.rid,name:short(a.name),announcement:short(a.announcement,220),goal:short(a.goal,200),target:integer(a.target,1,100),start,end,mode:a.mode,progress:0,participants:[],reward:a.reward,active:true});break}
 case 'progress':case 'endEvent':{const e=c.events.find(e=>e.id===a.event);check(e?.active,'This event has ended.');if(a.kind==='endEvent'){e.active=false;break}check(eventOpen(e),'Outside the scheduled event time.');const kids=roster();const fresh=kids.filter(k=>!e.participants.includes(k.id));check(fresh.length,'These participants already have credit.');e.participants.push(...fresh.map(k=>k.id));e.progress+=fresh.length;if(e.mode==='Individual')fresh.forEach(k=>grant(k,e.reward));if(e.progress>=e.target){e.active=false;if(e.mode==='Collective')state.students.filter(k=>e.participants.includes(k.id)).forEach(k=>grant(k,e.reward))}break}
 case 'season':{const name=short(a.name,80);check(/^\d{4}-\d{2}-\d{2}$/.test(a.start)&&/^\d{4}-\d{2}-\d{2}$/.test(a.end)&&a.start<=a.end,'Choose valid season dates.');const source=state.classes.find(x=>x.id===a.copy);state.seasons.push({id:a.rid,name,start:a.start,end:a.end,archived:false});state.archivedCampaigns.push({classId:c.id,season:c.season,floor:c.floor,objective:c.objective,verified:[...c.verified]});c.season=a.rid;c.floor=source?.floor??1;c.objective=source?.objective??objectives[c.grade-6];c.verified=[];if(!a.carry){state.students.filter(k=>k.classId===c.id).forEach(k=>{k.xp=0;k.race=null;k.job=null;k.equipped={};k.owned=[];k.keys=0;k.boxes=0})}break}
 case 'archive':{const season=state.seasons.find(x=>x.id===c.season);check(season,'Choose a season.');season.archived=true;break}
 case 'draft':case 'edit':{const type=a.type;check(types.includes(type)&&tiers.includes(a.rarity),'Choose valid content settings.');const data={name:short(a.name),desc:short(a.desc,420),unlock:short(a.unlock,200),type,rarity:a.rarity,grade:short(a.grade,20),theme:short(a.theme,60),humor:short(a.humor,30),art:short(a.art||'stamp-0',60),associated:String(a.associated||'').slice(0,100),slot:({'Items':'Accessories','Companions':'Companions','Titles':'Titles','Frames':'Frames','Backgrounds':'Backgrounds','Seasonal':'Artifacts'})[type],ability:String(a.ability||'Ceremonial clearance').slice(0,120),status:'Draft'};
 if(a.kind==='edit'){const item=state.custom.find(x=>x.id===a.item);check(item&&item.status!=='Published','Retire published content before editing.');Object.assign(item,data)}else state.custom.push({...data,id:'custom-'+a.rid,i:state.custom.length});break}
 case 'publish':{const item=state.custom.find(x=>x.id===a.item);check(item,'Draft unavailable.');const next={Draft:'Approved',Approved:'Published',Published:'Retired',Retired:'Draft'};item.status=next[item.status];message=item.status+'.';break}
 case 'reset':authorize(actor,'admin');check(a.confirm==='RESET','Type RESET to confirm.');Object.assign(state,seed());message='Fictional workspace reset.';break;
 default:throw Error('Unknown action.')}
 state.serial++;state.receipts.push(a.rid);state.audit.unshift({id:a.rid,time:new Date().toISOString(),actor:actor.role,kind:a.kind,classId:c?.id,student:s?.id,project:a.project,ids:a.ids,detail:message});return message;
}
export function eventOpen(e,now=Date.now()){return e.active&&(!e.start||Date.parse(e.start)<=now)&&(!e.end||Date.parse(e.end)>=now)}
export function view(state,actor){
 if(actor.role!=='student'){const allowed=actor.role==='admin'?state.classes:state.classes.filter(c=>actor.classes.includes(c.id));const ids=allowed.map(c=>c.id);return {...state,receipts:undefined,classes:allowed,students:state.students.filter(s=>ids.includes(s.classId)),audit:state.audit.filter(a=>!a.classId||ids.includes(a.classId)),archivedCampaigns:state.archivedCampaigns.filter(a=>ids.includes(a.classId))}}
 const s=state.students.find(k=>k.id===actor.id);check(s,'Crawler unavailable.');const c=state.classes.find(c=>c.id===s.classId);const {help,exempt,...profile}=s;
 return {serial:state.serial,curve:state.curve,rules:state.rules,student:profile,custom:state.custom.filter(x=>x.status==='Published'),season:state.seasons.find(x=>x.id===c.season),classroom:{id:c.id,name:c.name,grade:c.grade,floor:c.floor,objective:c.objective,verified:c.verified.includes(s.id),bossDone:c.floorWins.includes(c.season+'/'+c.floor+'/'+s.id),milestoneRace:c.milestoneRace,milestoneClass:c.milestoneClass,changes:c.changes,events:c.events.filter(e=>eventOpen(e)).map(({participants,...e})=>e)},rankings:c.ranks?state.students.filter(k=>k.classId===c.id).sort((a,b)=>b.xp-a.xp).map(k=>({name:k.name,xp:k.xp})):[]};
}
