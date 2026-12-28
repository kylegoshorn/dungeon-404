// Writes the tables of the proposal and the inventory straight from the prepared rules, so documents and tests cannot disagree.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/data/build-tables.ts
// audit-achievements.csv is the unchanged table of the audit checkpoint a98b85a.
import { readFileSync, writeFileSync } from 'node:fs'
import { CHAPTER } from '../../../tests/prepared/achievements/chapter.ts'
import { PERMANENT_TEXT } from '../../../tests/prepared/achievements/permanent.ts'
import { permanentProgress, quarterlyProgress, type Evidence, type Grade, type Quarter } from '../../../tests/prepared/achievements/rules.ts'
import { BELL_ACHIEVEMENTS } from '../../../src/lib/bell-work/recognition.ts'
import { WEEKS } from '../../../tests/prepared/achievements/world.ts'

const DOCS = 'docs/sprint-1-achievements'
const LEVELS = [0, 40, 85, 130, 175, 225, 275, 325, 375, 425, 475, 525, 575, 625, 675, 725, 775, 825, 875, 925]
const BELL = new Set(BELL_ACHIEVEMENTS.map(a => a.id))
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

// ---- targets in typical situations
function targets(o: { checks?: number; away?: number[]; from?: number; last?: number; closed?: number[] }) {
  const n = o.checks ?? 3, weeks = WEEKS.map((w, i) => (o.closed?.includes(i + 1) || i + 1 > (o.last ?? 9) ? [] : w))
  const quarter: Quarter = { id: '00000000-0000-4000-8000-000000000000', days: weeks.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: WEEKS[8].at(-1)! }
  const e: Evidence = { grade: '8th', joined: o.from ? WEEKS[o.from - 1][0] : '2026-09-01', onboarding: null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [3, 6, 9].map(week => ({ week, defeatedOn: weeks[week - 1].length ? WEEKS[week - 1].at(-1)! : null })) }
  weeks.forEach((w, i) => { for (const date of w) if (o.away?.includes(i + 1)) e.marks[date] = 'excused'; for (const date of w.slice(0, n)) if (date >= e.joined) e.checks.push({ date, answered: true, correct: 2, questions: 3 }) })
  return quarterlyProgress(e, quarter, { checksPerWeek: n, levels: LEVELS }).map(p => p.target)
}
const cases: [string, number[]][] = [['Usual: 3 lesson checks a week', targets({})], ['1 a week', targets({ checks: 1 })], ['2 a week', targets({ checks: 2 })], ['5 a week', targets({ checks: 5 })], ['Excused for two weeks', targets({ away: [4, 5] })], ['Joined in week 5', targets({ from: 5 })], ['Closed for one week', targets({ closed: [4] })], ['Quarter of 7 weeks', targets({ last: 7 })]]
writeFileSync(`${DOCS}/data/quarterly-targets.md`, `| Achievement | ${cases.map(c => c[0]).join(' | ')} |\n|---|${cases.map(() => '---').join('|')}|\n${CHAPTER.map((c, i) => `| ${c.name} | ${cases.map(x => x[1][i]).join(' | ')} |`).join('\n')}\n`)

writeFileSync(`${DOCS}/data/quarterly-proposals.md`, CHAPTER.map((c, i) => `### ${i + 1}. ${c.name}

| | |
|---|---|
| Requirement, as the student reads it | ${c.requirement(c.usual)} |
| Text after earning it | ${c.description} |
| The System says | “${c.announce}” |
| Rarity and picture | ${cap(c.rarity)}, existing “${c.glyph}” picture |
| Reward | ${c.title ? `The badge and the text title **${c.title.name} · Quarter 4** (the name of the quarter is filled in)` : 'The badge'} |
`).join('\n'))

// ---- before and after
const csv = readFileSync(`${DOCS}/data/audit-achievements.csv`, 'utf8').replace(/^\ufeff/, '').trim().split('\n').slice(1).map(l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replaceAll('""', '"')))
const blank = (grade: Grade): Evidence => ({ grade, joined: '2026-09-01', onboarding: null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [] })
const full: Quarter = { id: '0', days: WEEKS.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: WEEKS[8].at(-1)! }
const goal = (g: Grade, id: string) => ({ 'ach-home-row-hero': 3, 'ach-bell-quarter-complete': 6 } as Record<string, number>)[id] ?? permanentProgress(blank(g), full, { checksPerWeek: 3, levels: LEVELS }).find(p => p.id === id)!.target
const rows = csv.map(r => {
  const [id, name, , rarity, requirement, reward, auto] = r, t = PERMANENT_TEXT[id], before = auto.startsWith('Yes') ? 'Automatic' : BELL.has(id) ? 'Built, but off' : 'Teacher, by hand'
  const eight = t?.requirement('8th', goal('8th', id)), six = t?.requirement('6th', goal('6th', id))
  return { id, name, rarity, before, after: t ? 'Automatic' : before, rule: t ? (eight === six ? eight : `Grades 7 and 8: ${eight} Grade 6: ${six}`) : requirement, reward, change: t ? 'Becomes automatic' : 'Unchanged', kind: 'Permanent' }
})
const added = CHAPTER.map(c => ({ id: `ach-ch-<quarter>-${c.key}`, name: c.name, rarity: c.rarity, before: 'Did not exist', after: 'Automatic', rule: c.requirement(c.usual), reward: c.title ? `Title: ${c.title.name} · <quarter>` : 'None', change: 'New, for approval', kind: 'Every quarter' }))
const all = [...rows, ...added], q = (s: string) => `"${s.replaceAll('"', '""')}"`
writeFileSync(`${DOCS}/data/inventory.csv`, '\ufeff' + [['ID', 'Name', 'Kind', 'Rarity', 'Before', 'After', 'Change', 'Rule after the sprint', 'Reward'], ...all.map(x => [x.id, x.name, x.kind, x.rarity, x.before, x.after, x.change, x.rule, x.reward])].map(l => l.map(q).join(',')).join('\r\n') + '\r\n')
const n = (f: (x: (typeof all)[number]) => boolean, list = all) => list.filter(f).length
const count = { before: rows.length, autoBefore: n(x => x.before === 'Automatic', rows), handBefore: n(x => x.before.startsWith('Teacher'), rows), off: n(x => x.before.startsWith('Built'), rows), autoAfter: n(x => x.after === 'Automatic', rows), handAfter: n(x => x.after.startsWith('Teacher'), rows), quarterly: added.length }
writeFileSync(`${DOCS}/data/inventory.md`, `| | Before | After |\n|---|---|---|\n| Permanent achievements | ${count.before} | ${rows.length} |\n| Awarded automatically | ${count.autoBefore} | ${count.autoAfter} |\n| Awarded by the teacher by hand | ${count.handBefore} | ${count.handAfter} |\n| Built, but switched off | ${count.off} | ${n(x => x.after.startsWith('Built'), rows)} |\n| Quarterly achievements, new every quarter | 0 | ${count.quarterly} |\n\n## The thirteen that become automatic\n\n| Badge | Before | Rule after the sprint |\n|---|---|---|\n${rows.filter(x => x.change !== 'Unchanged').map(x => `| ${x.name} | ${x.before} | ${x.rule} |`).join('\n')}\n\n## Still by hand, always the teacher's decision\n\n${rows.filter(x => x.after.startsWith('Teacher')).map(x => x.name).join(', ')}.\n\n## Automatic today and unchanged\n\n${rows.filter(x => x.before === 'Automatic').map(x => x.name).join(', ')}.\n`)
console.log(count, cases.map(c => c[1].join(' ')))
