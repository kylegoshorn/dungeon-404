// PROTOTYPE ONLY · puts the prototype markup into the real page frame of a local preview with fictional data and takes
// screenshots in the two emulated iPad orientations. The application's code is not changed.
//   node shots.mjs <base url> <folder with the markup> <output folder> <file with the fictional student's id as "mid">
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const [, , base, from, out, idFile] = process.argv
mkdirSync(out, { recursive: true })
const css = readFileSync(new URL('./proto.css', import.meta.url), 'utf8'), ids = JSON.parse(readFileSync(idFile, 'utf8'))
const browser = await chromium.launch(), report = []
const quiet = async p => { for (let i = 0; i < 8; i++) { const s = p.getByRole('button', { name: /^(Skip|Dismiss|Skip all)/ }).first(); if (await s.isVisible().catch(() => false)) await s.click({ timeout: 1000 }).catch(() => {}); else break; await p.waitForTimeout(150) } }
const measure = () => { const m = document.querySelector('main'), vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
  const rgb = s => (s.match(/[\d.]+/g) ?? []).map(Number), ground = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > .9) return c.slice(0, 3) } return [12, 9, 18] }
  const text = [...m.querySelectorAll('*')].filter(e => vis(e) && !e.matches('.sr') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
  const contrast = text.map(e => { const a = lum(rgb(getComputedStyle(e).color).slice(0, 3)), b = lum(ground(e)); return { t: e.textContent.trim().slice(0, 40), c: Math.round(100 * (Math.max(a, b) + .05) / (Math.min(a, b) + .05)) / 100 } }).sort((a, b) => a.c - b.c)
  return { sideways: document.documentElement.scrollWidth - innerWidth, height: Math.round(m.getBoundingClientRect().height), smallControls: [...m.querySelectorAll('button,a,select,input')].filter(e => vis(e) && e.getBoundingClientRect().height < 44).map(e => `${e.textContent.trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().height)}`),
    clipped: text.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.trim().slice(0, 40)), smallestText: Math.min(...text.map(e => parseFloat(getComputedStyle(e).fontSize))), lowestContrast: contrast.slice(0, 2) } }
for (const [orient, viewport] of [['landscape', { width: 1180, height: 820 }], ['portrait', { width: 820, height: 1180 }]]) {
  const context = async () => { const c = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, reducedMotion: 'reduce' }), p = await c.newPage(); await p.goto(`${base}/`, { waitUntil: 'load' }); return [c, p] }
  const put = async (p, name) => { const html = readFileSync(`${from}/${name}.html`, 'utf8'); await p.addStyleTag({ content: css }); await p.evaluate(h => { const m = document.querySelector('main'); m.innerHTML = h; scrollTo(0, 0) }, html); await p.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {})))); await p.waitForTimeout(400)
    report.push({ name, orient, ...(await p.evaluate(measure)) }); await p.screenshot({ path: `${out}/${name}-${orient}-top.png` }); await p.screenshot({ path: `${out}/${name}-${orient}-full.png`, fullPage: true }) }
  for (const [kind, id, url, names] of [['student', ids.mid, '/crawler/codex?tab=achievement', ['student-8th', 'student-6th', 'adventure-8th', 'adventure-6th', 'report-8th']], ['teacher', null, '/teacher/rewards', ['teacher-off', 'teacher-on', 'teacher-weeks', 'teacher-xp']]]) {
    const [c, p] = await context()
    if (kind === 'teacher') await p.getByRole('button', { name: 'Enter as Teacher' }).click()
    else { await p.locator('details.ld-all summary').click(); await p.getByLabel('Demonstration crawler').selectOption(id); await p.locator('details.ld-all').getByRole('button', { name: 'Enter', exact: true }).click() }
    await p.waitForURL(u => u.pathname.startsWith(kind === 'teacher' ? '/teacher' : '/crawler'))
    for (const n of names) { await p.goto(base + url, { waitUntil: 'load' }); await p.waitForTimeout(500); await quiet(p); if (!p.url().includes(url.split('?')[0])) throw Error(`not signed in: ${p.url()}`); await put(p, n) } await c.close()
  }
}
writeFileSync(`${out}/measured.json`, JSON.stringify(report, null, 1)); for (const r of report) console.log(JSON.stringify(r)); await browser.close()
