// Condenses the simulation runs into data/three-grade-results.json and draws the two charts. Fictional students only.
//   node docs/sprint-1-achievements/simulation/charts.mjs <folder with s1-*.json>
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright'), R = new URL('../', import.meta.url).pathname, from = process.argv[2]
const avg = a => a.reduce((x, y) => x + y, 0) / a.length, r1 = n => Math.round(n * 10) / 10
const RUNS = ['6-planned', '7-planned', '8-planned', '6-weekly', '8-weekly', '6-typing', '6-check'], out = {}
for (const k of RUNS) {
  const d = JSON.parse(readFileSync(`${from}/s1-${k}.json`, 'utf8')); out[k] = { scenario: d.settings, seed: d.seed, classDaysPerWeek: d.days, dailyRunMilliseconds: d.dailyRunMs, students: {} }
  for (const p of ['engaged', 'average', 'less', 'excused', 'late']) {
    const g = d.people.filter(x => x.profile === p), last = g.map(x => x.weeks.at(-1)), src = {}
    for (const x of g) for (const [s, n] of Object.entries(x.xpBy)) src[s] = (src[s] ?? 0) + n / g.length
    const q = b => b.startsWith('ch-'), sprint = b => b.startsWith('ach-bell-') && b !== 'ach-bell-work-speedrun' || ['ach-tutorial-wasnt-optional', 'ach-great-question', 'ach-helpful-crawler', 'ach-focused-like-a-laser', 'ach-keyboard-gladiator', 'ach-home-row-hero', 'ach-mini-challenge-master'].includes(b)
    out[k].students[p] = { count: g.length, xp: Math.round(avg(last.map(x => x.xp))), level: r1(avg(last.map(x => x.level))), boxes: r1(avg(last.map(x => x.boxes))), collectibles: r1(avg(last.map(x => x.items))),
      quarterly: r1(avg(last.map(x => x.badges.filter(q).length))), quarterlyLowest: Math.min(...last.map(x => x.badges.filter(q).length)), newlyAutomatic: r1(avg(last.map(x => x.badges.filter(sprint).length))), otherAutomatic: r1(avg(last.map(x => x.badges.filter(b => !q(b) && !sprint(b)).length))),
      xpBySource: Object.fromEntries(Object.entries(src).map(([s, n]) => [s, Math.round(n)])), levelByWeek: Array.from({ length: 9 }, (_, w) => r1(avg(g.filter(x => x.weeks.some(z => z.week === w + 1)).map(x => x.weeks.find(z => z.week === w + 1).level).concat(g.some(x => x.weeks.some(z => z.week === w + 1)) ? [] : [0])))),
      quarterlyByWeek: Array.from({ length: 9 }, (_, w) => { const a = g.map(x => x.weeks.find(z => z.week === w + 1)).filter(Boolean); return a.length ? r1(avg(a.map(z => z.badges.filter(q).length))) : null }) }
  }
}
writeFileSync(R + 'data/three-grade-results.json', JSON.stringify(out, null, 1) + '\n')

const T = '#191919', M = '#666666', G = '#e6e6e6', f = 'font-family="Inter,DejaVu Sans,Arial,sans-serif"'
const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" ${f} font-size="${o.z ?? 13}" fill="${o.c ?? M}" font-weight="${o.w ?? 400}" text-anchor="${o.a ?? 'start'}">${s}</text>`
const wrap = (W, H, b) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${b}</svg>`
let xp, badges
{ // 1. Where the XP of an average student comes from
  const W = 900, H = 440, L = 232, Rr = 70, Tp = 118, step = 58, x = v => L + v * (W - L - Rr) / 900
  const S = [['Lesson checks', '#257de0', s => (s.checkpoint ?? 0) + (s.reflection ?? 0)], ['Keycards', '#f47230', s => s.keycard ?? 0], ['Quick XP from the teacher', '#00b894', s => s.teacher ?? 0], ['Bell Work, or what stands in for it', '#6a4ce2', s => (s.bell ?? 0) + (s.typing ?? 0) + (s.checkBonus ?? 0)]]
  let b = t(24, 34, 'XP of an average student in one quarter', { z: 18, c: T, w: 600 }) + t(24, 57, 'Simulated with fictional students (average of six), three lesson checks a week'), lx = 24
  for (const [n, c] of S) { b += `<rect x="${lx}" y="76" width="12" height="12" rx="3" fill="${c}"/>` + t(lx + 18, 87, n); lx += 40 + n.length * 7.1 }
  for (const v of [0, 200, 400, 600, 800]) b += `<line x1="${x(v)}" x2="${x(v)}" y1="${Tp - 8}" y2="${Tp + 5 * step - 14}" stroke="${G}"/>` + t(x(v), Tp + 5 * step + 6, v, { a: 'middle' })
  ;[['8-planned', 'Grade 8', ''], ['7-planned', 'Grade 7', ''], ['6-planned', 'Grade 6 today', ''], ['6-typing', 'Grade 6, option B', 'typing XP once a week'], ['6-check', 'Grade 6, option C', 'new rule, not approved']].forEach(([k, n, sub], i) => {
    const s = out[k].students.average, y = Tp + i * step; let v = 0
    b += t(L - 14, y + (sub ? 11 : 17), n, { a: 'end', c: T, w: 600 }) + (sub ? t(L - 14, y + 27, sub, { a: 'end', z: 12 }) : '')
    const parts = S.map(([, c, g]) => [g(s.xpBySource), c]).filter(p => p[0] > 0)
    parts.forEach(([n, c], j) => { const a = x(v), w = x(v + n) - a - (j < parts.length - 1 ? 2 : 0), r = j === parts.length - 1 ? 4 : 0; b += `<path d="M${a},${y} h${w - r} ${r ? `q${r},0 ${r},${r} v${24 - 2 * r} q0,${r} ${-r},${r}` : 'v24'} h${-(w - r)} z" fill="${c}"/>`; v += n })
    b += t(x(v) + 9, y + 17, s.xp, { c: T, w: 600 }) })
  xp = wrap(W, H, b) }
{ // 2. How the twelve quarterly badges spread over the quarter
  const W = 900, H = 450, L = 54, Rr = 250, Tp = 92, B = 54, x = k => L + (k - 1) * (W - L - Rr) / 8, y = v => H - B - v * (H - B - Tp) / 12
  let b = t(24, 34, 'Quarterly achievements earned by the end of each week', { z: 18, c: T, w: 600 }) + t(24, 57, 'Simulated, grade 6, three lesson checks a week. Grades 7 and 8 differ by less than one badge at the end.')
  for (const v of [0, 3, 6, 9, 12]) b += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="${G}"/>` + t(L - 10, y(v) + 4, v, { a: 'end' })
  for (let k = 1; k <= 9; k++) b += t(x(k), H - B + 22, k, { a: 'middle' }); b += t(x(5), H - 10, 'Week', { a: 'middle' })
  const P = [['engaged', '#257de0', 'Highly engaged', -9], ['average', '#f47230', 'Average', 11], ['less', '#6a4ce2', 'Less active', 14]]
  for (const [p, c, n, dy] of P) { const q = out['6-planned'].students[p].quarterlyByWeek; b += `<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${q.map((v, i) => `${x(i + 1)},${y(v)}`).join(' ')}"/><circle cx="${x(9)}" cy="${y(q[8])}" r="5" fill="${c}" stroke="#fff" stroke-width="2"/>` + t(x(9) + 14, y(q[8]) + 4 + dy, `<tspan font-weight="600" fill="${T}">${q[8]}</tspan>  <tspan fill="${c}">●</tspan> ${n}`) }
  badges = wrap(W, H, b) }
const br = await chromium.launch(), p = await br.newPage({ deviceScaleFactor: 2 })
for (const [n, s, h] of [['chart-xp-by-source', xp, 440], ['chart-quarterly-by-week', badges, 450]]) { await p.setViewportSize({ width: 900, height: h }); await p.setContent(`<body style="margin:0">${s}</body>`); await p.screenshot({ path: `${R}images/${n}.png` }) }
await br.close()
for (const [k, v] of Object.entries(out)) console.log(k, Object.entries(v.students).map(([p, s]) => `${p} ${s.xp}/${s.level}/${s.boxes}/${s.quarterly}(${s.quarterlyLowest})/${s.newlyAutomatic}`).join('  '))
