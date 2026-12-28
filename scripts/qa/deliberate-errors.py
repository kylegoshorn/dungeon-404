# Deliberate errors: each one breaks the code in ONE place (in a separate working copy, never here) and expects a test to fail.
#   python3 scripts/qa/deliberate-errors.py rules                     rules, texts, settings (no database)
#   TEST_DATABASE_URL=… python3 scripts/qa/deliberate-errors.py plans   prepared rules of later sprints
#   TEST_DATABASE_URL=… python3 scripts/qa/deliberate-errors.py db      awards, evidence, catch-up on PostgreSQL 17
# Two more numbers split the work: `db 0 8` runs part 0 of 8. Several parts may run at the same time.
import os,shutil,subprocess,sys,re,tempfile
REPO=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); S=tempfile.mkdtemp(prefix='d404-errors-')
R='src/lib/achievements/rules.ts'; W='src/lib/achievements/weeks.ts'; E='src/lib/achievements/engine.ts'; V='src/lib/achievements/evidence.ts'; C='src/lib/achievements/catch-up.ts'; K='src/lib/achievements/control.ts'; Y='src/lib/achievements/typing.ts'; G='src/lib/game/engine.ts'; T='src/lib/achievements/settings.ts'; TA='src/app/actions/teacher.ts'; X_='src/lib/cfu/cancel.ts'; B='src/lib/achievements/bell-guard.ts'; D='src/lib/achievements/bounded.ts'
rules=[
(R,'grade 6 steady without typing',' && !w.typingOpen',''),
(R,'grade 6 judged by Bell Work',"if (e.grade === '6th') return [...typingDuties(e, quarter), ...checks]",''),
(R,'typing judged before the week is over',"|| date > quarter.through ||",'||'),
(R,'typing after a week away counts as missed',' || 2 * daysOut(e, w.days) > w.days.length) return []',') return []'),
(R,'grade 6 full week ignores lesson checks','work = six ? all.filter(d => d.week === w.week) : open','work = open'),
(R,'share badges awarded before the end','earned = over && of >= least','earned = of >= least'),
(R,'no free miss for Full Diagnostics',' of ${held.length} lesson checks.`, 1)',' of ${held.length} lesson checks.`)'),
(R,'two correct questions are enough for the epic badge','informedLeast: 12','informedLeast: 1'),
(R,'mini-challenge badge from one challenge','miniLeast: 2','miniLeast: 1'),
(R,'mini-challenge badge before the quarter ends','miniOk = over && ','miniOk = '),
(R,'a mini-challenge nobody held is owed at the end','miniOpen = quarter.final ? 0 : mini.length - minis.length','miniOpen = mini.length - minis.length'),
(R,'goal rises when few checks were held','Math.min(goal, Math.max(1, Math.ceil(share * offered - 1e-9)))','Math.max(1, Math.ceil(share * offered - 1e-9))'),
(R,'grade 6 needs eight steady weeks',"'6th': 7,","'6th': 8,"),
(R,'grades 7 and 8 need only seven',"'7th': 8, '8th': 8","'7th': 7, '8th': 7"),
(R,'Steady Quarter ignores short quarters','clamp(Math.floor((most * can) / 10 + 1e-9), Math.min(most, stride + 1), most)','most'),
(R,'an absent day breaks the week',"e.marks[date] !== 'absent' && e.marks[date] !== 'excused'","e.marks[date] !== 'excused'"),
(R,'an excused day breaks the week',"e.marks[date] !== 'absent' && e.marks[date] !== 'excused'","e.marks[date] !== 'absent'"),
(R,'work from before joining is owed','week.has(date) && date >= e.joined &&','week.has(date) &&'),
(R,'Quarter Archive Sealed before the quarter ends','over && sealed.ok','sealed.ok'),
(R,'Quarter Archive Sealed from one week','sealedLeast: 4','sealedLeast: 1'),
(R,'one week alone is a world','worldLeast: 2','worldLeast: 1'),
(R,'an open review flag counts as done',"b.flagged ? 'waiting' : 'done'","'done'"),
(R,'an approved zero counts as done',"!b.answer || b.zero ? 'missed'","!b.answer ? 'missed'"),
(R,'zero opportunities show a finished bar','earned = offered && have >= target','earned = have >= target'),
(R,'an empty quarter counts as over',"over = ws.length > 0 && ws.every(w => w.finished)\n  const recognized","over = ws.every(w => w.finished)\n  const recognized"),
(R,'an empty quarter counts as over (quarterly badges)',"quarterlyId(quarter.id, key), over = ws.length > 0 && ","quarterlyId(quarter.id, key), over = "),
(R,'a full week from a single Bell Work','fullWeekLeast: 2','fullWeekLeast: 1'),
(R,'two recognitions on one day count twice',"const days = (reason: string) => [...new Set(e.reasons.filter(r => r.reason === reason && r.date <= quarter.through).map(r => r.date))].sort()","const days = (reason: string) => [...Array(9)].flatMap(() => e.reasons.filter(r => r.reason === reason && r.date <= quarter.through).map(r => r.date)).sort()"),
(R,'a week without any trace counts against the student','away: out || silent','away: out'),
(T,'an approval without its quarter is accepted',"at && typeof next.from === 'string' && UUID.test(next.from) ?","at ?"),
(T,'damaged settings switch something on','on: r.on === true','on: !!r.on'),
(T,'boss badges can be stored as switched on','SWITCHES.filter(k => Object.hasOwn(badges, k)).map','Object.keys(badges).map'),
(W,'holidays count as class days','&& !closed.has(d)',''),
(TA,'the general settings page can switch achievements','...patch, achievements: current.achievements,','...patch,'),
]
A='awards'; N='concurrency'; U='catch-up'; P='pages'; X='corrections'
db=[
(E,'no lock while awarding (a correction in between is missed)',"if (!(await q.query('select 1 from students where user_id = $1 for update skip locked', [studentId])).length) throw new Deferred('The student is busy')",'',N,'in the very moment'),
(E,'waits in line for a busy student','for update skip locked','for update',X,'every student is busy'),
(E,'a badge taken back is given again by the run',"&& !revoked.has(`${studentId} ${p.id}`)",'',A,'undo after the award'),
(E,'the switch of a single badge is ignored','isOn(c.settings, switchOf(p.id))','c.settings.on',A,'own switch'),
(E,'the master switch is ignored',"if (!c.settings.on) return { ...out, stopped: true }",'',A,'delivered state'),
(E,'switching off does not stop a running run',"if (!now.on || now.version !== c.settings.version) return 'switches'","",N,'switching off in the middle'),
(E,'evidence is not read again behind the lock',"const { list } = await due(q, { ...c, settings: now }, [studentId]), got","const list = (globalThis as any).plan.filter((x: Due) => x.studentId === studentId) as Due[], got",N,'between planning and writing'),
(E,'one failing student ends the run',"out.failed++; console.error(","throw e; console.error(",N,'one student failing'),
(E,'one message for each badge instead of one','if (!got.length) return { awarded: 0, more: false }','if (!got.length) return { awarded: 0, more: false }\n    for (const r of got.slice(1)) await tell(q, studentId, c.room.grade, [r], false)',N,'eight runs'),
(E,'an approval moves on to a later quarter',"next.from !== previousId ? 'approved for another quarter' : ",'',X,'given in another quarter'),
(E,'an unused approval stays for a later quarter',"await writeSettings(q, { ...a, next: null, version: a.version + 1 })\n    await audit","await audit",A,'an approval belongs'),
(E,'asking again starts the same quarter again','if (!next || quarterOpened(a, seasonId)) return null','if (quarterOpened(a, seasonId) && !next) await writeSettings(q, { ...a, version: a.version + 1 })\n  if (!next) return null',X,'asking again'),
(C,'a visit starts approved quarter badges','const classes = await classRows(q), day','if (a.next) { const s = (await readSeasons(q)).find(x => x.active); if (s) await (await import(\'./engine.ts\')).startQuarterBadges(q, s.id, a.next.from) }\n    const classes = await classRows(q), day',X,'editing the dates'),
(E,'quarter badges start while everything is off'," : !a.on ? 'automatic achievements were off' : null",' : null',A,'an approval belongs'),
(E,'quarterly titles can drop from boxes',"j({ lootable: false, quarterly: s.id })","j({ quarterly: s.id })",A,'ten quarterly badges'),
(E,'automatic badges give XP','if (!got.length) return { awarded: 0, more: false }',"if (!got.length) return { awarded: 0, more: false }\n    await q.query('update students set xp = xp + 5 where user_id = $1', [studentId])",A,'ten quarterly badges'),
(E,'one badge row for all quarters',"$1,'achievement',$2,$3,$4,$5::jsonb,'published','library',$6","'ach-ch-'||right($1,8),'achievement',$2,$3,$4,$5::jsonb,'published','library',$6",A,'ten quarterly badges'),
(G,'the title of a quarterly badge turns into salvage','if (ach.data?.reward && ach.data.quarterly)','if (false)',A,'ten quarterly badges'),
(G,'the title stays when the badge is taken back',"and a.data->>'quarterly' is not null and i.student_id","and false and i.student_id",A,'ten quarterly badges'),
(G,'the old Bell Work check awards beside the new one','if (managed(auto ??= await getConfig(q), c.id)) break;','',A,'one owner'),
(G,'the same badge twice for one student (both safeguards removed)',"values ($1,$2,$3,$4) on conflict do nothing returning achievement_id'","values ($1,$2,$3,$4) on conflict (student_id, achievement_id) do update set note = excluded.note returning achievement_id'",N,'by hand in the same moment'),
(V,'undone Quick XP still counts',"x.delta > 0 and x.undone_at is null and x.reverses_id is null`, [ids, [...REASONS]]","x.delta > 0 and x.reverses_id is null`, [ids, [...REASONS]]",A,'quick XP reasons'),
(V,'a student can create a recognition',"join app_users a on a.id = x.actor_id and a.role in ('teacher','admin')\n    where x.student_id = any($1::uuid[]) and x.reason","left join app_users a on a.id = x.actor_id\n    where x.student_id = any($1::uuid[]) and x.reason",A,'quick XP reasons'),
(V,'blank Bell Work answers count',"or regexp_replace(r.response, $3, '', 'g') = ''","or $3 = ''",A,'blank answers'),
(V,'an approved zero counts as a valid answer','if (x.answer && !x.flagged && !x.zero &&','if (x.answer && !x.flagged &&',A,'approved zero'),
(V,'a flagged answer counts at once','if (x.answer && !x.flagged && !x.zero &&','if (x.answer && !x.zero &&',A,'submissions count'),
(V,'cancelled lesson checks count',' and coalesce(l.objective_set_id, l.id)::text not in (${CANCELLED_CHECKS})','',X,'the teacher cancels'),
(V,'low participation cancels by itself again',"having bool_and(l.status in ('closed','archived'))","having bool_and(l.status in ('closed','archived')) and 3 * (select count(distinct y.student_id) from live_responses y where y.question_id = any(array_agg(l.id))) >= (select count(distinct y.student_id) from live_roster y where y.question_id = any(array_agg(l.id)))",X,'three classmates absent'),
(X_,'the first decision about a check wins','order by entity_id, id desc','order by entity_id, id asc',X,'the teacher cancels'),
(X_,'pressing cancel twice is recorded twice','if (now === cancelled) return','if (false) return',X,'the teacher cancels'),
(X_,'absent students make a check look ignored','(x.answered or not x.away))','(x.answered or true))',X,'three classmates absent'),
(X_,'a cancelled check stays open for students',"if (m.status !== 'archived') await control","if (false) await control",X,'are not cancelling'),
(V,'earlier quarters lose typing weeks','if (seasons.length) goals.push','if (false) goals.push',X,'six finished weeks'),
(V,'a week in both places counts twice','byWeek.set(`${t.season} ${t.monday}`','byWeek.set(`${t.season} ${t.monday} again`',X,'the same week in both places'),
(V,'week 1 of two quarters is one week','byWeek.set(`${t.season} ${t.monday}`','byWeek.set(`${t.monday}`',X,'the same week in both places'),
(V,'a missed confirmation is ignored','for (const t of typed.get(id) ?? []) byWeek',"for (const t of typed.get(id) ?? []) if (t.status === 'complete') byWeek",X,'decides about its week'),
(V,'an excused week counts as finished',"all.filter(t => t.status === 'complete').length","all.filter(t => t.status !== 'missed').length",X,'decides about its week'),
(V,'open lesson checks count',"having bool_and(l.status in ('closed','archived'))",'',A,'lesson checks'),
(V,'a typing goal nobody verified counts',"case when p.verified_by is null then null else p.status end as status","p.status as status",A,'typing objectives'),
(V,'a mini-challenge of one student counts for the whole class','status: x.verified && x.verified > today ? null : x.status, held',"status: x.held ? 'complete' : x.status, held",A,'grades 7 and 8 from real records'),
(V,'an older typing confirmation wins','order by a.id`, [ids, TYPING_CONFIRM]','order by a.id desc`, [ids, TYPING_CONFIRM]',A,'the same six badges'),
(V,'titles count as new finds',"and i.source not like 'achievement:%'",'',A,'a new quarter'),
(V,'school closures count as class days','kind = any($2::text[])',"kind = any($2::text[]) and false",A,'calendar'),
(V,'XP of the old quarter counts in the new one',"x.created_at >= span.\"from\" and x.created_at < span.\"to\" group by 1`, [ids, quarter.id]), (e, x) => { e.xp","x.created_at < span.\"to\" group by 1`, [ids, quarter.id]), (e, x) => { e.xp",A,'a new quarter'),
(Y,'typing can be confirmed before the week is over',"if (!w || !w.ready)","if (!w)",A,'one confirmation for the class'),
(Y,'a second click writes a second record',"if (w.confirmed && w.students.every(s => s.status === input.students[s.id])) return { changed: false }","",A,'one confirmation for the class'),
(Y,'short weeks ask for the full fifteen minutes','minutes: MINUTES_PER_DAY * days.length','minutes: 15','rules','three minutes for each class day'),
(K,'any teacher can change the shared switches',"await mayControl(q, user)\n  const a","const a",A,'switches: only'),
(K,'boss badges can be switched on',"if (!SWITCHES.includes(key)) throw","if (false) throw",A,'switches: only'),
(K,'a badge can be taken back without a reason',"if (t.length < 3) throw","if (false) throw",A,'undo after the award'),
(K,'a teacher corrects students of another teacher',"const why = reasonOf(note); await assertStudents(q, user, [studentId])\n  if (!ours(achievementId)) throw new GameError('Unknown badge')\n  if (!(await revoke","const why = reasonOf(note)\n  if (!ours(achievementId)) throw new GameError('Unknown badge')\n  if (!(await revoke",A,'undo after the award'),
(C,'runs while Bell Work is open','return day.bellOpen ? null : {','return {',X,'the whole ordinary window'),
(C,'a teacher can start a check during Bell Work','if (day.bellOpen) throw new GameError(BELL_FIRST)','',X,'the whole ordinary window'),
(B,'only the time until the deadline is protected',"s.closes_at >= t.now - interval '${BELL_TAIL_MS} milliseconds')\n","s.deadline >= t.now - interval '${BELL_TAIL_MS} milliseconds')\n",X,'the whole ordinary window'),
(B,'individual windows are not protected',"or exists (select 1 from own where own.closes_at","or exists (select 1 from own where false and own.closes_at",X,'an approved longer time'),
(B,'a makeup of an earlier day is not protected','r.closes_at >= t.now','s.instructional_date = t.now::date and r.closes_at >= t.now',X,'a makeup session'),
(B,'one long individual window stops everybody for days',"own.closes_at < (((own.now at time zone","own.closes_at < 'infinity' and own.now < (((own.now at time zone",X,'over several days'),
(E,'a student with an open window is evaluated',"if (b?.mine) throw","if (false) throw",X,'over several days'),
(E,'Bell Work is not asked again behind the locks',"    await bellFirst(q)\n    const { list }","    const { list }",X,'opened between'),
(E,'Bell Work is not asked again before saving',"    await bellFirst(q) // opened","    // opened",X,'opened between'),
(D,'no limit for lock waits','String(LOCK_MS), String(limit',"'0', String(limit",X,'limits: a lock'),
(D,'no limit for statements','String(limit.statement ?? STATEMENT_MS)',"'0'",X,'limits: a lock'),
(D,'a frozen server function keeps its locks','String(SILENT_MS)]',"'0']",X,'limits: a lock'),
(C,'a broken-off evaluation blocks for ever','RUNNER_SECONDS = 30','RUNNER_SECONDS = 86400',X,'broke off frees'),
(C,'a finished evaluation keeps its place','} finally { await drop(db, mine.runner) }\n  }','} finally { }\n  }',X,'broke off frees'),
(C,'unfinished work waits for the lease','if (r && r.left && !r.failed) await drop','if (false && r && mine.job) await drop',X,'every student is busy'),
(C,'runs during the class','if (inClass(day, job.classroomId)) continue','',U,'its own period is still'),
(C,'planned Bell Work of other classes is not seen',"windows.filter(w => w.row.campaign_grade !== '6th')","windows.filter(w => false)",U,'any other class'),
(C,'two visits do the same work (both safeguards removed)',"if (!lock.ok || await running(q, now)) return 'busy'",'',U,'many visits'),
(C,'a job that keeps failing is tried forever','if (r.recent || r.all >= MOST_TRIES)','if (r.recent)',U,'breaks off'),
(C,'an unfinished run is marked as finished','done = !r.failed && !r.left && !r.stopped','done = true',X,'every student is busy'),
(C,'a changed switch waits until tomorrow',"(m.version === String(a.version) || !season.active)","true",U,'changed switch'),
(C,'corrections after the quarter are ignored','(final ? m.final : m.through >= moment.through)','m.through >= season.endsOn! || m.through >= moment.through',U,'after the quarter'),
(C,'today counts before the class is over','through: over ? d.today : addDays(d.today, -1)','through: d.today',U,'without a schedule'),
]
PA='tests/prepared/progression/available.ts'; PB='tests/prepared/progression/boss.ts'; PW='tests/prepared/progression/weeks.ts'; PL='tests/prepared/progression/ledger.ts'
plans=[
(W,'break week uses up a week','if (days.length) weeks.push','weeks.push'),
(W,'the week opens on Tuesday','opens: monday < q.start ? q.start : monday','opens: monday < q.start ? q.start : addDays(monday, 1)'),
(PW,'a correction takes an opened week back','Math.max(started, Math.min(opened, of))','started'),
(PW,'the override never ends','&& today <= override.until',''),
(PW,'every old week is announced',"announce: n === upTo && s.phase === 'active' })\n    const","announce: true })\n    const"),
(PW,'an override may last for months',"if (o.until > addDays(mondayOf(today), 13)) throw Error('An override can last until the end of next week. Extend it when needed.')",''),
(PW,'a hold does not hold','Math.min(calendar, Math.max(s.week, opened))','calendar'),
(W,'boss days are ignored','const usable = wished[0] >= 1','const usable = false && wished[0] >= 1'),
(PA,'ungraded counts as zero',"if (r.status === 'pending') { pending += o.max; continue }","if (r.status === 'pending') { available += o.max; continue }"),
(PA,'excused counts as open',"if (r.status === 'excused') continue","if (r.status === 'excused') { pending += o.max; continue }"),
(PA,'withdrawn work still counts','all.filter(o => !o.cancelled &&','all.filter(o => true &&'),
(PA,'exit ticket pays below 100 percent','return points >= o.max ? RULES.exitPerfect : 0','return points >= .9 * o.max ? RULES.exitPerfect : 0'),
(PA,'exit ticket below 100 percent is worth nothing for the goal','worth += o.max * quality(o, r.points)','worth += xpFor(o, r.points)'),
(PA,'goal reached although open work can take it back','((p.strength ?? 0) * p.available) / possible','(p.strength ?? 0)'),
(PA,'a goal without any work is reached','reached: possible > 0 && sure >= share - 1e-9','reached: possible === 0 || sure >= share - 1e-9'),
(PA,'the full XP are booked again','delta = to - (booked[o.id] ?? 0)','delta = to'),
(PA,'excusing work takes XP back',"if (r?.status !== 'graded') return []\n    const to = xpFor(o, r.points)","const to = r?.status === 'graded' ? xpFor(o, r.points) : 0"),
(PA,'a lower corrected grade is ignored','return delta === 0 ? []','return delta <= 0 ? []'),
(PA,'bonus counts class work','Math.max(0, o.total - quarter.earned)','o.total'),
(PA,'more than 25 XP Bell Work a week','Math.min(RULES.bellWeekCap, onTime * RULES.bellOnTime)','onTime * RULES.bellOnTime'),
(PB,'boss measured by raw XP','known.reduce((n, p) => n + p.strength!, 0) / known.length','known.reduce((n, p) => n + p.earned, 0) / 20'),
(PB,'a missing student counts as zero','known.reduce((n, p) => n + p.strength!, 0) / known.length','known.reduce((n, p) => n + p.strength!, 0) / members.length'),
(PB,'victory before the boss day','&& today.bossDay !== false',''),
(PB,'a correction brings the boss back','const beaten = recorded || (','const beaten = ('),
(PB,'one week can beat the boss','Math.min(s.bestHit, c.strength / s.need)','c.strength / s.need * 9'),
(PB,'weeks to come do not count','w > today.week || all.some','all.some'),
(PB,'late grades cannot finish the boss','today.week > last || (','('),
(PB,'one victory for all classes','`boss-${module}-${classroomId}`','`boss-${module}`'),
(PL,'no lock for simultaneous files (both locks removed)',"await q.query(\"select pg_advisory_xact_lock(hashtextextended('xp-opportunities:'||$1,0))\", [classroomId])",''),
(PL,'booked amount is not stored',"for (const x of list) await q.query('update xp_results set booked","for (const x of [] as typeof list) await q.query('update xp_results set booked"),
]
def work(n):
    d=f'{S}/mut-{n}'; shutil.rmtree(d,ignore_errors=True); os.makedirs(d)
    for f in os.listdir(REPO):
        if f in ('src','tests','.git','.next','node_modules','.data'): continue
        os.symlink(f'{REPO}/{f}',f'{d}/{f}')
    os.symlink(f'{REPO}/node_modules',f'{d}/node_modules'); shutil.copytree(f'{REPO}/src',f'{d}/src'); shutil.copytree(f'{REPO}/tests',f'{d}/tests'); return d
mode=sys.argv[1]; part=int(sys.argv[2]) if len(sys.argv)>2 else 0; parts=int(sys.argv[3]) if len(sys.argv)>3 else 1; only=sys.argv[4:] 
lists={'rules':rules,'db':db,'plans':plans}; M=[m for m in lists[mode] if not only or any(o in m[1] for o in only)]; M=[m for i,m in enumerate(M) if i%parts==part]
d=work(f'{mode}-{part}'); missed=0; env=dict(os.environ)
if mode!='rules' and not env.get('TEST_DATABASE_URL'): sys.exit('Set TEST_DATABASE_URL to a throwaway PostgreSQL first (scripts/throwaway-postgres.sh).')
if mode=='rules': env.pop('TEST_DATABASE_URL',None)
def command(m):
    f=m[0]
    files=['progression-ledger','progression-available'] if f==PL else ['progression-weeks','progression-available','progression-curriculum'] if mode=='plans' else [f'achievement-{"rules" if mode=="rules" else m[4]}']+(['progression-weeks'] if f==W else [])
    return ['node','--experimental-strip-types','--no-warnings','--test']+([f'--test-name-pattern={m[5]}'] if mode=='db' else [])+[f'tests/{x}.test.ts' for x in files]
# First the unchanged code: a check that already fails there would "catch" every error and prove nothing.
broken=0
for cmd in {tuple(command(m)) for m in M}:
    r=subprocess.run(list(cmd),cwd=d,env=env,capture_output=True,text=True,timeout=180); ran=re.search(r'# pass (\d+)',r.stdout)
    if r.returncode or not ran or int(ran.group(1))<1: broken+=1; print('!! fails on the unchanged code:',' '.join(cmd[4:]),flush=True)
print(f'unchanged code: {len({tuple(command(m)) for m in M})} selections, {broken} failing',flush=True)
if broken: shutil.rmtree(S); sys.exit(2)
for m in M:
    f,name,a,b=m[:4]; src=open(f'{REPO}/{f}').read()
    if src.count(a)!=1 and name not in ('an absent day breaks the week',): print(f'!! {name}: text found {src.count(a)} times',flush=True); missed+=1; continue
    s=src.replace(a,b)
    if name=='Quarter Archive Sealed before the quarter ends': assert s.count('counts: !w.finished || (')==1; s=s.replace('counts: !w.finished || (','counts: w.finished && (')
    if 'evidence is not read again' in name: x="  if (!plan) return { ...out, left: 1 }"; assert s.count(x)==1; s=s.replace(x,x+"\n  ;(globalThis as any).plan = plan")
    if 'both safeguards removed)' in name and f==C: x="if (r.recent || r.all >= MOST_TRIES) return 'resting'"; assert s.count(x)==1; s=s.replace(x,'')
    open(f'{d}/{f}','w').write(s); e=None
    if 'both safeguards' in name and f==G:
        e=open(f'{REPO}/{E}').read(); x="!owned.has(`${studentId} ${p.id}`) && "; assert e.count(x)==1; open(f'{d}/{E}','w').write(e.replace(x,''))
    if 'both locks' in name: assert s.count(' order by user_id for update')==1; open(f'{d}/{f}','w').write(s.replace(' order by user_id for update',' order by user_id'))
    cmd=command(m)
    try: r=subprocess.run(cmd,cwd=d,env=env,capture_output=True,text=True,timeout=60)
    except subprocess.TimeoutExpired: print(f'{name:62} caught: does not finish',flush=True); open(f'{d}/{f}','w').write(src); continue
    out=r.stdout; bad=[l.split(' - ',1)[1] for l in out.splitlines() if l.strip().startswith('not ok') and '.test.ts' not in l]; ran=re.search(r'# pass (\d+)',out)
    why=re.search(r"error: \|-\n\s+(.*)|error: '?(.*)",out); syntax='SyntaxError' in out or 'is not defined' in out
    if r.returncode==0 or syntax: missed+=1
    print(f"{name:62} {'NOT CAUGHT' if r.returncode==0 else 'BROKEN MUTATION' if syntax else 'caught by '+str(len(bad))+': '+(bad[0][:60] if bad else out[-200:])+' | '+((why.group(1) or why.group(2) or '')[:90] if why else '')}",flush=True)
    open(f'{d}/{f}','w').write(src)
    if e: open(f'{d}/{E}','w').write(e)
print(f'{mode} part {part}: {len(M)} errors, {missed} not caught'); shutil.rmtree(S); sys.exit(1 if missed else 0)
