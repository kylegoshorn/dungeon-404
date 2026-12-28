// PROTOTYPE ONLY · writes the student and teacher screens as plain markup. Texts, targets and progress come from the prepared
// rules and one fictional student; nothing is typed in by hand twice. Not part of the application.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/prototype/build.ts <output folder>
import { mkdirSync, writeFileSync } from 'node:fs'
import { GLYPHS } from '../../../src/lib/art/glyphs.ts'
import { RARITY } from '../../../src/lib/art/kit.ts'
import { ACHIEVEMENTS } from '../../../src/lib/content/achievements.ts'
import { CHAPTER } from '../../../tests/prepared/achievements/chapter.ts'
import { PERMANENT_TEXT } from '../../../tests/prepared/achievements/permanent.ts'
import { permanentProgress, quarterlyProgress, type Evidence, type Grade, type Progress, type Quarter } from '../../../tests/prepared/achievements/rules.ts'
import { DEFAULT_CONFIG } from '../../../src/lib/game/config.ts'
import { bossDays, WEEKS as LIST } from '../../../tests/prepared/progression/curriculum.ts'
import { worldPlan } from '../../../tests/prepared/progression/weeks.ts'
import { WEEKS } from '../../../tests/prepared/achievements/world.ts'

const out = process.argv[2] ?? '.'; mkdirSync(out, { recursive: true })
const svg = (g: string, c: string) => `<svg viewBox="0 0 64 64" aria-hidden="true">${(GLYPHS as Record<string, (f: string, a: string) => string>)[g](c, '#ffffff')}</svg>`
const today = WEEKS[4][3], day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })
const worlds = (g: Grade) => worldPlan(LIST, bossDays(g))
const base: Quarter = { id: 'abcdef01-0000-4000-8000-000000000000', days: WEEKS.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: WEEKS[4][2] }

/** One fictional student in the middle of week five: two days absent, a few missed answers. */
function student(grade: Grade, through = base.through): Evidence {
  const e: Evidence = { grade, joined: '2026-09-01', onboarding: 'done', reasons: [{ reason: 'Great question', date: WEEKS[1][1] }, { reason: 'Helping a classmate', date: WEEKS[1][3] }, { reason: 'Helping a classmate', date: WEEKS[3][0] }],
    marks: { [WEEKS[2][1]]: 'absent', [WEEKS[2][2]]: 'absent' }, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: Math.min(6, Math.round(1.4 * WEEKS.findIndex(w => w.includes(through)))), xp: 95 * WEEKS.findIndex(w => w.includes(through)), bosses: worlds(grade).map((w, i) => ({ module: w.module, defeatedOn: i === 0 && bossDays(grade)[0] <= through ? bossDays(grade)[0] : null })) }
  let n = 0
  for (const days of WEEKS.slice(0, 5)) for (const [i, date] of days.entries()) {
    if (date > through) continue
    const away = !!e.marks[date]; n++
    if (grade !== '6th') e.bell.push({ date, required: true, answer: away || n === 17 ? null : n % 4 === 0 ? 'late' : 'on time', held: false, technical: false, makeup: false })
    if ([0, 2].includes(i)) e.checks.push({ date, answered: !away && n !== 17, correct: away || n === 17 ? 0 : n % 3 ? 2 : 1, questions: 3 })
  }
  e.lifetime = { bellAnswers: e.bell.filter(b => b.answer).length, bellOnTime: e.bell.filter(b => b.answer === 'on time').length, checks: e.checks.filter(c => c.answered).length, typing: 0 }
  // Weekly typing in every week; the one of this week is still open.
  if (grade === '6th') { e.objectives = WEEKS.map((w, i) => ({ week: i + 1, category: 'Typing practice', optional: false, status: w.at(-1)! <= through ? 'complete' : null, verifiedOn: w.at(-1)! <= through ? w.at(-1)! : null })); e.lifetime.typing = e.objectives.filter(o => o.status).length }
  // Mini-challenges as in the lesson plan of grade 8.
  if (grade === '8th') e.objectives = [3, 4, 8, 9].map(week => ({ week, category: 'Mini-challenge', optional: false, status: WEEKS[week - 1].at(-1)! <= through ? 'complete' : null, verifiedOn: null }))
  return e
}
const plan = { levels: DEFAULT_CONFIG.levelThresholds }

type Card = { id: string; name: string; rarity: keyof typeof RARITY; glyph: string; color: string; text: string; done: string; title: string | null; p: Progress; when?: string }
const card = (c: Card, compact = false) => { const r = RARITY[c.rarity], ok = c.p.earned; return `<article class="p-card${ok ? ' done' : ''}" style="--rc:${r.color}">
  <span class="p-art">${svg(c.glyph, c.color)}</span><h3>${c.name}<span class="p-rar">${r.label}</span></h3>
  <p>${compact ? `Earned ${c.when}` : ok ? c.done : c.text}</p>${compact ? '' : ok
    ? `<div class="p-prog"><span class="p-ok">✓ Earned ${c.when ?? ''}</span></div>`
    : c.p.share ? `<div class="p-prog"><span>${c.p.have} of ${c.p.target} so far</span><span>decided on the last class day</span></div>`
    : `<div class="p-prog"><div class="p-bar" role="progressbar" aria-label="${c.name}" aria-valuemin="0" aria-valuemax="${c.p.target}" aria-valuenow="${c.p.have}"><i style="width:${Math.round(100 * c.p.have / c.p.target)}%"></i></div><span>${c.p.have} of ${c.p.target}</span></div>`}
  ${!compact && c.title ? `<div class="p-reward">${ok ? 'You received' : 'Reward'}: the title <b>${c.title}</b></div>` : ''}</article>` }

function studentPage(grade: Grade) {
  const quarter = { ...base, worlds: worlds(grade).map(w => w.weeks) }, e = student(grade), q = quarterlyProgress(e, quarter, plan), p = permanentProgress(e, quarter, plan)
  // The first class day on which the rules give each badge, so every date on the page is a real result of the rules.
  const first = new Map<string, string>()
  for (const { date } of quarter.days) if (date <= quarter.through) { const f = student(grade, date), now = { ...quarter, through: date }; for (const x of [...quarterlyProgress(f, now, plan), ...permanentProgress(f, now, plan)]) if (x.earned && !first.has(x.id)) first.set(x.id, date) }
  const chapter: Card[] = CHAPTER.map((c, i) => ({ id: c.key, name: c.name, rarity: c.rarity, glyph: c.glyph, color: c.color, text: c.requirement(q[i].share || (c.key === 'good-answer' && q[i].target === c.usual) ? c.usual : q[i].target, grade), done: c.description, title: c.title ? `${c.title.name} · Quarter 3` : null, p: q[i], when: first.has(q[i].id) ? day(first.get(q[i].id)!) : '' }))
  const perm: Card[] = p.map(x => { const t = PERMANENT_TEXT[x.id], a = ACHIEVEMENTS.find(z => `${z.id}` === x.id); return { id: x.id, name: t.name, rarity: (a?.rarity ?? t.rarity) as Card['rarity'], glyph: t.glyph, color: t.color, text: t.requirement(grade, x.target), done: t.done(grade), title: null, p: x, when: first.has(x.id) ? day(first.get(x.id)!) : '' } })
  const earned = [...chapter, ...perm].filter(c => c.p.earned), open = [...chapter, ...perm].filter(c => !c.p.earned && c.p.offered && !c.p.closed)
  const close = open.filter(c => !c.p.share).sort((a, b) => b.p.have / b.p.target - a.p.have / a.p.target || a.p.target - b.p.target).slice(0, 3)
  const recent = [...earned].sort((a, b) => Date.parse(`${b.when} 2027`) - Date.parse(`${a.when} 2027`)).slice(0, 3)
  return `<div class="stack"><div><span class="p-tag">PROTOTYPE · fictional student · grade ${grade[0]}</span></div>
  <div class="page-head"><div><div class="kicker">Achievements</div><h1>What you have earned</h1></div>
    <div class="p-sum"><div><b>${chapter.filter(c => c.p.earned).length} of 12</b><span>this quarter</span></div><div><b>${22 + perm.filter(c => c.p.earned).length} of ${ACHIEVEMENTS.length + 10}</b><span>all time</span></div></div></div>
  <section class="panel"><div class="panel-title"><h2>Recently earned</h2></div><div class="p-recent">${recent.map(c => card(c, true)).join('')}</div></section>
  <section class="panel"><div class="panel-title"><h2>Almost there</h2></div><div class="p-grid">${close.map(c => card(c)).join('')}</div></section>
  <section class="stack" style="gap:.7rem"><div><h2 style="margin:0">This quarter</h2><p class="muted" style="margin:.25rem 0 0">Quarter 3 ends ${day(WEEKS.at(-1)!.at(-1)!)}. A badge you earn stays yours for good. Time you were absent or excused never counts against you.</p></div>
    <div class="p-grid">${chapter.map(c => card(c)).join('')}</div></section>
  <section class="panel"><div class="panel-title"><h2>All time</h2><span class="chip">no end date</span></div>
    <div class="p-tabs"><button class="btn sm" aria-pressed="true">Still open</button><button class="btn sm ghost" aria-pressed="false">Earned</button><button class="btn sm ghost" aria-pressed="false">All</button></div>
    <ul class="p-list" style="margin-top:.7rem">${perm.filter(c => !c.p.earned && c.p.offered).map(c => `<li><strong>${c.name}</strong><em>${c.p.closed ? 'Opens again next quarter' : `${c.p.have} of ${c.p.target}`}</em><span>${c.text}</span></li>`).join('')}</ul>
    ${perm.some(c => !c.p.offered) ? `<p class="dim" style="margin-bottom:0">Not part of this quarter for your grade: ${perm.filter(c => !c.p.offered).map(c => c.name).join(', ')}. You are not missing anything.</p>` : ''}</section></div>`
}

const sw = (on: boolean, label: string) => `<button class="t-switch" role="switch" aria-checked="${on}" aria-label="${label}">${on ? 'On' : 'Off'}</button>`
const FICTIONAL = [['TurboLlama70', 'Great Question, Crawler', 'Quick XP “Great question” on January 12'], ['QuietWaffle12', 'Officially Helpful Crawler', 'Quick XP “Helping a classmate” on 3 days'], ['NeonTurnip31', 'Full Week Uplink', '5 of 5 Bell Work answers, January 11 to 15'], ['CaptainMop88', 'Full Week Uplink', '4 of 4 Bell Work answers, 1 day excused'], ['BinaryGoose5', 'Before the Bell', '10 Bell Work answers on time'], ['MoonSandal27', 'First Signal Received', 'First Bell Work answer, January 5']]
const teacherPage = (on: boolean) => `<div class="stack"><div><span class="p-tag">PROTOTYPE · fictional class</span></div>
  <div class="page-head"><div><div class="kicker">Rewards</div><h1>Automatic achievements</h1><p class="muted" style="margin:.3rem 0 0;max-width:62ch">Badges for things you already record. Nothing to enter, nothing to grade. Official grades stay outside Dungeon 404.</p></div></div>
  <section class="panel"><div class="t-row"><div><strong>Award badges automatically</strong><p>${on ? 'Last run: yesterday after your last period. 6 badges for 6 students.' : 'Off. Students see no change until you turn this on.'}</p></div>${sw(on, 'Award badges automatically')}</div></section>
  <section class="panel"><div class="panel-title"><h2>What counts</h2></div>
    <div class="t-row"><div><strong>Bell Work and weekly typing</strong><p>6 badges. Grades 7 and 8 earn them with Bell Work, grade 6 with weekly typing. An answer with an open review flag waits.</p></div>${sw(true, 'Bell Work and weekly typing')}</div>
    <div class="t-row"><div><strong>Quick XP reasons</strong><p>3 badges, from “Great question”, “Helping a classmate” and “Focused work”.</p></div>${sw(true, 'Quick XP reasons')}</div>
    <div class="t-row"><div><strong>Objectives you verify</strong><p>3 badges, for weekly typing and mini-challenges.</p></div>${sw(true, 'Objectives you verify')}</div>
    <div class="t-row"><div><strong>Finishing the welcome tour</strong><p>1 badge.</p></div>${sw(false, 'Finishing the welcome tour')}</div></section>
  <section class="panel"><div class="panel-title"><h2>${on ? 'The next run would award' : 'If you turned it on now'}</h2><span class="chip">Period 3 · 6 badges</span></div>
    <ul class="t-names">${FICTIONAL.map(([n, b, w]) => `<li><b>${n}: ${b}</b><span>${w}</span></li>`).join('')}</ul></section>
  <section class="panel"><div class="panel-title"><h2>Quarter badges</h2><span class="chip">next quarter</span></div>
    <div class="t-row"><div><strong>Start 12 new badges with Quarter 4</strong><p>The running quarter does not change. You can cancel until Quarter 4 starts. Earlier badges stay with the students.</p></div>${sw(on, 'Start 12 new badges with Quarter 4')}</div></section>
  <section class="panel"><p class="muted" style="margin:0">Goals follow the lesson checks you really hold. There is no number to plan or to reach. If a class has fewer, its goals get smaller by themselves.</p></section></div>`

for (const g of ['6th', '8th'] as Grade[]) writeFileSync(`${out}/student-${g}.html`, studentPage(g))
writeFileSync(`${out}/teacher-off.html`, teacherPage(false)); writeFileSync(`${out}/teacher-on.html`, teacherPage(true))
console.log('written')
