// What would the PROPOSED quarterly badge chapter give students? FICTIONAL ACTIVITY ONLY. No database, no network, no application code.
// The rules below are a proposal (see SPRINT_1_SPECIFICATION.md); nothing here exists in the game.
//   node docs/next-generation/simulation/chapter-what-if.mjs <out.json> [fixed]     ("fixed" = the first draft without fair targets)
import { readFileSync, writeFileSync } from 'node:fs'
const SIM = JSON.parse(readFileSync(new URL('../data/quarter-simulation-results.json', import.meta.url), 'utf8')).scenarios
const N = 4000, DAYS = [5, 5, 4, 5, 5, 5, 4, 5, 5]
// Same assumptions as quarter-simulation.mjs.
// `late` = handed in Bell Work, but after the cutoff (added assumption). Levels and new collectibles are drawn from the six students of the full simulation (first quarter).
const PROFILES = {
  engaged: { present: .98, onTime: .97, late: .02, answer: 1, correct: .85 },
  average: { present: .95, onTime: .8, late: .12, answer: .97, correct: .6 },
  less: { present: .87, onTime: .45, late: .3, answer: .85, correct: .4 },
  excused: { present: .95, onTime: .8, late: .12, answer: .97, correct: .6, away: [4, 5] },
}
const SCENARIOS = { '8th grade, 3 lesson checks a week': { sim: '8-planned', bell: true, checks: 3 }, '8th grade, 1 lesson check a week': { sim: '8-weekly', bell: true, checks: 1 }, '6th grade, 3 lesson checks a week': { sim: '6-planned', bell: false, checks: 3 } }
let state = 20270105
const rand = () => ((state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296), chance = p => rand() < p
// Fair target: a count goal shrinks with the weeks a student was excused (or not enrolled yet) and with how many lesson checks a week the teacher plans.
const FAIR = process.argv[3] !== 'fixed'
const goal = (s, base, min) => FAIR ? Math.max(min, Math.round(base * s.pace / 3 * s.available / 9)) : base
const BADGES = {
  'first lesson check': s => s.sets >= 1, '5 lesson checks': s => s.sets >= goal(s, 5, 2), '12 lesson checks': s => s.sets >= goal(s, 12, 4),
  '20 correct answers': s => s.correct >= goal(s, 20, 5), '40 correct answers': s => s.correct >= goal(s, 40, 8),
  '1 steady week': s => s.steady >= 1, '3 steady weeks': s => s.steady >= 3, '6 steady weeks': s => s.steady >= (FAIR ? Math.min(6, s.available - 2) : 6),
  '5 new finds': s => s.finds >= 4.99, [FAIR ? 'five levels climbed this quarter' : 'level 10 this quarter']: s => FAIR ? s.level6 : s.level10, 'first class boss': s => s.bosses >= 1, 'all three class bosses': s => s.bosses >= 3,
}
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1]
const result = {}
for (const [name, sc] of Object.entries(SCENARIOS)) for (const [profile, p] of Object.entries(PROFILES)) {
  const totals = [], weeksWithNew = [], got = Object.fromEntries(Object.keys(BADGES).map(k => [k, 0]))
  const real = SIM[sc.sim][profile].quarters['1']
  for (let n = 0; n < N; n++) {
    const k6 = Math.floor(rand() * real.week_level_6_reached.length), l6 = real.week_level_6_reached[k6] ?? 99, l10 = real.week_level_10_reached[k6] ?? 99, gained = real.per_student_collectibles_gained[k6]
    const s = { pace: sc.checks, available: 9 - (p.away?.length ?? 0), sets: 0, correct: 0, steady: 0, finds: 0, level6: false, level10: false, bosses: 0 }, earned = new Set(); let weeks = 0
    for (let w = 1; w <= 9; w++) {
      const away = p.away?.includes(w); let expected = 0, done = 0
      for (let d = 0; d < DAYS[w - 1]; d++) {
        const here = !away && chance(p.present), check = sc.checks === 3 ? [0, 2, 3].includes(d) : d === 2
        // Steady week: work that was due while the student was in class. An absent or excused day is neutral, never a miss.
        if (here && sc.bell) { expected++; if (chance(p.onTime + p.late)) done++ }
        if (here && check) { const a = chance(p.answer); if (!sc.bell) { expected++; if (a) done++ } if (a) { s.sets++; for (let i = 0; i < 3; i++) if (chance(p.correct)) s.correct++ } }
      }
      if (expected >= 2 && expected - done <= 1) s.steady++
      s.finds += gained / 9; if (w >= l6) s.level6 = true; if (w >= l10) s.level10 = true
      if ([3, 6, 9].includes(w)) s.bosses++ // the class wins together, also for an excused student
      const before = earned.size; for (const [k, f] of Object.entries(BADGES)) if (f(s)) earned.add(k)
      if (earned.size > before) weeks++
    }
    totals.push(earned.size); weeksWithNew.push(weeks); for (const k of earned) got[k]++
  }
  ;(result[name] ??= {})[profile] = { median: median(totals), average: +(totals.reduce((a, b) => a + b) / N).toFixed(1), weeksWithANewBadge: +(weeksWithNew.reduce((a, b) => a + b) / N).toFixed(1), shareEarning: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, Math.round(100 * v / N)])) }
}
writeFileSync(process.argv[2] ?? '/dev/stdout', JSON.stringify({ students: N, targets: FAIR ? 'fair' : 'fixed', badges: Object.keys(BADGES).length, result }, null, 1))
