// Calendar operational engine only. No application runtime imports or migration modification.
// SQL emission is deliberately separate from execution: every write goes through the guarded wrapper.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const dir=path.join(root,'db/ops/calendar-catalog')
const files=fs.readdirSync(path.join(root,'db/migrations')).filter(x=>x.endsWith('.sql')).sort()
const pinned=Object.fromEntries(fs.readFileSync(path.join(dir,'MIGRATION_SHA256SUMS'),'utf8').trim().split('\n').map(l=>{const [h,n]=l.split(/\s+/);return [n,h]}))

const catalog=fs.readFileSync(path.join(dir,'catalog.sql'),'utf8').trim().replace(/;$/,'')
const quote=s=>"'"+String(s).replaceAll("'","''")+"'"
const sha=s=>createHash('sha256').update(s).digest('hex')
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
const die=m=>{throw new Error(m)}
const expected=n=>read(path.join(dir,n+'.json'))
const norm="set local search_path=pg_catalog,public; set local timezone='UTC'; set local datestyle='ISO, YMD'; set local intervalstyle='postgres'; set local extra_float_digits=3; set local bytea_output='hex';"
const tableQuery=(names=null)=>`select coalesce(jsonb_object_agg(tablename, (select jsonb_build_array((xpath('/row/n/text()',x))[1]::text,(xpath('/row/h/text()',x))[1]::text) from (select query_to_xml(format('select count(*) as n, encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(to_jsonb(t)::text,''UTF8'')),''hex''),'''' order by encode(sha256(convert_to(to_jsonb(t)::text,''UTF8'')),''hex'') collate "C"),''''),''UTF8'')),''hex'') as h from public.%I t',tablename),false,true,'') x) z)), '{}'::jsonb) from pg_tables where schemaname='public' and tablename<>'schema_migrations' ${names?' and tablename in ('+names.map(quote).join(',')+')':''}`
const ledger="select coalesce(jsonb_object_agg(name,to_char(applied_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')),'{}'::jsonb) from public.schema_migrations"
const accounts="select jsonb_build_object('summary',format('admin=%s teacher=%s team_teacher=%s student=%s',count(*) filter(where not is_demo and role='admin'),count(*) filter(where not is_demo and role='teacher'),count(*) filter(where not is_demo and role='team_teacher'),count(*) filter(where not is_demo and role='student')),'demo',count(*) filter(where is_demo),'unknown',count(*) filter(where role not in ('admin','teacher','team_teacher','student')),'admin',count(*) filter(where not is_demo and active and role='admin'),'teacher',count(*) filter(where not is_demo and active and role='teacher')) from public.app_users"
const seq="select coalesce(jsonb_object_agg(relname,(select jsonb_build_array((xpath('/row/n/text()',x))[1]::text,(xpath('/row/c/text()',x))[1]::text) from (select query_to_xml(format('select last_value as n,is_called as c from public.%I',relname),false,true,'') x) z)),'{}'::jsonb) from pg_class where relnamespace='public'::regnamespace and relkind='S'"
const identity="select jsonb_build_array(current_database(),current_user,(select oid::text from pg_database where datname=current_database()),(select system_identifier::text from pg_control_system()))"
const marker="select coalesce(obj_description('public.settings'::regclass,'pg_class'),'')"
const stateSQL=`select jsonb_build_object('catalog',(${catalog}),'tables',(${tableQuery()}),'ledger',(${ledger}),'sequences',(${seq}),'accounts',(${accounts}),'marker',(${marker}),'identity',(${identity}))`
function psql(sql,url=process.env.DATABASE_URL) {
 if(!url) die('no connection URL')
 const r=spawnSync('psql',[url,'-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',maxBuffer:32*1024*1024})
 if(r.status!==0) die('PostgreSQL refused operation: '+(r.stderr||'connection failed').replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted URL]').trim())
 return r.stdout.trim()
}
function snapshot(gate=false){return JSON.parse(psql('begin read only;\n'+norm+'\n'+(gate?"do $$ begin if not pg_try_advisory_xact_lock(404001) then raise exception 'migration still active; cannot reconcile'; end if; end $$;\n":'')+stateSQL+';\ncommit;'))}
function validate(s,n,mode='production') {
 if(![22,25,28].includes(n)) die('unsupported ledger state')
 const want=expected(n)
 if(!equal(s.catalog,want)) {
  const diff=[...new Set([...Object.keys(s.catalog),...Object.keys(want)])].filter(k=>!equal(s.catalog[k],want[k]))
  die('exact catalog mismatch: '+diff.slice(0,12).join(', ')+(diff.length>12?' (+'+(diff.length-12)+' more)':''))
 }
 if(!equal(Object.keys(s.ledger).sort(),files.slice(0,n))||Object.values(s.ledger).some(x=>typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(x))) die('exact migration ledger names differ')
 if(s.identity[1]!=='postgres') die('database owner must be postgres; no owner substitution')
 if(mode==='production' && (!s.marker.startsWith('dungeon404:production')||s.accounts.demo||s.accounts.unknown||!s.accounts.admin||!s.accounts.teacher)) die('production marker or active staff/account guard failed')
 if(mode==='fictional' && (s.marker.startsWith('dungeon404:production') || !s.accounts.demo && Object.values(s.accounts).some(v=>typeof v==='number'&&v>0)||!/^admin=0 teacher=0 team_teacher=0 student=0$/.test(s.accounts.summary))) die('fictional account guard failed')
 return s
}
function checkUrl(raw,kind,rootCert) {
 if(raw.includes('atizmtqwmhjtdhqqduya')) die('that is the OASIS project')
 const u=new URL(raw)
 if(!['postgres:','postgresql:'].includes(u.protocol)||u.hash||!u.username||!/^\/[A-Za-z0-9_-]+$/.test(u.pathname)||/[\r\n\0]/.test(decodeURIComponent(u.username)+decodeURIComponent(u.password))) die('invalid connection URL')
 const opts=[...u.searchParams.keys()]
 if(opts.some(k=>k!=='sslmode')||opts.length>1) die('ambiguous connection parameters refused (hostaddr, service, options and alternate routes not permitted)')
 let mode=u.searchParams.get('sslmode')
 if(kind==='hosted'){
  const ref='jlcadmjgqupqjjjfajma'
  const direct=u.hostname==='db.'+ref+'.supabase.co'&&u.username==='postgres'
  const pool=/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&u.username==='postgres.'+ref
  if(!(direct||pool)||u.pathname!=='/postgres'||(u.port&&u.port!=='5432')||!u.password) die('connection string identifies an unapproved project or endpoint')
  if(mode&&mode!=='verify-full') die('TLS requires sslmode=verify-full')
  if(!rootCert||!fs.existsSync(rootCert)||!fs.statSync(rootCert).isFile()) die('D404_TLS_ROOT_CERT must name a trusted CA bundle')
  u.searchParams.set('sslmode','verify-full');u.searchParams.set('sslrootcert',path.resolve(rootCert))
 }else if(kind==='local'){
  if(!['127.0.0.1','localhost'].includes(u.hostname)||!u.port||u.username!=='postgres') die('D404_TEST_DATABASE_URL must point at localhost with explicit port')
  if(mode&&mode!=='verify-full'&&mode!=='disable') die('local TLS must use verify-full or explicit disable')
  if(mode==='verify-full'){
   if(!rootCert||!fs.existsSync(rootCert)||!fs.statSync(rootCert).isFile()) die('local TLS CA missing')
   u.searchParams.set('sslrootcert',path.resolve(rootCert))
  }else u.searchParams.set('sslmode','disable')
 }else die('unknown route')
 return u.toString()
}
function durable(p,obj) {
 const fd=fs.openSync(p+'.new','wx',0o600)
 try{fs.writeFileSync(fd,JSON.stringify(obj,null,2)+'\n');fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 fs.renameSync(p+'.new',p);const d=fs.openSync(path.dirname(p),'r');try{fs.fsyncSync(d)}finally{fs.closeSync(d)}
}
const hashSnapshot=s=>sha(JSON.stringify(canonical(s)))
function opFor(pre,n,mode,receiptDigest,target){
 validate(pre,n,mode)
 const stamp=new Date().toISOString().replace(/\.(\d{3})Z$/,'.$1000Z')
 const op={id:randomUUID(),stamp,start:n,mode,target,receiptDigest,preHash:hashSnapshot(pre),phase:'MIGRATING'}; op.postHash=hashSnapshot(expectedPost(pre,op)); return op
}
const assertion=(expr,v,label)=>`do $guard$ begin if (${expr}) is distinct from ${quote(JSON.stringify(v))}::jsonb then raise exception '${label}'; end if; end $guard$;\n`
function expectedPost(pre,op){
 const want=expected(28), tables={...pre.tables}, sequences={...pre.sequences}, le={...pre.ledger}
 for(const k of Object.keys(want))if(k.startsWith('relation:')&&want[k][0]==='r'&&k!=='relation:schema_migrations'&&!(k.slice(9) in tables))tables[k.slice(9)]=['0',sha('')]
 for(const k of Object.keys(want))if(k.startsWith('sequence:')&&!(k.slice(9) in sequences))sequences[k.slice(9)]=[String(want[k][1]),'false']
 for(const f of files.slice(op.start))le[f]=op.stamp
 return {...pre,catalog:want,tables,sequences,ledger:le}
}
function verifyOp(pre,op){validate(pre,op.start,op.mode);if(op.preHash!==hashSnapshot(pre)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(op.stamp)||!op.id||op.phase!=='MIGRATING'||op.postHash!==hashSnapshot(expectedPost(pre,op)))die('durable operation identity mismatch')}
function txSql(pre,op){
 if(!equal(files,Object.keys(pinned).sort()))die('migration files not exactly pinned')
 const migrationBytes=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,'db/migrations',f))])); for(const f of files)if(sha(migrationBytes[f])!==pinned[f])die('migration bytes differ: '+f)
 verifyOp(pre,op);const post=expectedPost(pre,op)
 // Lock the existing tables before reading any operational state. NOWAIT prevents waiting on live writers.
 const locks=Object.keys(pre.tables).concat('schema_migrations').sort().map(t=>'public."'+t.replaceAll('"','""')+'"').join(',')
 return 'begin;\n'+norm+"\nset local lock_timeout='5s'; set local statement_timeout='15min';\n"+
 "do $$ begin if not pg_try_advisory_xact_lock(404001) then raise exception 'another migration/operator is active'; end if; end $$;\n"+
 'lock table '+locks+' in access exclusive mode nowait;\n'+
 assertion(stateSQL,pre,'locked pre-state differs from prepared exact state')+
 'set local search_path=public,pg_catalog;\n'+
 files.slice(op.start).map(f=>migrationBytes[f].toString('utf8')+'\ninsert into public.schema_migrations(name,applied_at) values ('+quote(f)+','+quote(op.stamp)+'::timestamptz);\n').join('')+
 norm+'\n'+assertion(stateSQL,post,'transaction post-state differs from expected exact state')+
 "do $$ begin if exists(select 1 from pg_locks where database=(select oid from pg_database where datname=current_database()) and relation in (select oid from pg_class where relnamespace='public'::regnamespace) and not granted and pid<>pg_backend_pid()) then raise exception 'concurrent application or administrative lock waiter; maintenance gate violated'; end if; end $$;\ncommit;\n"
}
function reconcile(pre,op,live){verifyOp(pre,op);if(equal(pre,live))return 'NOT_COMMITTED';if(equal(expectedPost(pre,op),live))return 'COMMITTED';return 'UNKNOWN'}
export {checkUrl,expectedPost,opFor,reconcile,snapshot,txSql,validate,hashSnapshot,durable,equal,psql}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{
 const [cmd,a,b,c,d,e]=process.argv.slice(2)
 if(cmd==='url') console.log(checkUrl(fs.readFileSync(0,'utf8'),a,process.env.D404_TLS_ROOT_CERT))
 else if(cmd==='catalog-reference') console.log(psql('begin read only;'+norm+catalog+';commit;'))
 else if(cmd==='snapshot'){const s=snapshot();validate(s,Number(a),b);console.log(JSON.stringify(s))}
 else if(cmd==='diagnostic'){const s=snapshot();validate(s,Object.keys(s.ledger).length,a);console.log('Exact catalog and staff diagnostic passed, '+Object.keys(s.ledger).length+' files; NOT operational approval.')}
 else if(cmd==='operation'){const pre=read(a),op=opFor(pre,Number(b),c,d,e);durable(process.env.D404_OPERATION_FILE,op)}
 else if(cmd==='sql') process.stdout.write(txSql(read(a),read(b)))
 else if(cmd==='reconcile'){const pre=read(a),op=read(b);console.log(reconcile(pre,op,snapshot(true)))}
 else if(cmd==='compare'){const a1=read(a),b1=read(b);delete a1.identity;delete b1.identity;if(!equal(a1,b1))die('restored copy differs from exact prepared state')}
 else if(cmd==='digest') console.log(hashSnapshot(read(a)))
 else die('unknown calendar operation command')
 }catch(e){console.error('STOP: '+e.message);process.exitCode=1}
}
