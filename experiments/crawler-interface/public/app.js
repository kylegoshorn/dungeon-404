import {catalog,floors,level,tiers,types} from './catalog.js';
import {library,seed} from './engine.js';
import {saved} from './store.js';
import {studentPage,sections as studentSections} from './student.js';
import {teacherPage,sections as teacherSections,studioFields} from './teacher.js';
import {e,icon,art,pip,btn,nav,head,opts,panel,entry,field,sel,ck,form,dispatch,rarity,meter} from './ui.js';
const shell=document.querySelector('#shell'),dialog=document.querySelector('#dialog'),toast=document.querySelector('#toast');
const secure=location.pathname.startsWith('/account');
let token='',actor={role:'student',id:'g6-0'},page='deck',st,lib,menu=false,ui={cid:'g6',selected:[],filter:{}},editing='',projecting=null,busy=false;
const prefs=JSON.parse(localStorage.getItem('d404-display')||'{"mute":true,"motion":false,"voice":false}');
const role=()=>actor.role==='student'?'student':'teacher';
const get=id=>lib.find(x=>x.id===id);
const classroom=()=>role()==='student'?st.classroom:st.classes.find(x=>x.id===ui.cid)||st.classes[0];
function notify(msg){toast.textContent=msg;clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.textContent='',4200)}
function error(msg){if(dialog.open){let node=dialog.querySelector('[role=alert]');if(!node){node=document.createElement('p');node.setAttribute('role','alert');node.className='notice';dialog.querySelector('.inside').prepend(node)}node.textContent=msg}else notify(msg)}
function modal(title,html){if(dialog.open)dialog.close();dialog.innerHTML='<div class="inside"><div class="between"><h2>'+e(title)+'</h2>'+btn(icon('x')+'<span class="sr">Close</span>','close','','quiet')+'</div>'+html+'</div>';dialog.showModal()}
function announce(text){if(prefs.mute)return;if(prefs.voice&&window.speechSynthesis){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(text))}else try{const a=new AudioContext(),osc=a.createOscillator(),gain=a.createGain();osc.frequency.value=490;gain.gain.setValueAtTime(.035,a.currentTime);gain.gain.exponentialRampToValueAtTime(.001,a.currentTime+.16);osc.connect(gain).connect(a.destination);osc.start();osc.stop(a.currentTime+.17);osc.onended=()=>a.close()}catch{}}
async function request(a){if(!secure)return saved(actor,a);const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(a?{action:a}:{})});const body=await res.json();if(!res.ok)throw Error(body.error||'Request failed.');actor=body.actor;return body}
async function refresh(){const result=await request();st=result.state;lib=library(st);if(role()!=='student'&&!st.classes.some(c=>c.id===ui.cid))ui.cid=st.classes[0]?.id;render()}
function render(){document.body.classList.toggle('reduce',prefs.motion);if(projecting){const c=classroom(),ev=c.events.find(x=>x.id===projecting);shell.innerHTML='<main class="projector presentation"><div class="eyebrow">Understudy Orbital / Class broadcast</div><h1>'+e(ev?.name||floors[c.floor-1][0])+'</h1><p>'+e(ev?.announcement||c.objective)+'</p>'+(ev?'<p>'+e(ev.goal)+'</p>'+meter(ev.progress,ev.target)+'<p>'+ev.progress+' / '+ev.target+' contributions</p>':'')+btn('Exit projector','endProjector')+'</main>';return}
 const stu=role()==='student',sections=stu?studentSections:teacherSections;if(!sections.some(x=>x[0]===page))page=sections[0][0];const ctx={st,lib,page,ui,actor};
 shell.innerHTML='<div class="layout"><aside class="side '+(menu?'show':'')+'"><div class="brand"><img src="/assets/mark.svg" alt=""><div><b>DUNGEON 404</b><small>THE CLASSROOM CRAWL</small></div></div>'+btn('Close menu','menu','','overlaynav')+'<div class="mono group">'+(stu?'Crawler terminal':'Operations terminal')+'</div>'+sections.map(([id,label,ic])=>nav(label,id,ic,page)).join('')+'<div class="sidefoot">'+btn(icon('settings')+' Preferences','prefs','','nav')+(secure?btn(icon('swap')+' Sign out','logout','','nav'):btn(icon('swap')+' Switch demo view','switch','','nav'))+'<p>'+(secure?'Authenticated workspace':'Fictional demo · saved on this device')+'</p></div></aside><div><header class="top">'+btn(icon('menu')+'<span class="sr">Menu</span>','menu','','menu quiet')+'<span class="mono">UNDERSTUDY ORBITAL</span><span class="spacer"></span><span class="status mono">System online</span></header><main id="main" tabindex="-1" class="main">'+(stu?studentPage(ctx):teacherPage(ctx))+'<footer class="footer">UNDERSTUDY ORBITAL &nbsp; / &nbsp; Education is mandatory. Escape not found.</footer></main></div></div>';
}
async function action(kind,more={},target){const c=classroom();const r=await request({kind,rid:crypto.randomUUID(),classId:c.id,...(role()==='student'?{student:actor.id}:{}),...more});st=r.state;lib=library(st);render();if(target!==false){if(dialog.open)dialog.close();notify(r.message)}return r.message}
function switchDialog(){const demo=seed(),all=demo.students;modal('Switch demo view',form('switch',sel('Access','role',[['student','Crawler'],['teacher','Teacher · Shift Supervisor'],['admin','Demo administrator']],actor.role)+sel('Crawler for student view','id',all.map(x=>[x.id,'Grade '+x.classId.slice(1)+' · '+x.name+(x.id.endsWith('-24')?' · starter':'')]),actor.id||'g6-0'),'Enter view')+'<p class="note">Each browser has a private fictional classroom. Choose Rook for a new recruit or Rivet for an unlocked badge.</p>')}
function detail(id){const item=get(id);if(!item)return;const s=st.student,c=classroom(),isChar=['Species','Classes'].includes(item.type);let controls='';if(s){const owned=s.owned.includes(id),equipped=Object.values(s.equipped).includes(id)||s.race===id||s.job===id;
 if(isChar){const milestone=item.type==='Species'?c.milestoneRace:c.milestoneClass,can=level(s.xp,st.curve)>=milestone&&(c.changes||!(item.type==='Species'?s.race:s.job));controls=equipped?'<span class="tag">Selected</span>':can?btn('Confirm '+(item.type==='Species'?'species':'class'),'character',id,'primary'):'<p>Selection unlocks at level '+milestone+' or when changes reopen.</p>'}
 else if(owned&&item.slot)controls=equipped?'<span class="tag">Equipped</span>':btn('Equip '+e(item.name),'equip',id,'primary');else if(!owned&&page==='loot')controls=(s.boxes>0&&s.keys>0)?btn('Open crate · 1 key','redeem',id,'primary'):'<p>Earn a key and crate to claim this card.</p>';
 }
 modal(item.name,art(item)+rarity(item)+'<p>'+e(item.desc)+'</p>'+(item.ability?entry('Cosmetic ability',item.ability,icon('bolt')):'')+entry('Unlock condition',item.unlock,icon('key'))+(item.title?entry('Class title',item.title):'')+'<div class="actions">'+controls+'</div>');}
function floorDialog(n){const c=classroom(),f=floors[n-1];modal(f[0],'<img class="itemArt" src="/assets/floor-'+(n-1)+'.webp" alt="'+e(f[1])+'"><div class="eyebrow">Floor '+n+' / '+e(f[1])+'</div>'+entry('Academic objective',n===c.floor?c.objective:f[3],icon('target'))+entry('Optional quest',f[4],icon('flag'))+entry('Challenge · '+f[2],'Explain the solution and ask your teacher to verify it. Verified encounters award a seasonal souvenir.',icon('badge'))+dispatch(n===c.floor?'This floor is cleared for academic incidents. Please file all surprises alphabetically.':'Floor brief available for preview. The lift awaits teacher clearance.'))}
const selected=()=>({ids:[...ui.selected]});
const firstStudent=()=>ui.selected[0];
const project=()=>classroom().projects.includes(ui.project)?ui.project:classroom().projects[0];
function review(id){const x=st.custom.find(x=>x.id===id);modal(x.name,art(x)+entry(x.status,x.desc)+entry('Unlock',x.unlock)+entry('Audience','Grade '+x.grade+' · '+x.humor+' · '+x.theme)+'<div class="actions">'+(x.status!=='Published'?btn('Edit draft','edit',id):'')+btn(({Draft:'Approve',Approved:'Publish',Published:'Retire',Retired:'Return to draft'})[x.status],'publish',id,'primary')+'</div>')}
function csv(){const rows=[['Crawler','XP','Level','Keys','Crates'],...st.students.filter(k=>k.classId===ui.cid).map(k=>[k.name,k.xp,level(k.xp,st.curve),k.keys,k.boxes])];const b=new Blob([rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'});const url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='dungeon-404-'+ui.cid+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
async function click(a,v){
 switch(a){
 case 'nav':page=v;menu=false;ui.filter={};render();scrollTo(0,0);break;
 case 'menu':menu=!menu;render();break;case 'switch':switchDialog();break;case 'close':dialog.close();break;
 case 'prefs':modal('Terminal preferences',form('prefs',ck('Mute sound','mute',prefs.mute)+ck('Read announcements aloud when unmuted','voice',prefs.voice)+ck('Reduce animation','motion',prefs.motion),'Save preferences')+(actor.role==='admin'&&!secure?'<hr>'+btn('Reset fictional data','resetConfirm'):'')+'<p class="note">'+(secure?'Signed in to the isolated database.':'Device demo. Clearing browser storage removes this fictional run.')+'</p>');break;
 case 'resetConfirm':modal('Reset fictional workspace',form('reset',field('Type RESET to erase this device’s fictional run','confirm'),'Reset demo'));break;
 case 'identityTab':ui.identity=v;render();break;case 'codexTab':ui.codexType=v;ui.filter={};render();break;case 'lootTab':ui.lootType=v;ui.filter={};render();break;
 case 'suggest':{const pool=lib.filter(x=>x.type===v);detail(pool[Math.floor(Math.random()*pool.length)].id);break}
 case 'detail':detail(v);break;case 'floor':floorDialog(Number(v));break;
 case 'equip':case 'color':await action(a,a==='color'?{color:v}:{item:v});break;
 case 'redeem':case 'character':{const item=get(v),msg=await action(a,{item:v});modal(a==='redeem'?'Compensation delivered':'Identity issued','<div class="reward">'+art(item)+dispatch(a==='redeem'?'You received '+item.name+'. The packaging department would like its confetti back.':item.announcement||msg)+'</div><div class="actions">'+btn('Continue','close','','primary')+btn('Skip celebration','close')+'</div>');announce(msg);break}
 case 'seatClick':ui.selected=ui.selected.includes(v)?ui.selected.filter(x=>x!==v):[...ui.selected,v];render();break;
 case 'rosterMode':ui.mode=v;render();break;case 'selectAll':ui.selected=classroom().seats.slice();render();break;case 'clear':ui.selected=[];render();break;
 case 'swapSeats':await action('seat',{from:classroom().seats.indexOf(ui.selected[0]),to:classroom().seats.indexOf(ui.selected[1])});break;
 case 'xp':await action('xp',{...selected(),preset:Number(v)});break;case 'award':await action(v,selected());break;
 case 'grantDialog':modal('Award collectible',form('grant',sel('Card','item',lib.filter(x=>!['Floors','Events','Announcements','Bosses'].includes(x.type)).map(x=>[x.id,x.type+' · '+x.name])),'Grant to selected'));break;
 case 'newProject':modal('Add a project',form('project',field('Project name','name'),'Add project'));break;
 case 'help':{const k=st.students.find(x=>x.id===firstStudent());if(v==='toggle')await action('exempt',{student:k.id,enabled:!k.exempt});else await action(v==='undo'?'undoHelp':'help',{student:k.id,project:project(),exempt:v==='exempt',deduct:v==='deduct'});break}
 case 'override':await action('override',{student:firstStudent(),project:project(),entry:v});break;
 case 'inspect':{const k=st.students.find(x=>x.id===v);modal(k.name+' · Inventory',k.owned.map(id=>{let x=get(id);return x?entry(x.name,x.type,art(x,'tiny')):''}).join(''));break}
 case 'newDraft':case 'edit':{editing=a==='edit'?v:'';modal(a==='edit'?'Edit content':'New content',form('draft',studioFields(st.custom.find(x=>x.id===editing),lib),'Save draft'));break}
 case 'generate':modal('Template generator',form('generate',sel('Content type','type',types)+field('Theme','theme','Freight depot')+sel('Humor','humor',['Dry','Playful','Dramatic'])+sel('Rarity','rarity',tiers)+field('Number of drafts','count',3,'number','min="1" max="12"')+sel('Grade levels','grade',['6–8','6','7','8'])+field('Unlock condition','unlock','Teacher award')+field('Associated event','associated','General classroom activity'),'Generate drafts'));break;
 case 'review':review(v);break;case 'publish':await action('publish',{item:v});break;
 case 'eventProgress':await action('progress',{...selected(),event:v});break;case 'endEvent':await action('endEvent',{event:v});break;
 case 'projector':projecting=v;render();break;case 'endProjector':projecting=null;render();break;
 case 'archive':modal('Archive this season?',entry('Season history','This marks the season archived for all classes using it. Their records remain available.')+btn('Archive season','doArchive','','primary'));break;case 'doArchive':await action('archive');break;
 case 'csv':csv();break;case 'logout':token='';location.assign('/account');break;
 }
}
async function submit(name,f){
 const d=Object.fromEntries(new FormData(f));if(name==='switch'){actor=d.role==='student'?{role:'student',id:d.id}:{role:d.role,classes:['g6','g7','g8']};page=role()==='student'?'deck':'roster';menu=false;ui.selected=[];dialog.close();await refresh();return}
 if(name==='prefs'){Object.assign(prefs,{mute:!!d.mute,voice:!!d.voice,motion:!!d.motion});localStorage.setItem('d404-display',JSON.stringify(prefs));dialog.close();render();return}
 if(name==='filter'){ui.filter=d;render();return}if(name==='search'){ui.query=d.query;render();return}
 if(name==='login'){const res=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});let b=await res.json();if(!res.ok)throw Error(b.error);token=b.access_token;await refresh();return}
 if(name==='generate'){const count=Number(d.count);if(count<1||count>12)throw Error('Choose 1–12 drafts.');const base=st.custom.length;for(let i=0;i<count;i++){const k=base+i,n=['Provisional','Undercover','Ceremonial','Emergency','Spare','Interim'][k%6],obj=['Clip','Transmitter','Kettle','Memo','Switch','Trolley','Lamp'][Math.floor(k/6)%7];await action('draft',{...d,name:d.theme+' '+n+' '+obj+' '+(k+1),desc:({'Dry':'Recorded in triplicate. Two copies requested privacy.','Playful':'Arrived wearing a paper crown and asking for a parade.','Dramatic':'The shutters rose. The intercom gasped. A receipt emerged.'})[d.humor],art:'stamp-'+(k%30)},false)}dialog.close();notify(count+' drafts ready for review.');return}
 if(name==='draft'){await action(editing?'edit':'draft',{...d,item:editing});return}
 if(name==='settings'){for(const k of ['race','job','first','second','copper','bell','typing'])d[k]=Number(d[k]);d.changes=!!d.changes;d.ranks=!!d.ranks}
 if(name==='campaign')d.floor=Number(d.floor);if(name==='event'){d.target=Number(d.target);for(const k of ['start','end'])if(d[k])d[k]=new Date(d[k]).toISOString()}
 if(name==='grant')Object.assign(d,selected());if(name==='season'){d.carry=!!d.carry;if(!d.carry&&!confirm('Reset cosmetic progress for this class? Academic records and assistance history are preserved.'))return}await action(name,d);
}
async function run(fn){if(busy)return;busy=true;try{await fn()}catch(err){error(err.message)}finally{busy=false}}
document.addEventListener('click',ev=>{const b=ev.target.closest('button[data-act]');if(b)run(()=>click(b.dataset.act,b.dataset.val))});
document.addEventListener('submit',ev=>{const f=ev.target.closest('form[data-form]');if(f){ev.preventDefault();run(()=>submit(f.dataset.form,f))}});
document.addEventListener('change',ev=>{const k=ev.target.dataset.change;if(k){ui[k]=ev.target.value;if(k==='cid'){ui.selected=[];ui.project=null}render()}});
window.addEventListener('focus',()=>{if(st&&!busy&&!dialog.open)refresh().catch(err=>error(err.message))});
if(secure)shell.innerHTML='<main class="main">'+panel('Authenticated terminal',form('login',field('Email','email','','email')+field('Password','password','','password'),'Sign in')+'<p class="note">School accounts are closed. The public fictional demo is available at <a href="/">the crawler interface</a>.</p>')+'</main>';
else refresh().catch(err=>{shell.textContent='Could not open the fictional workspace. '+err.message});
