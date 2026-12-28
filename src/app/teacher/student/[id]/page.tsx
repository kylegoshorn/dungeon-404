import { appearanceFromPrefs } from '@/lib/art/appearance'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireStaff } from '@/lib/auth'
import { getDb, type Row } from '@/lib/db'
import { getConfig } from '@/lib/game/engine'
import { availableSql, releasedJson } from '@/lib/collections/seasonal'
import { helpHistory } from '@/lib/game/help'
import { staffClassrooms } from '@/lib/teacher-data'
import { levelProgress } from '@/lib/game/config'
import { Avatar, ClassEmblem, ContentArt, RarityBadge } from '@/components/art'
import { CharacterCorrections, StudentTools, XpHistory } from './tools'
import { activeQuarter, raceLocked } from '@/lib/game/race-lock'
import { peekProgress } from '@/lib/ascension/server'
import { gradingReady } from '@/lib/grading/policy'
import { weeklyLedger, type StudentWeek } from '@/lib/grading/ledger'
import { WORLDS } from '@/lib/worlds'
import { backdropOf, borderOf } from '@/lib/art/customize'
import { worldImageFor } from '@/lib/crawler-data'

export const metadata = { title: 'Crawler File' }

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const db = await getDb()
  const [s] = await db.query<Row>(`select s.*, c.name as classroom_name, c.teacher_id, c.campaign_grade, u.active, r.name as race_name, r.data as race_data, k.id as kid, k.kind as kkind, k.name as class_name, k.data as class_data
    from students s join classrooms c on c.id = s.classroom_id join app_users u on u.id = s.user_id
    left join content r on r.id = s.race_id left join content k on k.id = s.class_id where s.user_id = $1`, [id])
  if (!s || (user.role !== 'admin' && s.teacher_id !== user.id)) notFound()
  const cfg = await getConfig(db)
  const [xp, inv, ach, allAch, help, boxes, classes, loot, eq] = await Promise.all([
    db.query<Row>(`select x.id::text, x.delta, x.resulting_xp, x.reason, x.category, x.created_at, x.undone_at, x.reverses_id::text, u.display_name as actor,s.xp as current_xp,(select count(*)::int from xp_events y where y.student_id=s.user_id) as event_count,(select count(*)::int from xp_events y where y.student_id=s.user_id and y.undone_at is not null) as undone_count from xp_events x join students s on s.user_id=x.student_id left join app_users u on u.id = x.actor_id where x.student_id = $1 order by x.created_at desc limit 200`, [id]),
    db.query<Row>(`select c.id, c.kind, c.name, c.rarity, c.slot, c.data, i.quantity, i.source, i.first_acquired_at from inventory i join content c on c.id = i.content_id where i.student_id = $1 order by i.first_acquired_at desc`, [id]),
    db.query<Row>(`select c.id, c.kind, c.name, c.rarity, c.data, e.earned_at, e.note, u.display_name as awarded_by from achievements_earned e join content c on c.id = e.achievement_id left join app_users u on u.id = e.awarded_by where e.student_id = $1 order by e.earned_at desc`, [id]),
    db.query<Row>(`select id, name, rarity, data->'trigger'->>'type' as trigger, data->>'category' as category from content where kind = 'achievement' and status = 'published' and data->>'quarterly' is null order by data->>'category', name`),
    helpHistory(db, id),
    db.query<Row>(`select b.id, b.source, b.granted_at, b.opened_at, c.name as box, r.name as result, b.result_rarity from loot_boxes b join content c on c.id = b.box_id left join content r on r.id = b.result_content_id where b.student_id = $1 order by b.granted_at desc limit 40`, [id]),
    staffClassrooms(db, user),
    db.query<Row>(`select id, kind, name, rarity from content where status = 'published' and kind in ('item','companion','title','frame','background') and ${availableSql('content', 1)} order by kind, name`, [releasedJson(cfg)]),
    db.query<Row>(`select id, kind, name, data from content where id = any(array(select jsonb_array_elements_text($1::jsonb)))`, [JSON.stringify(Object.values(s.equipped ?? {}))]),
  ])
  let bell: StudentWeek[] | null = null
  if (await gradingReady(db)) {
    try { bell = (await weeklyLedger(db, user, { studentId: id })).sort((a, b) => b.seasonId.localeCompare(a.seasonId) || b.week - a.week) } catch { bell = null }
  }
  const eqBy = Object.fromEntries(Object.entries(s.equipped ?? {}).map(([slot, cid]) => [slot, eq.find(e => e.id === cid)]))
  const [races, quarter, points, corrections] = await Promise.all([
    db.query<{ id: string; name: string }>(`select id, name from content where kind = 'race' and status = 'published' order by sort_order, name`),
    activeQuarter(db), peekProgress(db, id, s.level),
    db.query<Row>(`select a.created_at, a.metadata, u.display_name as actor, r.name as race from audit_log a left join app_users u on u.id = a.actor_id left join content r on r.id = a.metadata->>'to' where a.entity_id = $1 and a.action = 'race.correct' order by a.id desc limit 5`, [id]),
  ])
  const prog = levelProgress(s.xp, cfg.levelThresholds)
  return (
    <div className="stack">
      <Link href={`/teacher?c=${s.classroom_id}`} className="dim">← {s.classroom_name}</Link>
      <div className="panel row" style={{ alignItems: 'flex-start', gap: '1.2rem' }}>
        <Avatar raceArt={(s.race_data?.art as string) ?? null} appearance={appearanceFromPrefs(s.prefs)} palette={s.palette} border={borderOf(s.prefs).color} backdrop={backdropOf(s.prefs, worldImageFor(Number(s.current_floor) || 1))} frameArt={eqBy.frame?.data?.art} backgroundArt={eqBy.background?.data?.art} headwear={eqBy.headwear as never} accessory={eqBy.accessory as never} size={140} />
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="kicker mono dim">CRAWLER FILE {s.active ? '' : '· DEACTIVATED'}</div>
          <h1 style={{ marginBottom: '.1em' }}>{s.real_name}</h1>
          <div className="mono" style={{ color: 'var(--portal)' }}>{s.crawler_name}</div>
          <p className="muted" style={{ margin: '.4rem 0' }}>{s.race_name ?? 'No race yet'} · {s.class_name ?? 'No class yet'}</p>
          <div className="stats">
            <div className="stat"><div className="k">XP</div><div className="v gold">{s.xp}</div></div>
            <div className="stat"><div className="k">Level</div><div className="v portal">{s.level}</div></div>
            <div className="stat"><div className="k">Lifetime XP</div><div className="v">{s.lifetime_xp}</div></div>
            <div className="stat"><div className="k">Salvage</div><div className="v">{s.salvage}</div></div>
            <div className="stat"><div className="k">Unopened</div><div className="v term">{boxes.filter(b => !b.opened_at).length}</div></div>
          </div>
          <div className="bar" style={{ marginTop: '.6rem' }}><span style={{ width: `${prog.pct}%` }} /></div>
        </div>
        {s.kid && <ClassEmblem klass={{ id: s.kid, kind: 'class', name: s.class_name, data: s.class_data }} size={80} />}
      </div>

      <StudentTools student={{ id, name: s.real_name, classroomId: s.classroom_id, active: s.active, keys: { copper: s.copper_key, jade: s.jade_key, crystal: s.crystal_key } }}
        earned={ach.map(a => a.id as string)} achievements={allAch as never} loot={loot as never} classes={classes.map(c => ({ id: c.id as string, name: c.name as string }))} quick={cfg.quickXp} reasons={cfg.xpReasons} />

      <CharacterCorrections id={id} races={races} raceId={s.race_id ?? null} raceName={s.race_name ?? null} locked={raceLocked(s, quarter)} quarter={quarter?.name ?? null}
        points={points && { highestLevel: points.highestLevel, unspent: points.unspent, spent: Object.values(points.allocated).reduce((a, b) => a + b, 0) }}
        log={corrections.map(r => ({ at: new Date(r.created_at).toISOString(), actor: r.actor ?? 'Staff', race: r.race ?? null, reason: String(r.metadata?.reason ?? '') }))} />

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))' }}>
        <section className="panel"><div className="panel-title"><h2>XP history</h2><span className="dim">{xp.length} entries</span></div><XpHistory rows={xp as never} /></section>
        <section className="panel"><div className="panel-title"><h2>Bell Work history</h2><Link href={`/teacher/reports?c=${s.classroom_id}&students=${id}`} className="btn xs">Family report</Link></div>
          {bell == null ? <p className="dim">Bell Work grading migrations are not applied yet.</p> : bell.length ? <table><thead><tr><th>Week</th><th>Class</th><th>Completion</th><th>Late</th><th>Missing</th><th>Approved</th></tr></thead><tbody>{bell.map(w => <tr key={`${w.seasonId}-${w.week}-${w.classroomId}`}><td>Week {w.week} · {WORLDS[w.world - 1]?.name}</td><td className="dim">{w.grade} · P{w.period}</td><td>{w.summary}</td><td>{w.late}</td><td>{w.missing}</td><td>{w.weekGrade ? `${w.weekGrade.points}/${w.weekGrade.maxPoints}` : '—'}</td></tr>)}</tbody></table> : <p className="dim">No Bell Work activities assigned yet.</p>}
        </section>
        <section className="panel"><div className="panel-title"><h2>Achievements ({ach.length})</h2></div>
          <ul className="plain">{ach.map(a => <li key={a.id} className="row" style={{ gap: '.5rem' }}><ContentArt item={a as never} size={30} /> <strong>{a.name}</strong> <RarityBadge rarity={a.rarity} /> <span className="dim">{new Date(a.earned_at).toLocaleDateString()}{a.awarded_by ? ` · by ${a.awarded_by}` : ' · automatic'}{a.note ? ` · ${a.note}` : ''}</span></li>)}</ul>
        </section>
        <section className="panel"><div className="panel-title"><h2>Inventory ({inv.length})</h2></div>
          <div className="row">{inv.map(i => <span key={i.id} className="chip" title={`${i.source} · ${new Date(i.first_acquired_at).toLocaleDateString()}`}><ContentArt item={i as never} size={22} />{i.name}{i.quantity > 1 ? ` ×${i.quantity}` : ''}</span>)}</div>
        </section>
        <section className="panel"><div className="panel-title"><h2>Compensation boxes</h2></div>
          <table><tbody>{boxes.map(b => <tr key={b.id}><td>{b.box}</td><td className="dim">{b.source}</td><td>{b.opened_at ? <>{b.result} <RarityBadge rarity={b.result_rarity} /></> : <span className="chip warn">Unopened</span>}</td></tr>)}</tbody></table>
        </section>
        <section className="panel private"><div className="panel-title"><h2>Project assistance (private)</h2><Link href={`/teacher/help?c=${s.classroom_id}`} className="btn xs">Tracker</Link></div>
          {help.length ? <table><tbody>{help.map(h => <tr key={h.id} style={{ opacity: h.undone_at ? .45 : 1 }}><td>{h.title}</td><td className="dim">{new Date(h.created_at).toLocaleString()}</td><td>{h.undone_at ? 'undone' : h.exempt ? 'exempt' : 'counted'}</td></tr>)}</tbody></table> : <p className="dim">No assistance requests recorded.</p>}
        </section>
      </div>
    </div>
  )
}
