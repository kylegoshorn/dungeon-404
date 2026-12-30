// Read-only diagnostic for the disposable historical fixture ONLY.
// Use: node calendar-catalog-diagnostic.mjs PACKAGE_ROOT CLUSTER_DIR PORT DB EXPECTED_STATE
// No database URL, password, hosted target, production records, or DDL.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
const stop = m => { console.error('STOP: '+m); process.exit(1) }
const [root, suppliedCluster, port, db, count, ...extra] = process.argv.slice(2)
if (extra.length || !root || !suppliedCluster || !/^[0-9]{1,5}$/.test(port || '') || +port < 1024 || +port > 65535 ||
    !['base22','prod','january','already'].includes(db) || !['22','25','28'].includes(count)) stop('invalid disposable diagnostic arguments')
let cluster, ref, catalog
try {
  cluster = fs.realpathSync(suppliedCluster)
  if (!/^\/(?:private\/)?tmp\/d404-calendar-upgrade\.[A-Za-z0-9]+\/cluster$/.test(cluster)) stop('not a disposable rehearsal cluster path')
  if (fs.readFileSync(path.join(cluster,'PG_VERSION'),'utf8').trim() !== '17') stop('not a PostgreSQL 17 cluster')
  const pid = fs.readFileSync(path.join(cluster,'postmaster.pid'),'utf8').split('\n')
  if (pid[1] !== cluster || pid[3] !== port || !/^\d+$/.test(pid[0])) stop('cluster identity or port mismatch')
  const dir = path.join(root,'db/ops/calendar-catalog')
  ref = JSON.parse(fs.readFileSync(path.join(dir,count+'.json'),'utf8'))
  catalog = fs.readFileSync(path.join(dir,'catalog.sql'),'utf8').trim().replace(/;$/,'')
} catch { stop('cannot verify local disposable cluster or read pinned catalog files') }
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^PG/.test(k) && !['DATABASE_URL','D404_TEST_DATABASE_URL','TEST_DATABASE_URL'].includes(k)))
env.HOME = path.join(cluster,'..','home')
env.PGPASSFILE = '/dev/null'
env.PGSERVICEFILE = '/dev/null'
env.PGCONNECT_TIMEOUT = '5'
const q = v => "'"+v.replaceAll("'","''")+"'"
const sql = `begin transaction read only;
set local search_path=pg_catalog,public; set local timezone='UTC'; set local datestyle='ISO, YMD'; set local intervalstyle='postgres'; set local extra_float_digits=3; set local bytea_output='hex';
do $$ begin
if current_setting('data_directory') <> ${q(cluster)} or current_database() <> ${q(db)} or current_user <> 'postgres' or inet_server_addr() <> '127.0.0.1'::inet or inet_server_port() <> ${port} or current_setting('transaction_read_only') <> 'on' or current_setting('server_version_num')::int/10000 <> 17 then
raise exception 'disposable read-only identity check failed'; end if; end $$;
select jsonb_build_object(
 'locale', (select jsonb_build_object('encoding',pg_encoding_to_char(encoding),'provider',datlocprovider,'collation',datcollate,'ctype',datctype,'locale',datlocale,'collation_version',datcollversion) from pg_database where datname=current_database()),
 'schema', (select jsonb_build_object('owner',nspowner::regrole::text,'rawAcl',nspacl::text,'effectiveAcl',coalesce(nspacl,acldefault('n',nspowner))::text) from pg_namespace where nspname='public'),
 'explicitCOrderedAcl', (select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text collate "C"),'[]'::jsonb) from (select grantor::regrole::text,case when grantee=0 then 'PUBLIC' else grantee::regrole::text end grantee,privilege_type,is_grantable from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) where nspname='public') x),
 'defaultAclCount', (select count(*) from pg_default_acl where defaclnamespace in (0,'public'::regnamespace)),
 'catalog', (${catalog})
);
commit;`
const proc = spawnSync('psql',['-h','127.0.0.1','-p',port,'-U','postgres','-d',db,'-w','-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',maxBuffer:32*1024*1024,env})
if (proc.status !== 0) stop('local read-only query failed (raw error intentionally withheld)')
let a
try { a = JSON.parse(proc.stdout.trim()) } catch { stop('invalid diagnostic response') }
const canonical = x => Array.isArray(x) ? x.map(canonical) : x && typeof x==='object' ? Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])) : x
const eq = (a,b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b))
const ord = a => a.map(x=>JSON.stringify(canonical(x))).sort()
const keys = [...new Set([...Object.keys(a.catalog),...Object.keys(ref)])].sort()
const differingKeys = keys.filter(k=>!eq(a.catalog[k],ref[k]))
const expected = ref['schema:public'], observed = a.catalog['schema:public']
if (!Array.isArray(expected) || !Array.isArray(observed) || !Array.isArray(expected[1]) || !Array.isArray(observed[1])) stop('public schema missing or malformed')
const sha = x => createHash('sha256').update(JSON.stringify(canonical(x)) ?? 'undefined').digest('hex')
// Only public schema roles/privileges and database locale are displayed. No table rows,
// passwords, URL, function bodies, or other object definitions. Do not use against real DBs.
console.log(JSON.stringify({database:db,expectedState:+count,readOnly:true,locale:a.locale,schema:a.schema,
 publicSchema:{expected,observed,ownerEqual:expected[0]===observed[0],orderedAclEqual:eq(expected[1],observed[1]),aclMultisetEqual:eq(ord(expected[1]),ord(observed[1])),explicitCOrderedAcl:a.explicitCOrderedAcl,explicitCMatchesExpected:eq(expected[1],a.explicitCOrderedAcl)},
 defaultAclCount:a.defaultAclCount,expectedDefaultAclKeys:Object.keys(ref).filter(k=>k.startsWith('default-acl:')),observedDefaultAclKeys:Object.keys(a.catalog).filter(k=>k.startsWith('default-acl:')),
 catalogExactMatch:differingKeys.length===0,differingKeys,otherDifferenceHashes:differingKeys.filter(k=>k!=='schema:public').map(k=>({key:k,expectedSha256:sha(ref[k]),actualSha256:sha(a.catalog[k])}))},null,2))
// A mismatch is reported, not accepted; this diagnostic never authorizes any operation.
