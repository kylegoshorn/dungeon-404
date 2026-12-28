// The January quarter, simulated for 1,000 fictional students per grade with Kyle's confirmed XP rules and the prepared rules.
//   node --experimental-strip-types --no-warnings docs/sprint-1-achievements/simulation/quarter-simulation.ts [seed]
// No database, no real student, no real class. How students behave and what assignments are worth is ASSUMED (see BEHAVIOR and
// ASSUMED in tests/prepared/progression/curriculum.ts). Dates, lessons, Bell Work days, XP rules and levels are not.
import { writeFileSync } from 'node:fs'
import { DEFAULT_CONFIG, levelFromXp } from '../../../src/lib/game/config.ts'
import { ASSUMED, bossDays, quarterWork, WEEKS, type Planned } from '../../../tests/prepared/progression/curriculum.ts'
import { progress, weeklyGoal, xpFor, type Results } from '../../../tests/prepared/progression/available.ts'
import { battle, PROPOSED } from '../../../tests/prepared/progression/boss.ts'
import { worldPlan } from '../../../tests/prepared/progression/weeks.ts'
import { isSteady, weeks as weeksOf, permanentProgress, quarterlyProgress, REASONS, type Evidence, type Grade, type Quarter } from '../../../tests/prepared/achievements/rules.ts'

const seed = Number(process.argv[2] ?? 404), CLASSES = 40, OUT = 'docs/sprint-1-achievements/data', LEVELS = DEFAULT_CONFIG.levelThresholds, N = WEEKS.length
let state = 1
const rand = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const chance = (p: number) => rand() < p, around = (m: number, spread: number) => Math.min(1, Math.max(0, m + (rand() + rand() + rand() - 1.5) * spread * 1.15))

/** ASSUMED behavior: probabilities per day or per piece of work. 25 students per class. */
const BEHAVIOR = {
  engaged: { label: 'Highly engaged', n: 7, present: .98, submit: .99, quality: .95, onTime: .97, typing: .98, perfect: .72, answer: 1, correct: .85, teacher: 10, cards: [3, 6, 9], tour: .99, weight: 3 },
  typical: { label: 'Typical', n: 12, present: .95, submit: .93, quality: .84, onTime: .8, typing: .86, perfect: .42, answer: .97, correct: .62, teacher: 5, cards: [4, 8], tour: .95, weight: 2 },
  less: { label: 'Less active', n: 4, present: .87, submit: .7, quality: .68, onTime: .45, typing: .5, perfect: .14, answer: .85, correct: .42, teacher: 2, cards: [7], tour: .85, weight: 1 },
  excused: { label: 'Typical, two weeks excused', n: 1, present: .95, submit: .93, quality: .84, onTime: .8, typing: .86, perfect: .42, answer: .97, correct: .62, teacher: 5, cards: [6], tour: .95, weight: 2, away: [4, 5] },
  late: { label: 'Typical, joined in week 4', n: 1, present: .95, submit: .93, quality: .84, onTime: .8, typing: .86, perfect: .42, answer: .97, correct: .62, teacher: 5, cards: [7], tour: .95, weight: 2, from: 4 },
} as const
type Behavior = Record<'n' | 'present' | 'submit' | 'quality' | 'onTime' | 'typing' | 'perfect' | 'answer' | 'correct' | 'teacher' | 'tour' | 'weight', number> & { label: string; cards: readonly number[]; away?: readonly number[]; from?: number }
type Type = keyof typeof BEHAVIOR
type Student = { id: string; type: Type; results: Results; e: Evidence; bonus: Record<'teacher' | 'checks' | 'keycards', number>; weekXp: number[]; classXp: number; bySource: Record<string, number>; earnedIn: Map<string, number>; goals: Record<string, number>; xpGoals: number; weeksOffered: number; steady: number }

const grades: Grade[] = ['6th', '7th', '8th'], quarterAt = (w: number, worlds: number[][]): Quarter => ({ id: 'abcdef01-0000-4000-8000-000000000000', days: WEEKS.flatMap(x => x.days.map(date => ({ date, week: x.number }))), through: WEEKS[w - 1].days.at(-1)!, worlds })
const SHARES = [.6, .65, .7, .75, .8]

function simulate(grade: Grade, work: Planned[], checksPerWeek: number, recognitions = 3, size?: Partial<Record<keyof typeof BEHAVIOR, number>>) {
  const worlds = worldPlan(WEEKS, bossDays(grade)), students: Student[] = [], wins: Record<string, number[]> = Object.fromEntries(SHARES.map(s => [s, [0, 0, 0]])), health: number[][] = [[], [], []]
  for (let c = 0; c < CLASSES; c++) {
    const mood = (rand() + rand() - 1) * .06, room: Student[] = [] // some classes are a little stronger than others
    const checkDays = WEEKS.flatMap(w => { const free = w.days.filter(d => d !== WEEKS[0].days[0]); return Array.from({ length: Math.min(free.length, checksPerWeek) }, (_, i) => ({ week: w.number, date: free[Math.floor(((i + .5) * free.length) / Math.min(free.length, checksPerWeek))] })) })
    for (const [type, b] of Object.entries(BEHAVIOR) as [Type, Behavior][]) for (let i = 0; i < (size?.[type] ?? b.n); i++) {
      const joined = b.from ? WEEKS[b.from - 1].days[0] : '2026-09-01', q = around(b.quality + mood, .08), ok = (p: number) => chance(Math.min(1, Math.max(0, p + mood)))
      const e: Evidence = { grade, joined, onboarding: chance(b.tour) ? 'done' : null, reasons: [], marks: {}, bell: [], checks: [], objectives: [], lifetime: { bellAnswers: 0, bellOnTime: 0, checks: 0, typing: 0 }, finds: 0, xp: 0, bosses: [] }
      for (const w of WEEKS) for (const d of w.days) if (d >= joined) e.marks[d] = b.away?.includes(w.number) ? 'excused' : chance(b.present) ? 'present' : 'absent'
      const results: Results = {}, s: Student = { id: `${c}-${type}-${i}`, type, results, e, bonus: { teacher: 0, checks: 0, keycards: 0 }, weekXp: Array(N).fill(0), classXp: 0, bySource: {}, earnedIn: new Map(), goals: {}, xpGoals: 0, weeksOffered: 0, steady: 0 }
      for (const o of work) {
        const here = e.marks[o.date], out = !here || here === 'excused', put = (points: number) => { results[o.id] = { status: 'graded', points } }
        if (o.kind === 'bell') { // late or missing brings no XP; an absent day is not part of the calculation
          const answer = here === 'present' ? (ok(b.onTime) ? 'on time' : chance(b.answer * .85) ? 'late' : null) : here && chance(b.submit * .5) ? 'makeup submitted' : null // half of the missed days are offered as a makeup
          if (here) e.bell.push({ date: o.date, required: here !== 'excused', answer, held: false, technical: false, makeup: answer === 'makeup submitted' })
          if (here !== 'present') results[o.id] = { status: 'excused' }; else put(answer === 'on time' ? 5 : 0)
        } else if (o.kind === 'typing') {
          const days = WEEKS[o.week - 1].days, gone = 2 * days.filter(d => e.marks[d] !== 'present').length > days.length, done = !gone && ok(b.typing)
          if (days.some(d => d >= joined)) e.objectives.push({ week: o.week, category: 'Typing practice', optional: false, status: gone ? 'excused' : done ? 'complete' : null, verifiedOn: done ? days.at(-1)! : null })
          if (gone) results[o.id] = { status: 'excused' }; else put(done ? 25 : 0)
        } else if (o.kind === 'exit') { if (here !== 'present') results[o.id] = { status: 'excused' }; else put(ok(b.perfect) ? o.max : Math.round(o.max * around(Math.min(.8, q - .1), .15))) }
        else if (out) results[o.id] = { status: 'excused' }
        else put(ok(b.submit) ? Math.round(o.max * around(q, .12)) : 0)
        const r = results[o.id]!, xp = r.status === 'graded' ? xpFor(o, r.points) : 0
        s.weekXp[o.week - 1] += xp; s.classXp += xp; s.bySource[o.kind] = (s.bySource[o.kind] ?? 0) + xp
        if (o.kind === 'mini-challenge' && !out) e.objectives.push({ week: o.week, category: 'Mini-challenge', optional: false, status: xp > 0 ? 'complete' : null, verifiedOn: o.date })
      }
      for (const k of checkDays) { const here = e.marks[k.date]; if (!here || here === 'excused') continue // existing XP rule: 2 for taking part and 5 for a correct answer, per question
        const answered = here === 'present' && chance(b.answer), correct = answered ? [0, 1, 2].filter(() => ok(b.correct)).length : 0
        e.checks.push({ date: k.date, answered, correct, questions: 3 }); const xp = answered ? 6 + 5 * correct : 0; s.bonus.checks += xp; s.weekXp[k.week - 1] += xp }
      for (const w of WEEKS) if (w.days.some(d => e.marks[d] === 'present')) { s.bonus.teacher += b.teacher; s.weekXp[w.number - 1] += b.teacher; if ((b.cards as readonly number[]).includes(w.number)) { s.bonus.keycards += 100; s.weekXp[w.number - 1] += 100 } }
      room.push(s)
    }
    // Approved recognitions per class and week (three, or ten in the second run), more often for students who take part more. Assumed.
    for (const w of WEEKS) for (let k = 0; k < recognitions; k++) { const date = w.days[Math.floor(rand() * w.days.length)], here = room.filter(s => s.e.marks[date] === 'present').flatMap(s => Array(BEHAVIOR[s.type].weight).fill(s) as Student[]); if (here.length) here[Math.floor(rand() * here.length)].e.reasons.push({ reason: REASONS[Math.floor(rand() * 3)], date }) }
    // The class battle, with the class's own work.
    const members = room.map(s => ({ id: s.id, results: s.results })), result = worlds.map(w => battle(work, members, w.weeks, { week: w.bossWeek }))
    for (const need of SHARES) worlds.forEach((w, i) => { if (battle(work, members, w.weeks, { week: w.bossWeek }, { ...PROPOSED, need }).beaten) wins[need][i]++ })
    result.forEach((r, i) => health[i].push(r.health))
    for (const s of room) {
      s.e.bosses = worlds.map((w, i) => ({ module: w.module, defeatedOn: result[i].beaten ? WEEKS[w.bossWeek - 1].days.at(-1)! : null }))
      for (const share of SHARES) s.goals[share] = 0
      for (const w of WEEKS) { const g = SHARES.map(x => weeklyGoal(work, s.results, w.number, x)); if (g[0].offered) { s.weeksOffered++; g.forEach((x, i) => { if (x.reached) s.goals[SHARES[i]]++ }); if ((progress(work, s.results, [w.number]).percent ?? 0) >= 70) s.xpGoals++ } }
      let xp = 0
      for (const w of WEEKS) {
        xp += s.weekXp[w.number - 1]; const last = w.days.at(-1)!, level = levelFromXp(xp, LEVELS)
        const e: Evidence = { ...s.e, xp, finds: Math.floor(1.2 * (level - 1)), lifetime: { bellAnswers: s.e.bell.filter(b => b.answer && b.date <= last).length, bellOnTime: s.e.bell.filter(b => b.answer === 'on time' && b.date <= last).length, checks: s.e.checks.filter(k => k.answered && k.date <= last).length, typing: s.e.objectives.filter(o => o.category === 'Typing practice' && o.status === 'complete' && o.week <= w.number).length },
          objectives: s.e.objectives.map(o => (o.week > w.number && o.status === 'complete' ? { ...o, status: null, verifiedOn: null } : o)) }
        const q = quarterAt(w.number, worlds.map(x => x.weeks))
        for (const p of [...permanentProgress(e, q), ...quarterlyProgress(e, q, { levels: LEVELS })]) if (p.earned) { const id = p.id.replace(/^ach-ch-.{8}-/, 'ch-'); if (!s.earnedIn.has(id)) s.earnedIn.set(id, w.number) }
      }
      s.e.xp = xp; s.steady = weeksOf(s.e, quarterAt(N, worlds.map(x => x.weeks))).filter(isSteady).length
    }
    students.push(...room)
  }
  return { students, wins, health, worlds }
}

const avg = (a: number[]) => (a.length ? a.reduce((n, x) => n + x, 0) / a.length : 0), round = (n: number, d = 0) => Number(n.toFixed(d))
const types = Object.keys(BEHAVIOR) as Type[], results: Record<string, unknown> = {}, perAssumption: Record<string, Record<string, ReturnType<typeof summary>>> = {}
function summary(grade: Grade, work: Planned[], sim: ReturnType<typeof simulate>) {
  const of = (f: (s: Student) => boolean) => sim.students.filter(f), total = (s: Student) => s.classXp + s.bonus.teacher + s.bonus.checks + s.bonus.keycards
  const line = (list: Student[]) => ({ students: list.length, classXp: round(avg(list.map(s => s.classXp))), bonusXp: round(avg(list.map(s => total(s) - s.classXp))), totalXp: round(avg(list.map(total))),
    available: round(avg(list.map(s => progress(work, s.results).available))), percent: round(avg(list.map(s => progress(work, s.results).percent ?? 0)), 1), strength: round(100 * avg(list.map(s => progress(work, s.results).strength ?? 0)), 1),
    level: round(avg(list.map(s => levelFromXp(total(s), LEVELS))), 1), top: round(100 * list.filter(s => total(s) >= LEVELS.at(-1)!).length / list.length),
    topWeek: (w => (w.length ? round(avg(w), 1) : null))(list.flatMap(s => { let x = 0; const i = s.weekXp.findIndex(v => (x += v) >= LEVELS.at(-1)!); return i < 0 ? [] : [i + 1] })),
    goals: Object.fromEntries(SHARES.map(x => [x, round(100 * avg(list.map(s => s.goals[x] / Math.max(1, s.weeksOffered))))])),
    steadyWeeks: Object.fromEntries([6, 7, 8].map(n => [n, round(100 * list.filter(s => s.steady >= n).length / list.length)])),
    goal70ByXp: round(100 * avg(list.map(s => s.xpGoals / Math.max(1, s.weeksOffered)))), levelByWeek: WEEKS.map((_, i) => round(avg(list.map(s => levelFromXp(s.weekXp.slice(0, i + 1).reduce((n, x) => n + x, 0), LEVELS))), 1)),
    bySource: Object.fromEntries([...new Set(work.map(o => o.kind))].map(k => [k, round(avg(list.map(s => s.bySource[k] ?? 0)))])), bonus: { teacher: round(avg(list.map(s => s.bonus.teacher))), checks: round(avg(list.map(s => s.bonus.checks))), keycards: round(avg(list.map(s => s.bonus.keycards))) } })
  const ids = [...new Set(sim.students.flatMap(s => [...s.earnedIn.keys()]))], freq = Object.fromEntries(ids.map(id => [id, Object.fromEntries([...types, 'all' as const].map(t => { const l = of(s => t === 'all' || s.type === t); return [t, round(100 * l.filter(s => s.earnedIn.has(id)).length / l.length)] })) as Record<Type | 'all', number> & { week?: number }]))
  for (const id of ids) freq[id].week = [...of(s => s.earnedIn.has(id)).map(s => s.earnedIn.get(id)!)].sort((a, b) => a - b)[Math.floor(of(s => s.earnedIn.has(id)).length / 2)]
  return { available: work.reduce((n, o) => n + o.max, 0), availableBySource: Object.fromEntries([...new Set(work.map(o => o.kind))].map(k => [k, work.filter(o => o.kind === k).reduce((n, o) => n + o.max, 0)])),
    types: Object.fromEntries(types.map(t => [t, line(of(s => s.type === t))])) as Record<Type, ReturnType<typeof line>>, all: line(sim.students), freq, badges: { quarterly: round(avg(sim.students.map(s => [...s.earnedIn.keys()].filter(k => k.startsWith('ch-')).length)), 1), permanent: round(avg(sim.students.map(s => [...s.earnedIn.keys()].filter(k => !k.startsWith('ch-')).length)), 1) },
    bossWins: Object.fromEntries(SHARES.map(n => [n, sim.wins[n].map(x => round(100 * x / CLASSES))])), worlds: sim.worlds.map(w => w.weeks) }
}
for (const [name, a] of Object.entries(ASSUMED)) { perAssumption[name] = {}; for (const g of grades) { state = seed; const work = quarterWork(g, a); perAssumption[name][g] = summary(g, work, simulate(g, work, 1)) } }
// Badges depend on how many lesson checks are held and how often teachers recognize students, so the middle set also runs with three checks and ten recognitions a week.
const three: Record<string, ReturnType<typeof summary>> = {}; for (const g of grades) { state = seed; const work = quarterWork(g, ASSUMED.middle); three[g] = summary(g, work, simulate(g, work, 3, 10)) }
// Counter-check: classes in which half of the students are of the less active type.
const weak: Record<string, unknown> = {}; for (const g of grades) { state = seed; const work = quarterWork(g, ASSUMED.middle), x = simulate(g, work, 1, 3, { engaged: 3, typical: 7, less: 13 }); weak[g] = Object.fromEntries(SHARES.map(n => [n, x.wins[n].map(v => round(100 * v / CLASSES))])); console.log('weak classes', g, JSON.stringify(weak[g]), 'health left at .7', x.health.map(h => round(avg(h)))) }
Object.assign(results, { seed, studentsPerGrade: CLASSES * 25, weeks: WEEKS.map(w => w.days.length), behavior: BEHAVIOR, assumptions: ASSUMED, perAssumption, moreChecksAndRecognition: three, weakClassBossWins: weak })
writeFileSync(`${OUT}/quarter-simulation.json`, JSON.stringify(results, null, 1))
for (const [name, x] of Object.entries(perAssumption)) for (const g of grades) { const t = x[g]; console.log(name, g, 'available', t.available, '| typical class', t.types.typical.classXp, 'total', t.types.typical.totalXp, '%', t.types.typical.percent, 'strength', t.types.typical.strength, 'level', t.types.typical.level, '| engaged total', t.types.engaged.totalXp, 'top', t.types.engaged.top, 'week', t.types.engaged.topWeek, '| all', t.all.totalXp, 'top', t.all.top, '| goal70', types.map(k => t.types[k].goals[.7]).join('/'), 'by xp', types.map(k => t.types[k].goal70ByXp).join('/'), '| boss', JSON.stringify(t.bossWins), 'badges', JSON.stringify(t.badges)) }
