// PROTOTYPE ONLY · writes the adventure page, the weekly report and the teacher's week and XP pages as plain markup. All numbers
// come from the planning rules in tests/prepared/progression and fictional students. Not part of the application.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/prototype/build-progression.ts <output folder>
import { mkdirSync, writeFileSync } from 'node:fs'
import { WORLDS } from '../../../src/lib/worlds.ts'
import { DEFAULT_CONFIG, levelFromXp } from '../../../src/lib/game/config.ts'
import { ASSUMED, bossDays, Q3, quarterWork, WEEKS, type Planned } from '../../../tests/prepared/progression/curriculum.ts'
import { progress, weeklyGoal, xpFor, xpView, type Results } from '../../../tests/prepared/progression/available.ts'
import { battle, PROPOSED, type Member } from '../../../tests/prepared/progression/boss.ts'
import { adventureState, adventureWeeks, previewOverride, worldOf, worldPlan } from '../../../tests/prepared/progression/weeks.ts'
import type { Grade } from '../../../tests/prepared/achievements/rules.ts'

const out = process.argv[2] ?? '.'; mkdirSync(out, { recursive: true })
const GOAL = .7, TODAY = WEEKS[4].days[3], state = adventureState(Q3, TODAY, 5), W = state.week, LEVELS = DEFAULT_CONFIG.levelThresholds
const day = (d: string, o: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })
const span = (d: string[]) => (d.length === 1 ? day(d[0], { month: 'short', day: 'numeric' }) : `${day(d[0], { month: 'short', day: 'numeric' })} to ${day(d.at(-1)!, { month: 'short', day: 'numeric' })}`)
const BOSS = [['The Conditional Committee', 'boss-conditional-committee'], ['The Buffering Beast', 'boss-buffering-beast'], ['The Final Compiler', 'boss-final-compiler']]
let seed = 7
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

/** Fictional results up to today. Projects and quizzes of this week are handed in but not graded yet. */
function results(work: Planned[], quality: number, away: string[] = [], open: string[] = []): Results {
  return Object.fromEntries(work.filter(o => o.date <= TODAY).flatMap((o): [string, Results[string]][] => {
    const r = rand(), q = Math.min(1, quality + (r - .5) * .3)
    if (away.includes(o.date)) return [[o.id, { status: 'excused' }]]
    if (open.includes(o.id)) return [[o.id, { status: 'pending' }]]
    if (o.kind === 'typing') return o.date <= TODAY ? [[o.id, { status: 'graded', points: r < quality + .05 ? 25 : 0 }]] : []
    return [[o.id, { status: 'graded', points: o.kind === 'bell' ? (r < quality ? 5 : 0) : o.kind === 'exit' ? (r < quality - .3 ? 10 : Math.round(9 * q)) : Math.round(o.max * q) }]]
  }))
}
const work = Object.fromEntries((['6th', '7th', '8th'] as Grade[]).map(g => [g, quarterWork(g, ASSUMED.middle)])) as Record<Grade, Planned[]>
/** What students and classes can see today: work up to today, plus Bell Work and typing of the running week. */
const known = (g: Grade) => work[g].filter(o => o.date <= TODAY || (o.week === W && (o.kind === 'bell' || o.kind === 'typing')))
const plans = Object.fromEntries((['6th', '7th', '8th'] as Grade[]).map(g => [g, worldPlan(WEEKS, bossDays(g))])) as Record<Grade, ReturnType<typeof worldPlan>>
const classes = (['6th', '7th', '8th'] as Grade[]).map(g => { const base = { '6th': .79, '7th': .74, '8th': .82 }[g]; const members: Member[] = Array.from({ length: 24 }, (_, i) => ({ id: `${g}-${i}`, results: results(work[g], base + (rand() - .5) * .3, i === 4 ? WEEKS[3].days : i === 9 ? [TODAY] : [], [2, 7, 12].includes(i) ? known(g).filter(o => o.week === W && o.kind === 'assignment').map(o => o.id) : []) })); return { g, members, plan: plans[g], fights: plans[g].map(w => battle(known(g), members, w.weeks, { week: W, bossDay: bossDays(g)[w.module - 1] <= TODAY })) } })

const bar = (have: number, of: number, label: string, mark?: number, tone = '') => `<div class="p-bar big${tone}" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${of}" aria-valuenow="${have}"><i style="width:${of ? Math.min(100, Math.round(100 * have / of)) : 0}%"></i>${mark ? `<b style="left:${mark}%"></b>` : ''}</div>`
const KIND: Record<string, string> = { bell: 'Bell Work', typing: 'Weekly typing, 15 minutes', exit: 'Exit ticket', project: 'Project', assignment: 'Assignment', quiz: 'Quiz', 'mini-challenge': 'Mini-challenge' }
const tag = (t: string) => `<div><span class="p-tag">PROTOTYPE · ${t}</span></div>`

function mine(g: Grade) {
  seed = g === '8th' ? 11 : 23
  const all = known(g), pending = all.filter(o => o.week === W && ['assignment', 'project', 'mini-challenge'].includes(o.kind) && o.date <= TODAY).map(o => o.id).slice(-1), r = results(all, .86, g === '8th' ? WEEKS[2].days.slice(1, 3) : [], pending)
  const plan = plans[g], w = worldOf(plan, W), bonus = 210, earned = progress(all, r).earned, v = xpView({ total: earned + bonus, all, results: r, week: W, module: w.weeks, goalShare: GOAL })
  return { g, all, r, plan, w, v, room: classes.find(c => c.g === g)! }
}
/** One line per piece of work; Bell Work of a week is one line. */
function lines(all: Planned[], r: Results, week: number) {
  const list = all.filter(o => o.week === week), bell = list.filter(o => o.kind === 'bell'), rows: [string, string, string, string][] = []
  if (bell.length) { const past = bell.filter(o => o.date <= TODAY), xp = past.reduce((n, o) => n + (r[o.id]?.status === 'graded' ? xpFor(o, (r[o.id] as { points: number }).points) : 0), 0), hit = xp / 5; rows.push(['Bell Work', `${hit} of ${bell.length} on time${week === W ? ' so far' : ''}`, `${xp} of ${5 * bell.length} XP`, hit === bell.length ? 'done' : 'open']) }
  for (const o of list.filter(o => o.kind !== 'bell')) { const x = r[o.id], title = o.kind === 'exit' || o.kind === 'typing' ? KIND[o.kind] : o.title, when = o.kind === 'typing' ? `until ${day(o.date, { weekday: 'long' })}` : day(o.date, { weekday: 'long' })
    if (!x) rows.push([title, o.kind === 'typing' ? when : `${KIND[o.kind] === title ? '' : `${KIND[o.kind]}, `}${when}`, `up to ${o.max} XP`, 'open'])
    else if (x.status === 'pending') rows.push([title, `${KIND[o.kind]}, handed in`, 'waiting for a grade', 'wait'])
    else if (x.status === 'excused') rows.push([title, 'Excused, nothing to catch up', 'not counted', 'free'])
    else { const xp = xpFor(o, x.points); rows.push([title, o.kind === 'exit' && x.points < o.max ? `${x.points} of ${o.max}, counts for your power` : KIND[o.kind] === title ? when : `${KIND[o.kind]}, ${when}`, `${xp} of ${o.max} XP`, 'done']) } }
  return rows
}
const ICON: Record<string, string> = { done: '✓', open: '○', wait: '…', free: '–' }, SAY: Record<string, string> = { done: 'Finished', open: 'Still open', wait: 'Waiting for a grade', free: 'Excused' }
const list = (rows: [string, string, string, string][]) => `<ul class="a-list">${rows.map(([t, s, x, k]) => `<li class="${k}"><i aria-label="${SAY[k]}">${ICON[k]}</i><div><strong>${t}</strong><span>${s}</span></div><em>${x}</em></li>`).join('')}</ul>`

function bossPanel(m: ReturnType<typeof mine>) {
  const i = m.w.module - 1, f = m.room.fights[i], [name, art] = BOSS[i]
  return `<section class="panel a-boss" style="--wc:${WORLDS[i].accent}"><img src="/art/crawl/${art}.webp" alt=""><div><div class="kicker">World boss · your class together</div><h2>${name}</h2>
    <div class="a-hp"><span>Boss health</span><strong>${f.health}%</strong></div>${bar(f.health, 100, 'Boss health', undefined, ' hp')}
    <p>Every week of class work takes some of its health. Boss day: <b>${day(bossDays(m.g)[i], { weekday: 'long', month: 'long', day: 'numeric' })}</b>, week ${m.w.bossWeek}. Your own numbers are never shown to the class.</p>
    <div class="a-weeks">${f.weeks.map(x => `<span class="${x.week < W ? 'past' : x.week === W ? 'now' : ''}">Week ${x.week}<b>${x.week > W ? 'to come' : `${Math.round(100 * x.hit)}% hit`}</b></span>`).join('')}</div></div></section>`
}
function adventure(g: Grade) {
  const m = mine(g), { v, w } = m, world = WORLDS[w.module - 1], scene = w.scenes[w.weeks.indexOf(W)], goal = v.goal, q = v.quarter, level = levelFromXp(v.total, LEVELS)
  const left = lines(m.all, m.r, W).filter(x => x[3] !== 'done' && x[3] !== 'free').length, words = `${goal.reached ? 'You are on track.' : `You need ${goal.target}.`} ${left} ${left === 1 ? 'thing of this week is' : 'things of this week are'} still open or waiting for a grade.`
  return `<div class="stack">${tag(`fictional student · grade ${g[0]}`)}
  <section class="a-hero" style="--wc:${world.accent};background-image:linear-gradient(90deg,rgba(10,7,16,.94) 0%,rgba(10,7,16,.72) 45%,rgba(10,7,16,.18) 100%),url(/art/crawl/floor-${scene}.webp)">
    <div class="kicker">World ${w.module} · ${w.name}</div><h1>Week ${W} of ${state.of}</h1><p>${state.next ? `Week ${state.next.number} opens by itself on ${day(state.next.opens, { weekday: 'long', month: 'long', day: 'numeric' })}.` : ''}</p>
    <ol class="a-path">${WEEKS.map(x => { const o = worldOf(m.plan, x.number); return `<li class="${x.number < W ? 'past' : x.number === W ? 'now' : ''}${o.bossWeek === x.number ? ' boss' : ''}" style="--wc:${WORLDS[o.module - 1].accent}"${x.number === W ? ' aria-current="step"' : ''}><span class="sr">Week </span>${x.number}</li>` }).join('')}</ol></section>
  <div class="a-two"><section class="panel"><div class="panel-title"><h2>This week</h2><span class="chip">${span(WEEKS[W - 1].days)}</span></div>${list(lines(m.all, m.r, W))}</section>
  <section class="panel a-goal"><div class="panel-title"><h2>Weekly goal</h2><span class="chip">${goal.reached ? 'on track' : 'still open'}</span></div>
    <div class="a-big"><strong>${goal.power}</strong><span>power, ${goal.target} needed</span></div>${bar(goal.power, 100, 'Weekly goal', goal.target)}
    <p>${words}</p><p class="dim">Power shows how your class work of this week went, from 0 to 100. Excused work does not count. It is not a grade.</p>
    <dl class="a-dl"><div><dt>Classroom XP this week</dt><dd>${v.week.earned} of ${v.week.available} XP</dd></div><div><dt>Waiting for a grade or still to come</dt><dd>up to ${v.week.pending} XP</dd></div></dl></section></div>
  ${bossPanel(m)}
  <section class="panel"><div class="panel-title"><h2>Your progress</h2><span class="chip">Level ${level}</span></div>
    <div class="a-three"><div><b>${v.total}</b><span>total XP</span></div><div><b>${v.classroom.earned}</b><span>from class work</span></div><div><b>${v.bonus}</b><span>bonus and recognition</span></div></div>
    <div class="a-prog"><span>${w.name}, weeks ${w.weeks[0]} to ${w.weeks.at(-1)}</span>${bar(v.module.earned, v.module.available, w.name)}<em>${v.module.earned} of ${v.module.available} XP</em></div>
    <div class="a-prog"><span>Quarter 3 so far</span>${bar(q.earned, q.available, 'Quarter 3')}<em>${q.earned} of ${q.available} XP · ${q.percent}%</em></div>
    <p class="dim" style="margin-bottom:0">Only graded work is counted. Work that waits for a grade is never a zero.</p></section></div>`
}

function report(g: Grade) {
  const m = mine(g), week = W - 1, all = m.all, p = progress(all, m.r, [week]), goal = weeklyGoal(all, m.r, week, GOAL), w = worldOf(m.plan, week), fight = m.room.fights[w.module - 1].weeks.find(x => x.week === week)!
  const best = all.filter(o => o.week === week && m.r[o.id]?.status === 'graded' && o.kind !== 'bell').map(o => ({ o, q: (m.r[o.id] as { points: number }).points / o.max })).sort((a, b) => b.q - a.q)[0]
  return `<div class="stack">${tag(`fictional student · grade ${g[0]}`)}
  <div class="page-head"><div><div class="kicker">Weekly report · ${span(WEEKS[week - 1].days)}</div><h1>Week ${week}: ${goal.reached ? 'goal reached' : 'a week in the books'}</h1><p class="muted" style="margin:.3rem 0 0">Only you and your teacher see this page.</p></div></div>
  <section class="panel r-top"><div><b>${goal.power}</b><span>power, ${goal.target} needed</span></div><div><b>+${p.earned + 45}</b><span>XP this week</span></div><div><b>2</b><span>new badges</span></div><div><b>3</b><span>new finds</span></div></section>
  <div class="a-two"><section class="panel"><div class="panel-title"><h2>What you finished</h2></div>${list(lines(all, m.r, week))}</section>
  <section class="panel"><div class="panel-title"><h2>Worth remembering</h2></div><ul class="r-list">
    ${best ? `<li><strong>Best piece of work</strong><span>${best.o.kind === 'exit' ? 'Exit ticket' : best.o.title}, ${(m.r[best.o.id] as { points: number }).points} of ${best.o.max}</span></li>` : ''}
    <li><strong>Recognized by your teacher</strong><span>“Helping a classmate”, on Tuesday</span></li>
    <li><strong>Your class and ${BOSS[w.module - 1][0]}</strong><span>Your class took ${Math.round(100 * fight.hit)}% of its health this week.</span></li>
    <li><strong>New badges</strong><span>Steady Stride and Full Week Uplink</span></li></ul></section></div>
  <section class="panel"><div class="panel-title"><h2>Next week</h2></div><p style="margin:.2rem 0 0">Week ${W} in ${worldOf(m.plan, W).name} opens by itself on Monday. Your weekly goal starts fresh. Nothing from this week has to be caught up in the game.</p></section></div>`
}

const NAME: Record<Grade, string> = { '6th': 'Grade 6 · Period 5', '7th': 'Grade 7 · Period 3', '8th': 'Grade 8 · Period 1' }
function teacherWeeks() {
  const hold = previewOverride(Q3, TODAY, 5, { mode: 'hold', week: 5, until: WEEKS[5].days.at(-1)! })
  // A made-up spring quarter, only to show a week without class. The real dates are not in the repository.
  const spring = { start: '2027-03-11', end: '2027-05-26', closed: ['2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01', '2027-04-02'] }, sw = adventureWeeks(spring).slice(0, 6)
  const rows = sw.flatMap((w, i) => [...(i && Date.parse(w.opens) - Date.parse(sw[i - 1].opens) > 8 * 864e5 ? ['<li class="rest"><b>No class</b><span>Mar 29 to Apr 2</span><em>The adventure rests. No week is used up.</em></li>'] : []), `<li><b>Week ${w.number}</b><span>${span(w.days)}</span><em>${w.days.length} class day${w.days.length === 1 ? '' : 's'}</em></li>`])
  return `<div class="stack">${tag('fictional classes')}
  <div class="page-head"><div><div class="kicker">Adventure</div><h1>Weeks run by themselves</h1><p class="muted" style="margin:.3rem 0 0;max-width:64ch">Every Monday with class in its week opens the next adventure week. There is nothing to click. Closures come from your school calendar.</p></div></div>
  <section class="panel"><div class="panel-title"><h2>Today: week ${W} of ${state.of}</h2><span class="chip">Quarter 3</span></div><p class="muted" style="margin:.1rem 0 .8rem">Next: week ${state.next!.number} on ${day(state.next!.opens, { weekday: 'long', month: 'long', day: 'numeric' })}, with ${WEEKS[5].days.length} class days.</p>
    <div class="t-weeks">${classes.map(c => `<div><strong>${NAME[c.g]}</strong><ol class="a-path">${WEEKS.map(x => { const o = worldOf(c.plan, x.number); return `<li class="${x.number < W ? 'past' : x.number === W ? 'now' : ''}${o.bossWeek === x.number ? ' boss' : ''}" style="--wc:${WORLDS[o.module - 1].accent}">${x.number}</li>` }).join('')}</ol></div>`).join('')}</div>
    <p class="dim" style="margin:.6rem 0 0">${WORLDS.map(w => `<span class="t-key" style="--wc:${w.accent}"></span>${w.name}`).join(' &nbsp; ')} &nbsp; <b>★</b> week of your Boss Battle lesson</p></section>
  <section class="panel"><div class="panel-title"><h2>One boss, three battles</h2></div><p class="muted" style="margin:.1rem 0 .8rem">All classes meet the same three bosses. Each class fights with the share of its own class work, so a grade with more points has no advantage.</p>
    <div class="t-boss">${classes.map(c => { const w = worldOf(c.plan, W), f = c.fights[w.module - 1], n = f.weeks.find(x => x.week === W)!; return `<div><img src="/art/crawl/${BOSS[w.module - 1][1]}.webp" alt=""><div><strong>${NAME[c.g]}</strong><span>${BOSS[w.module - 1][0]}</span>${bar(f.health, 100, `Boss health ${NAME[c.g]}`, undefined, ' hp')}<em>${f.health}% health left · ${Math.round(100 * n.strength!)} class power this week</em></div></div>` }).join('')}</div></section>
  <section class="panel"><div class="panel-title"><h2>If you ever need to step in</h2></div>
    <div class="t-row"><div><strong>Stay in week ${W} for longer</strong><p>Until ${day(hold.until, { weekday: 'long', month: 'long', day: 'numeric' })}. After that, week ${hold.afterwards} opens by itself. Nothing is lost and nothing is given twice.</p></div><button class="btn">Preview</button></div>
    <div class="t-row"><div><strong>Show a different week</strong><p>For one or two weeks. Student progress stays as it is.</p></div><button class="btn">Choose week</button></div>
    <div class="t-row"><div><strong>Correct the school calendar</strong><p>A snow day or a changed break. All weeks after it follow by themselves.</p></div><button class="btn">Open calendar</button></div></section>
  <section class="panel"><div class="panel-title"><h2>Example with a break</h2><span class="chip">made-up dates</span></div><ul class="t-cal">${rows.join('')}</ul></section></div>`
}
function teacherXp() {
  const rows = classes.map(c => { const upTo = known(c.g), each = c.members.map(m => ({ q: progress(upTo, m.results), w: progress(upTo, m.results, [W]), g: weeklyGoal(upTo, m.results, W - 1, GOAL) })), avg = (f: (x: (typeof each)[number]) => number) => Math.round(each.reduce((n, x) => n + f(x), 0) / each.length)
    return [NAME[c.g], `${avg(x => x.q.available)}`, `${avg(x => x.q.earned)}`, `${avg(x => x.q.percent ?? 0)}%`, `${each.filter(x => x.g.reached).length} of ${each.filter(x => x.g.offered).length}`] })
  const eight = classes.find(c => c.g === '8th')!, fresh = known('8th').filter(o => o.week === W && o.kind !== 'bell'), is = (o: Planned, s: string) => eight.members.filter(m => (m.results[o.id]?.status ?? 'pending') === s).length
  const cols = fresh.map(o => [o.kind === 'exit' ? `Exit ticket ${day(o.date, { month: 'numeric', day: 'numeric' })}` : o.title, KIND[o.kind], `${o.max} points`, o.kind === 'exit' ? '10 XP for 100%' : `${o.max} XP`, is(o, 'graded'), is(o, 'excused'), is(o, 'pending')] as const)
  const sum = fresh.reduce((n, o) => n + eight.members.reduce((k, m) => { const r = m.results[o.id]; return k + (r?.status === 'graded' ? xpFor(o, r.points) : 0) }, 0), 0)
  return `<div class="stack">${tag('fictional classes')}
  <div class="page-head"><div><div class="kicker">Classroom XP</div><h1>One gradebook file a week</h1><p class="muted" style="margin:.3rem 0 0;max-width:64ch">Dungeon 404 reads points, maximum points and excused marks from the export you already have. Nothing is graded here, and nothing is sent back.</p></div></div>
  <section class="panel"><div class="panel-title"><h2>Grade 8 · Period 1: ${cols.length} new columns</h2><span class="chip">nothing saved yet</span></div>
    <ul class="x-cols">${cols.map(([t, k, max, xp, done, ex, open]) => `<li><div><strong>${t}</strong><span>${max} · ${xp}</span></div><button class="btn sm" aria-label="Type of ${t}">${k}</button><em>${done} graded, ${ex} excused, ${open} not graded yet</em></li>`).join('')}</ul>
    <p class="muted">Empty cells stay open and count for nobody. If you load the file again with a corrected grade, only the difference is booked.</p>
    <div class="p-tabs"><button class="btn">Book ${sum} XP for ${eight.members.length} students</button><button class="btn ghost">Show every student first</button></div></section>
  <section class="panel"><div class="panel-title"><h2>Quarter 3 so far</h2><span class="chip">averages per student</span></div>
    <div class="x-table" role="table"><div role="row" class="h">${['Class', 'Available XP', 'Earned XP', 'Earned share', 'Goal reached last week'].map(h => `<span role="columnheader">${h}</span>`).join('')}</div>${rows.map(r => `<div role="row">${r.map((x, i) => `<span role="cell" data-h="${['', 'Available XP', 'Earned XP', 'Earned share', 'Goal reached last week'][i]}">${x}</span>`).join('')}</div>`).join('')}</div>
    <p class="dim" style="margin-bottom:0">Grades offer different amounts of XP on purpose. Students never see a ranking across grades. Bell Work is counted by Dungeon 404 itself and is not in the file.</p></section>
  <section class="panel"><div class="panel-title"><h2>Goals</h2></div>
    <div class="t-row"><div><strong>Weekly goal: ${Math.round(100 * GOAL)} power</strong><p>For each student alone, from work that was really offered.</p></div><button class="btn">Change</button></div>
    <div class="t-row"><div><strong>Boss falls at ${Math.round(100 * PROPOSED.need)} class power</strong><p>If everyone reaches the weekly goal, the boss falls for sure.</p></div><button class="btn">Change</button></div></section></div>`
}
for (const g of ['6th', '8th'] as Grade[]) writeFileSync(`${out}/adventure-${g}.html`, adventure(g))
writeFileSync(`${out}/report-8th.html`, report('8th')); writeFileSync(`${out}/teacher-weeks.html`, teacherWeeks()); writeFileSync(`${out}/teacher-xp.html`, teacherXp())
console.log(classes.map(c => [c.g, c.fights.map(f => [f.health, f.beaten])]), mine('8th').v, mine('6th').v.goal)
