// Draws the charts from data/quarter-simulation.json. Fictional students only.
//   node docs/sprint-1-achievements/simulation/charts.mjs
import { createRequire } from 'node:module'
import { readFileSync, rmSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright'), R = new URL('../', import.meta.url).pathname
const D = JSON.parse(readFileSync(R + 'data/quarter-simulation.json', 'utf8')), A = D.perAssumption, GR = [['6th', 'Grade 6'], ['7th', 'Grade 7'], ['8th', 'Grade 8']]
const BLUE = '#257de0', ORANGE = '#f47230', GREEN = '#00b894', VIOLET = '#6a4ce2'
const T = '#191919', M = '#666666', G = '#e6e6e6', f = 'font-family="Inter,DejaVu Sans,Arial,sans-serif"'
const t = (x, y, s, o = {}) => `<text x="${x}" y="${y}" ${f} font-size="${o.z ?? 13}" fill="${o.c ?? M}" font-weight="${o.w ?? 400}" text-anchor="${o.a ?? 'start'}">${s}</text>`
const wrap = (W, H, b) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${b}</svg>`
const bar = (x, y, w, h, c, round = true) => { const r = round ? Math.min(4, w / 2) : 0; return `<path d="M${x},${y} h${w - r} q${r},0 ${r},${r} v${h - 2 * r} q0,${r} ${-r},${r} h${-(w - r)} z" fill="${c}"/>` }
const legend = (items, y = 78) => { let x = 24, b = ''; for (const [n, c] of items) { b += `<rect x="${x}" y="${y}" width="12" height="12" rx="3" fill="${c}"/>` + t(x + 18, y + 11, n); x += 40 + n.length * 7.2 } return b }
const charts = {}
{ // 1. Where a typical student's XP comes from, all four assumed sets
  const sets = [['low', 'Small point values'], ['middle', 'Middle'], ['daily', 'Daily exit tickets in grade 8'], ['high', 'Large point values']], W = 940, L = 116, Rr = 80, Tp = 124, step = 30, gap = 42, H = Tp + sets.length * (3 * step + gap) + 26, x = v => L + v * (W - L - Rr) / 1400
  const S = [['Bell Work or weekly typing', BLUE, k => (k.bySource.bell ?? 0) + (k.bySource.typing ?? 0)], ['Assignments, projects, quizzes, mini-challenges', ORANGE, k => ['assignment', 'project', 'quiz', 'mini-challenge'].reduce((n, z) => n + (k.bySource[z] ?? 0), 0)], ['Exit tickets', GREEN, k => k.bySource.exit ?? 0], ['Bonus and recognition', VIOLET, k => k.bonusXp]]
  let b = t(24, 34, 'XP of a typical student in the January quarter', { z: 18, c: T, w: 600 }) + t(24, 57, 'Simulated with fictional students. XP rules confirmed, point values assumed: four sets, from small to large.') + legend(S)
  for (const v of [0, 200, 400, 600, 800, 1000, 1200, 1400]) b += `<line x1="${x(v)}" x2="${x(v)}" y1="${Tp - 8}" y2="${H - 34}" stroke="${G}"/>` + t(x(v), H - 14, v, { a: 'middle' })
  sets.forEach(([key, name], j) => { const y0 = Tp + j * (3 * step + gap); b += `<rect x="${L}" y="${y0 - 6}" width="${name.length * 7.6 + 10}" height="20" fill="#fff"/>` + t(L, y0 + 8, name, { c: T, w: 600 })
    GR.forEach(([g, n], i) => { const k = A[key][g].types.typical, y = y0 + 18 + i * step; let v = 0; b += t(L - 12, y + 15, n, { a: 'end', c: T }); const parts = S.map(([, c, q]) => [q(k), c]).filter(p => p[0] > 0)
      parts.forEach(([q, c], z) => { const w = x(v + q) - x(v) - (z < parts.length - 1 ? 2 : 0); b += bar(x(v), y, w, 21, c, z === parts.length - 1); v += q }); b += t(x(v) + 8, y + 15, k.totalXp, { c: T, w: 600 }) }) })
  charts['chart-xp-by-source'] = [wrap(W, H, b), W, H] }
{ // 2. Weekly goal: measured in XP or as class work power
  const W = 940, H = 330, L = 116, Rr = 80, Tp = 122, x = v => L + v * (W - L - Rr) / 100, step = 58
  let b = t(24, 34, 'Weeks in which a typical student reaches a 70 percent weekly goal', { z: 18, c: T, w: 600 }) + t(24, 57, 'Simulated, middle point values. An exit ticket below 100 percent brings no XP, but it was not worth nothing.') + legend([['Goal counted in XP', ORANGE], ['Goal counted as class work power (proposal)', BLUE]])
  for (const v of [0, 25, 50, 75, 100]) b += `<line x1="${x(v)}" x2="${x(v)}" y1="${Tp - 8}" y2="${H - 36}" stroke="${G}"/>` + t(x(v), H - 14, v + '%', { a: 'middle' })
  GR.forEach(([g, n], i) => { const k = A.middle[g].types.typical, y = Tp + i * step; b += t(L - 12, y + 26, n, { a: 'end', c: T }); [[k.goal70ByXp, ORANGE], [k.goals['0.7'], BLUE]].forEach(([v, c], z) => { b += bar(x(0), y + z * 21, x(v) - x(0), 19, c) + t(x(v) + 8, y + z * 21 + 14, v + '%', { c: T, w: 600 }) }) })
  charts['chart-weekly-goal'] = [wrap(W, H, b), W, H] }
{ // 3. Levels week by week
  const W = 940, H = 420, L = 54, Rr = 190, Tp = 92, B = 56, x = k => L + (k - 1) * (W - L - Rr) / 9, y = v => H - B - (v - 1) * (H - B - Tp) / 19
  let b = t(24, 34, 'Average level at the end of each week', { z: 18, c: T, w: 600 }) + t(24, 57, 'Simulated, middle point values, average of the three grades. Level 20 is the highest level before Ascension.')
  for (const v of [1, 5, 10, 15, 20]) b += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="${G}"/>` + t(L - 10, y(v) + 4, v, { a: 'end' })
  for (let k = 1; k <= 10; k++) b += t(x(k), H - B + 22, k, { a: 'middle' }); b += t(x(5.5), H - 8, 'Week', { a: 'middle' })
  for (const [p, c, n] of [['engaged', BLUE, 'Highly engaged'], ['typical', ORANGE, 'Typical'], ['less', VIOLET, 'Less active']]) { const q = D.weeks.map((_, i) => GR.reduce((s, [g]) => s + A.middle[g].types[p].levelByWeek[i], 0) / 3); b += `<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${q.map((v, i) => `${x(i + 1)},${y(v)}`).join(' ')}"/><circle cx="${x(10)}" cy="${y(q[9])}" r="4" fill="${c}" stroke="#fff" stroke-width="2"/>` + t(x(10) + 12, y(q[9]) + 5, `${n}, ${q[9].toFixed(1)}`, { c: T, w: 600 }) }
  charts['chart-levels'] = [wrap(W, H, b), W, H] }
const br = await chromium.launch(), p = await br.newPage({ deviceScaleFactor: 2 })
for (const [n, [s, w, h]] of Object.entries(charts)) { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<body style="margin:0">${s}</body>`); await p.screenshot({ path: `${R}images/${n}.png` }) }
await br.close(); rmSync(R + 'images/chart-quarterly-by-week.png', { force: true })
