// Writes ACHIEVEMENTS.md, INVENTORY.md and their tables straight from the rules of the application, so documents and code cannot disagree.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/data/build-tables.ts
// audit-achievements.csv is the unchanged table of the audit checkpoint a98b85a.
import { readFileSync, writeFileSync } from 'node:fs'
import { BELL_ACHIEVEMENTS } from '../../../src/lib/bell-work/recognition.ts'
import { DEFAULT_CONFIG } from '../../../src/lib/game/config.ts'
import { quarterlyProgress, type Evidence, type Grade, type Quarter } from '../../../src/lib/achievements/rules.ts'
import { ACTIVE_QUARTER_BADGES, KIND_LABEL, PERMANENT_BADGES, QUARTER_BADGES, usualGoal, type Badge } from '../../../src/lib/achievements/texts.ts'
import { WEEKS as LIST } from '../../../tests/prepared/progression/curriculum.ts'

const DOCS = 'docs/sprint-1-achievements', WEEKS = LIST.map(w => w.days), N = WEEKS.length, GRADES: Grade[] = ['6th', '7th', '8th']
const BELL = new Set(BELL_ACHIEVEMENTS.map(a => a.id)), ONLY6 = new Set(['ach-keyboard-gladiator', 'ach-home-row-hero'])
const table = (head: string[], rows: string[][]) => `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map(r => `| ${r.join(' | ')} |`).join('\n')}\n`
const csv = (rows: string[][]) => '\ufeff' + rows.map(l => l.map(s => `"${s.replaceAll('"', '""')}"`).join(',')).join('\r\n') + '\r\n'

// ---- goals in typical situations, on the last class day, from the rules themselves
function targets(o: { checks?: number; away?: number[]; from?: number; last?: number; closed?: number[] }, grade: Grade) {
  const n = o.checks ?? 1, weeks = WEEKS.map((w, i) => (o.closed?.includes(i + 1) || i + 1 > (o.last ?? N) ? [] : w))
  const quarter: Quarter = { id: '00000000-0000-4000-8000-000000000000', days: weeks.flatMap((w, i) => w.map(date => ({ date, week: i + 1 }))), through: WEEKS[N - 1].at(-1)!, final: true }
  const e: Evidence = { grade, joined: o.from ? WEEKS[o.from - 1][0] : '2026-09-01', onboarding: null, reasons: [], marks: {}, seen: [], bell: [], checks: [], challenges: [], typing: [], lifetime: { bellAnswers: 0, bellOnTime: 0, typing: 0 }, finds: 0, xp: 0 }
  weeks.forEach((w, i) => { for (const date of w) if (o.away?.includes(i + 1)) e.marks[date] = 'excused'; for (const date of w.slice(0, n)) if (date >= e.joined && !o.away?.includes(i + 1)) e.checks.push({ date, answered: true, correct: 2, questions: 3 }) })
  return quarterlyProgress(e, quarter, { levels: DEFAULT_CONFIG.levelThresholds }).map(p => (!p.offered ? 'not offered' : p.of !== undefined ? `${p.target} of ${p.of}` : `${p.target}`))
}
const CASES = [['One lesson check a week', {}], ['Three a week', { checks: 3 }], ['Excused for two weeks', { away: [4, 5] }], ['Joined in week 5', { from: 5 }], ['One week closed', { closed: [4] }], ['Quarter of 7 weeks', { last: 7 }]] as const
const eight = CASES.map(c => targets(c[1] as never, '8th')), six = CASES.map(c => targets(c[1] as never, '6th'))
const goalTable = table(['Achievement', ...CASES.map(c => c[0])], ACTIVE_QUARTER_BADGES.map((b, i) => [b.name, ...CASES.map((_, k) => (eight[k][i] === six[k][i] ? eight[k][i] : `${eight[k][i]} (grade 6: ${six[k][i]})`))]))

// ---- how often, from the simulation
type Freq = Record<'engaged' | 'typical' | 'less' | 'week', number>
const SIM = JSON.parse(readFileSync(`${DOCS}/data/quarter-simulation.json`, 'utf8')) as { perAssumption: Record<string, Record<Grade, { freq: Record<string, Freq> }>>; moreChecksAndRecognition: Record<Grade, { freq: Record<string, Freq> }> }
const often = (id: string, grades: Grade[]) => {
  const all = [...Object.values(SIM.perAssumption), SIM.moreChecksAndRecognition].flatMap(x => grades.map(g => x[g].freq[id] ?? { engaged: 0, typical: 0, less: 0, week: 0 }))
  const range = (k: keyof Freq) => { const a = all.map(r => r[k]), lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? `${lo}` : `${lo} to ${hi}` }
  return [range('engaged'), range('typical'), range('less')]
}

// ---- the achievements
const both = (f: (g: Grade) => string) => (f('6th') === f('8th') ? f('8th') : `${f('8th')} **Grade 6:** ${f('6th')}`)
const reads = (b: Badge, goal: (g: Grade) => number) => (ONLY6.has(b.key) ? b.requirement('6th', goal('6th')) : both(g => b.requirement(g, goal(g))))
const COLUMNS = ['Achievement', 'What the student reads', 'It says', 'Counted from', 'Title']
const rowOf = (b: Badge, goal: (g: Grade) => number, title: string | null) => [`**${b.name}** (${b.rarity})`, reads(b, goal), KIND_LABEL[b.kind], b.source, title ?? 'None']
const permanent = PERMANENT_BADGES.map(b => rowOf(b, g => usualGoal(b.key, g), null)), quarterly = QUARTER_BADGES.map(b => rowOf(b, g => b.usual?.(g) ?? 0, b.title?.name ?? null))
const frequency = [...PERMANENT_BADGES.map(b => [b.name, 'Permanent', ...often(b.key, ONLY6.has(b.key) ? ['6th'] : b.key === 'ach-mini-challenge-master' ? ['7th', '8th'] : GRADES)]), ...ACTIVE_QUARTER_BADGES.map(b => [b.name, 'Quarterly', ...often(`ch-${b.key}`, GRADES)])]
writeFileSync(`${DOCS}/ACHIEVEMENTS.md`, `# The 25 achievements as they are built

This page is written by a program from the rules the application uses. The same numbers decide the award, the progress bar and the text a student reads. As a table: [data/achievements.csv](data/achievements.csv).

**Reward:** the badge. None of them gives XP, a box or salvage. Four quarterly ones also give a text title. A quarterly title carries its quarter's name, cannot come from a box and cannot be crafted.

## Thirteen permanent achievements

They keep their names, pictures and rarity. New is only that they can be awarded automatically.

${table(COLUMNS, permanent)}
## Twelve quarterly achievements

Ten can be used. **First Boss Down** and **Clean Sweep** (with the title Boss Cleanup Crew) are only written down: they have no rule, no switch and no award until each class has its own boss progress.

${table(COLUMNS, quarterly)}
## Goals follow what was really offered

A goal can get smaller, never larger. "9 of 10" means: nine out of the ten that were held.

${goalTable}
- **Absent, excused, not enrolled yet:** those days are left out.
- **Too little offered:** the badge is not awarded to anyone. The student reads "Not part of this quarter for you. You are not missing anything."
- **A shortened or closed week** has fewer days or none, and the goals follow.

## How often they are likely to be earned

Simulated: 1,000 fictional students per grade with assumed behavior, five sets of assumptions. Not a forecast for your classes. Numbers are students of 100 in one quarter.

${table(['Achievement', 'Group', 'Highly engaged', 'Typical', 'Less active'], frequency)}`)
const plain = (r: string[]) => r.map(c => c.replaceAll('**', ''))
writeFileSync(`${DOCS}/data/achievements.csv`, csv([['Group', ...COLUMNS, 'State'], ...permanent.map(r => ['Permanent', ...plain(r), 'Built, starts off']), ...quarterly.map((r, i) => ['Every quarter', ...plain(r), QUARTER_BADGES[i].active ? 'Built, starts off' : 'Definition only, not active'])]))

// ---- before and after
const audit = readFileSync(`${DOCS}/data/audit-achievements.csv`, 'utf8').replace(/^\ufeff/, '').trim().split('\n').slice(1).map(l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replaceAll('""', '"')))
const rows = audit.map(([id, name, , rarity, requirement, reward, auto]) => { const b = PERMANENT_BADGES.find(x => x.key === id); return { id, name, rarity, kind: 'Permanent', before: auto.startsWith('Yes') ? 'Automatic' : BELL.has(id) ? 'Built, but off' : 'Teacher, by hand', now: b ? 'Can be automatic, starts off' : auto.startsWith('Yes') ? 'Automatic' : 'Teacher, by hand', rule: b ? reads(b, g => usualGoal(b.key, g)).replaceAll('**', '') : requirement, reward } })
const added = QUARTER_BADGES.map(b => ({ id: `ach-ch-<quarter>-${b.key}`, name: b.name, rarity: b.rarity as string, kind: 'Every quarter', before: 'Did not exist', now: b.active ? 'Can be automatic, starts off' : 'Definition only, not active', rule: reads(b, g => b.usual?.(g) ?? 0).replaceAll('**', ''), reward: b.title ? `Title: ${b.title.name} · <quarter>` : 'None' }))
writeFileSync(`${DOCS}/data/inventory.csv`, csv([['ID', 'Name', 'Kind', 'Rarity', 'Before', 'Now', 'Rule', 'Reward'], ...[...rows, ...added].map(x => [x.id, x.name, x.kind, x.rarity, x.before, x.now, x.rule, x.reward])]))
const n = (k: 'before' | 'now', v: string) => rows.filter(x => x[k].startsWith(v)).length
writeFileSync(`${DOCS}/INVENTORY.md`, `# Achievement inventory, before and after

Every achievement with its rule and reward: [data/inventory.csv](data/inventory.csv), ${rows.length + added.length} rows.

${table(['', 'January release', 'This sprint'], [['Permanent achievements', `${rows.length}`, `${rows.length}`], ['Always automatic', `${n('before', 'Automatic')}`, `${n('now', 'Automatic')}`], ['Built, but switched off', `${n('before', 'Built')}`, '0'], ['Can be automatic, start switched off', '0', `${n('now', 'Can be')}`], ['Only by the teacher', `${n('before', 'Teacher')}`, `${n('now', 'Teacher')}`], ['Quarterly achievements that can be started', '0', `${ACTIVE_QUARTER_BADGES.length}`], ['Quarterly achievements written down only', '0', `${QUARTER_BADGES.length - ACTIVE_QUARTER_BADGES.length}`]])}
## Still only by the teacher

${rows.filter(x => x.now === 'Teacher, by hand').map(x => x.name).join(', ')}.

## Always automatic, unchanged

${rows.filter(x => x.now === 'Automatic').map(x => x.name).join(', ')}.

## What does not change

- No permanent achievement is removed or renamed. No reward and no rarity changes.
- An award a student already has keeps its date, its giver and its note.
- While a switch is off, that badge is awarded by hand exactly as today.
`)
console.log(rows.length, added.length, eight.map(x => x.join(' ')))
