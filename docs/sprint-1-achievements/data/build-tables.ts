// Writes the tables of the proposal and the inventory straight from the prepared rules, so documents and tests cannot disagree.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/data/build-tables.ts
// audit-achievements.csv is the unchanged table of the audit checkpoint a98b85a.
import { readFileSync, writeFileSync } from 'node:fs'
import { CHAPTER } from '../../../tests/prepared/achievements/chapter.ts'
import { PERMANENT_TEXT } from '../../../tests/prepared/achievements/permanent.ts'
import { GOALS, permanentProgress, quarterlyProgress, type Evidence, type Grade, type Quarter } from '../../../tests/prepared/achievements/rules.ts'
import { BELL_ACHIEVEMENTS } from '../../../src/lib/bell-work/recognition.ts'
import { DEFAULT_CONFIG } from '../../../src/lib/game/config.ts'
import { WEEKS } from '../../../tests/prepared/achievements/world.ts'

const DOCS = 'docs/sprint-1-achievements', LEVELS = DEFAULT_CONFIG.levelThresholds, GRADES: Grade[] = ['6th', '7th', '8th'], N = WEEKS.length
const BELL = new Set(BELL_ACHIEVEMENTS.map(a => a.id))
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

// ---- goals in typical situations, on the last class day
function targets(o: { checks?: number; away?: number[]; from?: number; last?: number; closed?: number[] }) {
  const n = o.checks ?? 1, weeks = WEEKS.map((w, i) => (o.closed?.includes(i + 1) || i + 1 > (o.last ?? N) ? [] : w))
  const quarter: Quarter = { id: '00000000-0000-4000-8000-000000000000', days: weeks.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: WEEKS[N - 1].at(-1)! }
  const e: Evidence = { grade: '8th', joined: o.from ? WEEKS[o.from - 1][0] : '2026-09-01', onboarding: null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: ([1, 2, 3] as const).map(module => ({ module, defeatedOn: WEEKS[[2, 5, N - 1][module - 1]].at(-1)! })) }
  weeks.forEach((w, i) => { for (const date of w) if (o.away?.includes(i + 1)) e.marks[date] = 'excused'; for (const date of w.slice(0, n)) if (date >= e.joined) e.checks.push({ date, answered: !o.away?.includes(i + 1), correct: 2, questions: 3 }) })
  return quarterlyProgress(e, quarter, { levels: LEVELS }).map((p, i) => (p.share ? (CHAPTER[i].key === 'full-diagnostics' ? `${p.target - Math.max(1, Math.floor((1 - p.share) * p.target + 1e-9))} of ${p.target}` : `${Math.ceil(p.share * p.target)} of ${p.target}`) : `${p.target}`))
}
const cases: [string, string[]][] = [['One lesson check a week', targets({})], ['Three a week', targets({ checks: 3 })], ['Excused for two weeks', targets({ away: [4, 5] })], ['Joined in week 5', targets({ from: 5 })], ['One week closed', targets({ closed: [4] })], ['Quarter of 7 weeks', targets({ last: 7 })]]
writeFileSync(`${DOCS}/data/quarterly-targets.md`, `| Achievement | ${cases.map(c => c[0]).join(' | ')} |\n|---|${cases.map(() => '---').join('|')}|\n${CHAPTER.map((c, i) => `| ${c.name} | ${cases.map(x => x[1][i]).join(' | ')} |`).join('\n')}\n`)

// ---- the approval table: nine columns, one row per badge
const SIM = JSON.parse(readFileSync(`${DOCS}/data/quarter-simulation.json`, 'utf8')) as { perAssumption: Record<string, Record<Grade, { freq: Record<string, Record<string, number>> }>>; moreChecksAndRecognition: Record<Grade, { freq: Record<string, Record<string, number>> }> }
const range = (a: number[]) => (Math.min(...a) === Math.max(...a) ? `${a[0]}` : `${Math.min(...a)} to ${Math.max(...a)}`)
function frequency(id: string, grades: Grade[]) {
  const rows = [...Object.values(SIM.perAssumption), SIM.moreChecksAndRecognition].flatMap(x => grades.map(g => x[g].freq[id] ?? { engaged: 0, typical: 0, less: 0, week: NaN })), weeks = rows.map(r => r.week).filter(w => w > 0)
  return `Highly engaged ${range(rows.map(r => r.engaged))}, typical ${range(rows.map(r => r.typical))}, less active ${range(rows.map(r => r.less))} of 100 students. Usually in week ${range(weeks)}.`
}
const ALL = 'All three', NOTE = 'Grade 6: ', EASY = 'Nothing to catch up. There is no deadline and no lower limit per week.'
type Row = { need: string; grades: string; in: Grade[]; how: string; away: string }
const P: Record<string, Row> = {
  'ach-tutorial-wasnt-optional': { need: 'The student reached the end of the welcome tour. Skipping it does not count.', grades: ALL, in: GRADES, how: '0 or 1', away: 'The tour can be finished on any day.' },
  'ach-great-question': { need: 'You gave quick XP with the reason “Great question”, and did not undo it.', grades: ALL, in: GRADES, how: 'Days with this recognition, 1 needed', away: EASY },
  'ach-helpful-crawler': { need: 'Quick XP “Helping a classmate” on 3 different school days, all quarters together.', grades: ALL, in: GRADES, how: 'Different days, 3 needed', away: EASY },
  'ach-focused-like-a-laser': { need: 'Quick XP “Focused work” on 3 different school days, all quarters together.', grades: ALL, in: GRADES, how: 'Different days, 3 needed', away: EASY },
  'ach-keyboard-gladiator': { need: 'Weekly typing (15 minutes) finished in 6 weeks, all quarters together.', grades: 'Grade 6. Others only if you offer typing', in: ['6th'], how: 'Finished typing weeks, 6 needed', away: 'No row of weeks needed, so an absence only moves it later.' },
  'ach-home-row-hero': { need: 'Weekly typing finished in 3 weeks of one quarter.', grades: 'Grade 6. Others only if you offer typing', in: ['6th'], how: 'Finished typing weeks this quarter, 3 needed', away: 'If a quarter offers only 2 typing weeks, 2 are enough.' },
  'ach-mini-challenge-master': { need: 'Every required mini-challenge of the quarter is complete, at least 2. Late is fine.', grades: 'Grades with 2 or more in the quarter: 7 and 8 in January', in: ['7th', '8th'], how: 'Completed of all required so far, decided on the last class day', away: 'Excused ones leave the count.' },
  'ach-bell-first-signal': { need: `One Bell Work answer, on time or late. ${NOTE}weekly typing finished once.`, grades: ALL, in: GRADES, how: '0 or 1', away: 'The first one counts, whenever it comes.' },
  'ach-bell-on-time-streak': { need: `10 Bell Work answers on time, all quarters together. ${NOTE}weekly typing finished in 2 weeks, which is the same two weeks of work.`, grades: ALL, in: GRADES, how: 'Answers on time, 10 needed. Grade 6: typing weeks, 2 needed', away: 'Not a row of days, so an absence breaks nothing.' },
  'ach-bell-full-week': { need: `One finished week with at least 2 required Bell Works and no missing answer. Late counts. ${NOTE}typing finished and every lesson check of that week answered.`, grades: ALL, in: GRADES, how: 'Best week so far', away: 'Absent and excused days are not missing. Shortened weeks count.' },
  'ach-bell-world-complete': { need: `No missing Bell Work in any week of one world, and at least two thirds of its weeks complete. ${NOTE}typing in the same way.`, grades: ALL, in: GRADES, how: 'Complete weeks of the best world', away: 'Weeks mostly away are left out. Three worlds are three chances.' },
  'ach-bell-quarter-complete': { need: `No missing Bell Work in the whole quarter, and complete weeks in two thirds of the weeks in class, at least 4. ${NOTE}typing in the same way.`, grades: ALL, in: GRADES, how: 'Complete weeks. Shows “Opens again next quarter” once something is missing', away: 'Weeks mostly away are left out. Finishing it late still counts.' },
  'ach-bell-makeup-recovery': { need: `After an absence or a technical problem, the makeup answer you opened was sent in. ${NOTE}absent on a day and that week’s typing still finished afterwards.`, grades: ALL, in: GRADES, how: '0 or 1', away: 'This badge exists for coming back.' },
}
const CHECKS_AWAY = 'Checks on absent or excused days are left out.', TO_WEEKS = 'Smaller goal after closed weeks, weeks away or joining late.'
const C: Record<string, { need: string; how: string; away: string }> = {
  'systems-check': { need: '1 lesson check answered this quarter.', how: 'Answered checks, 1 needed', away: 'Any check of the quarter will do.' },
  'signal-strength': { need: `${GOALS.signal} lesson checks answered this quarter, right or wrong. If fewer were held: 3 of 4 of those.`, how: `Answered checks, ${GOALS.signal} needed`, away: `${CHECKS_AWAY} Fewer checks, smaller goal.` },
  'full-diagnostics': { need: '9 of 10 lesson checks of the quarter answered, right or wrong. One miss is always fine. At least 4 checks held.', how: 'Answered of all held so far, decided on the last class day', away: CHECKS_AWAY },
  'good-answer': { need: `${GOALS.answers} questions right in lesson checks this quarter. If there were fewer than 40 questions: half of them.`, how: `Correct answers, ${GOALS.answers} needed`, away: `${CHECKS_AWAY} Fewer questions, smaller goal.` },
  'well-informed': { need: `3 of 4 lesson check questions right over the quarter. At least ${GOALS.informedLeast} questions.`, how: 'Correct of all questions so far, decided on the last class day', away: CHECKS_AWAY },
  'steady-week': { need: `One finished week with at least 1 piece done and at most 1 missing, Bell Work and lesson checks together. ${NOTE}typing done and at most 1 lesson check missing.`, how: 'Steady weeks, 1 needed', away: 'Absent and excused days are not missing.' },
  'steady-stride': { need: '3 steady weeks, not in a row.', how: 'Steady weeks, 3 needed', away: TO_WEEKS },
  'steady-quarter': { need: '8 steady weeks, not in a row. Two weeks may always go wrong.', how: 'Steady weeks, 8 needed in the ten-week January quarter', away: `${TO_WEEKS} Two excused weeks: 6 needed.` },
  'fresh-finds': { need: `${GOALS.finds} new collectibles this quarter, from boxes or crafting. Titles from badges do not count.`, how: `New collectibles, ${GOALS.finds} needed`, away: TO_WEEKS },
  'express-elevator': { need: `${GOALS.levels} levels climbed this quarter.`, how: `Levels climbed, ${GOALS.levels} needed`, away: TO_WEEKS },
  'first-boss-down': { need: 'The class beat one of the three bosses.', how: '0 or 1', away: 'Everyone in the class gets it, also students who were absent on the boss day.' },
  'clean-sweep': { need: 'The class beat all bosses since the student joined.', how: 'Beaten bosses of 3', away: 'Bosses before joining do not count. A shortened quarter has fewer.' },
}
const goalOf = (g: Grade, id: string) => ({ 'ach-home-row-hero': 3, 'ach-bell-quarter-complete': 7 } as Record<string, number>)[id] ?? permanentProgress(blank(g), full, { levels: LEVELS }).find(p => p.id === id)!.target
const blank = (grade: Grade): Evidence => ({ grade, joined: '2026-09-01', onboarding: null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [] })
const full: Quarter = { id: '0', days: WEEKS.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: WEEKS[N - 1].at(-1)! }
const COLUMNS = ['Achievement', 'What the student reads', 'Exact requirement', 'Grades', 'Progress', 'Reward', 'Title', 'How often (simulated)', 'Absences, short weeks, excused work']
const both = (f: (g: Grade) => string) => (f('6th') === f('8th') ? f('8th') : `${f('8th')} Grade 6: ${f('6th')}`)
const quarterly = CHAPTER.map(c => [`${c.name} (${c.rarity})`, both(g => c.requirement(c.usual, g)), C[c.key].need, ALL, C[c.key].how, 'Badge', c.title ? `${c.title.name} · Quarter 4` : 'None', frequency(`ch-${c.key}`, GRADES), C[c.key].away])
const permanent = Object.entries(PERMANENT_TEXT).map(([id, t]) => [`${t.name} (${t.rarity})`, P[id].in.length === 1 ? t.requirement(P[id].in[0], goalOf(P[id].in[0], id)) : both(g => t.requirement(g, goalOf(g, id))), P[id].need, P[id].grades, P[id].how, 'Badge', 'None', frequency(id, P[id].in), P[id].away])
const md = (rows: string[][]) => `| ${COLUMNS.join(' | ')} |\n|${COLUMNS.map(() => '---').join('|')}|\n${rows.map(r => `| **${r[0].replace(' (', '** (')} | ${r.slice(1).join(' | ')} |`).join('\n')}\n`
writeFileSync(`${DOCS}/data/approval-quarterly.md`, md(quarterly)); writeFileSync(`${DOCS}/data/approval-permanent.md`, md(permanent))
const cell = (s: string) => `"${s.replaceAll('"', '""')}"`
writeFileSync(`${DOCS}/APPROVAL_TABLE.csv`, '\ufeff' + [['Group', ...COLUMNS, 'Kyle: approve or change'], ...quarterly.map(r => ['Every quarter', ...r, '']), ...permanent.map(r => ['Permanent', ...r, ''])].map(l => l.map(cell).join(',')).join('\r\n') + '\r\n')
writeFileSync(`${DOCS}/data/approval.json`, JSON.stringify({ columns: COLUMNS, quarterly, permanent }))

writeFileSync(`${DOCS}/data/quarterly-proposals.md`, CHAPTER.map((c, i) => `### ${i + 1}. ${c.name}

| | |
|---|---|
| On the locked badge | ${c.requirement(c.usual, '8th')} |
${c.requirement(c.usual, '6th') === c.requirement(c.usual, '8th') ? '' : `| Grade 6 reads | ${c.requirement(c.usual, '6th')} |\n`}| After earning it | ${c.description} |
| The System says | “${c.announce}” |
| Rarity and picture | ${cap(c.rarity)}, existing “${c.glyph}” picture |
| Reward | ${c.title ? `The badge and the text title **${c.title.name} · Quarter 4** (the name of the quarter is filled in)` : 'The badge'} |
`).join('\n'))

// ---- before and after
const csv = readFileSync(`${DOCS}/data/audit-achievements.csv`, 'utf8').replace(/^\ufeff/, '').trim().split('\n').slice(1).map(l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replaceAll('""', '"')))
const rows = csv.map(r => {
  const [id, name, , rarity, requirement, reward, auto] = r, t = PERMANENT_TEXT[id], before = auto.startsWith('Yes') ? 'Automatic' : BELL.has(id) ? 'Built, but off' : 'Teacher, by hand'
  const eight = t?.requirement('8th', goalOf('8th', id)), six = t?.requirement('6th', goalOf('6th', id))
  return { id, name, rarity, before, after: t ? 'Automatic' : before, rule: t ? (eight === six ? eight : `Grades 7 and 8: ${eight} Grade 6: ${six}`) : requirement, reward, change: t ? 'Becomes automatic' : 'Unchanged', kind: 'Permanent' }
})
const added = CHAPTER.map(c => ({ id: `ach-ch-<quarter>-${c.key}`, name: c.name, rarity: c.rarity, before: 'Did not exist', after: 'Automatic', rule: c.requirement(c.usual), reward: c.title ? `Title: ${c.title.name} · <quarter>` : 'None', change: 'New, for approval', kind: 'Every quarter' }))
const all = [...rows, ...added], q = (s: string) => `"${s.replaceAll('"', '""')}"`
writeFileSync(`${DOCS}/data/inventory.csv`, '\ufeff' + [['ID', 'Name', 'Kind', 'Rarity', 'Before', 'After', 'Change', 'Rule after the sprint', 'Reward'], ...all.map(x => [x.id, x.name, x.kind, x.rarity, x.before, x.after, x.change, x.rule, x.reward])].map(l => l.map(q).join(',')).join('\r\n') + '\r\n')
const n = (f: (x: (typeof all)[number]) => boolean, list = all) => list.filter(f).length
const count = { before: rows.length, autoBefore: n(x => x.before === 'Automatic', rows), handBefore: n(x => x.before.startsWith('Teacher'), rows), off: n(x => x.before.startsWith('Built'), rows), autoAfter: n(x => x.after === 'Automatic', rows), handAfter: n(x => x.after.startsWith('Teacher'), rows), quarterly: added.length }
writeFileSync(`${DOCS}/data/inventory.md`, `| | Before | After |\n|---|---|---|\n| Permanent achievements | ${count.before} | ${rows.length} |\n| Awarded automatically | ${count.autoBefore} | ${count.autoAfter} |\n| Awarded by the teacher by hand | ${count.handBefore} | ${count.handAfter} |\n| Built, but switched off | ${count.off} | ${n(x => x.after.startsWith('Built'), rows)} |\n| Quarterly achievements, new every quarter | 0 | ${count.quarterly} |\n\n## The thirteen that become automatic\n\n| Badge | Before | Rule after the sprint |\n|---|---|---|\n${rows.filter(x => x.change !== 'Unchanged').map(x => `| ${x.name} | ${x.before} | ${x.rule} |`).join('\n')}\n\n## Still by hand, always the teacher's decision\n\n${rows.filter(x => x.after.startsWith('Teacher')).map(x => x.name).join(', ')}.\n\n## Automatic today and unchanged\n\n${rows.filter(x => x.before === 'Automatic').map(x => x.name).join(', ')}.\n`)
console.log(count, cases.map(c => c[1].join(' ')))
