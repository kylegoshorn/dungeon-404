// Builds docs/art-library.html: a static contact sheet of the artwork in the content library.
//   npm run art:library
import { writeFileSync, mkdirSync } from 'node:fs'
import { libraryRows, type ContentRow } from '../src/lib/content/library.ts'
import { svg, RARITY, INK, PALETTES, type Rarity } from '../src/lib/art/kit.ts'
import { paintedArt } from '../src/lib/art/painted.ts'
import { portraitSvg } from '../src/lib/art/portraits.ts'
import { glyphSvg } from '../src/lib/art/glyphs.ts'
import { companionSvg } from '../src/lib/art/companions.ts'
import { FRAMES, BACKGROUNDS, BOSS_ART, boxSvg, floorSvg, systemFaceSvg, EXPRESSIONS } from '../src/lib/art/scenes.ts'

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const str = (v: unknown, f = '') => (typeof v === 'string' ? v : f)
const rc = (r: string | null) => RARITY[(r ?? 'common') as Rarity]?.color ?? '#9aa3b5'

function art(row: ContentRow): string {
  const path = paintedArt(row.id)
  if (path) return `<img loading="lazy" src="../public${path}" alt=""/>`
  const d = (row.data ?? {}) as Record<string, unknown>
  switch (row.kind) {
    case 'race': return svg(`<rect width="120" height="120" rx="18" fill="#241d33"/>${portraitSvg(str(d.art, 'human'), '#8b5cf6')}`, '0 0 120 120')
    case 'class': return svg(`<path d="M32 2 L60 17 V47 L32 62 L4 47 V17 Z" fill="#1d1730" stroke="${INK}" stroke-width="3.5"/><g transform="translate(14 14) scale(.5625)">${glyphSvg(str(d.glyph, 'sparkle'), str(d.color, '#8b5cf6'), '#ffd23f')}</g>`, '0 0 64 64')
    case 'companion': return svg(companionSvg(str(d.art)), '0 0 64 64')
    case 'frame': return svg(`<rect x="10" y="10" width="120" height="120" rx="22" fill="#241d33"/>` + (FRAMES[str(d.art)] ?? FRAMES['standard-issue'])('#5ee06b'), '0 0 140 140')
    case 'background': return svg((BACKGROUNDS[str(d.art)] ?? BACKGROUNDS['holding-cell'])(), '0 0 120 120')
    case 'boss': return svg((BOSS_ART[str(d.art)] ?? BOSS_ART['bug-king'])(), '0 0 200 200')
    case 'box': return svg(boxSvg(str(d.color, '#9aa3b5'), esc(str(d.label, 'BOX')), Number(d.tier) || 1), '0 0 100 100')
    case 'floor': return svg(floorSvg({ wall: str(d.wall, '#3a4a6a'), glow: str(d.glow, '#3fa7ff'), props: (d.props as string[]) ?? [], number: Number(d.number) || 1 }), '0 0 240 120')
    case 'title': return svg(glyphSvg('certificate', rc(row.rarity), '#ffd23f'), '0 0 64 64')
    case 'color': return svg(`<circle cx="32" cy="32" r="24" fill="${str(d.hex, '#8b5cf6')}" stroke="${INK}" stroke-width="3.5"/>`, '0 0 64 64')
    case 'achievement': return svg(`<circle cx="32" cy="32" r="29" fill="#1d1730" stroke="${INK}" stroke-width="3.5"/><circle cx="32" cy="32" r="25" fill="none" stroke="${rc(row.rarity)}" stroke-width="3"/><g transform="translate(13 13) scale(.6)">${glyphSvg(str(d.glyph, 'star'), str(d.color, '#ffd23f'), '#fff')}</g>`, '0 0 64 64')
    default: return svg(glyphSvg(str(d.glyph, 'sparkle'), str(d.color, '#8b5cf6'), '#ffd23f'), '0 0 64 64')
  }
}

const rows = libraryRows()
const kinds = [...new Set(rows.map(r => r.kind))]
const sections = kinds.map(kind => {
  const list = rows.filter(r => r.kind === kind)
  const wide = kind === 'floor' || kind === 'ad' || kind === 'department'
  return `<section><h2>${esc(kind)} <small>${list.length}</small></h2><div class="grid${wide ? ' wide' : ''}">${list.map(r =>
    `<figure><div class="a" style="--rc:${rc(r.rarity)}">${art(r)}</div><figcaption><b>${esc(r.name)}</b><span>${esc(r.rarity ?? '')} ${esc(r.slot ?? '')}</span><code>${esc(r.id)}</code></figcaption></figure>`).join('')}</div></section>`
})
const faces = `<section><h2>H.A.L.L. Monitor expressions <small>${EXPRESSIONS.length}</small></h2><div class="grid">${EXPRESSIONS.map(e => `<figure><div class="a">${svg(systemFaceSvg(e), '0 0 160 140')}</div><figcaption><b>${e}</b></figcaption></figure>`).join('')}</div></section>`
const palette = `<section><h2>Avatar palette <small>${Object.keys(PALETTES).length}</small></h2><div class="grid">${Object.entries(PALETTES).map(([k, p]) => `<figure><div class="a">${svg(`<rect width="120" height="120" rx="18" fill="#241d33"/>${portraitSvg('human', p.hex)}`, '0 0 120 120')}</div><figcaption><b>${esc(p.name)}</b><code>${k} ${p.hex}</code></figcaption></figure>`).join('')}</div></section>`

const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dungeon 404 — Art Library</title><meta name="claude:search" content="A contact sheet of the original illustrations in the Dungeon 404 classroom game: race portraits, class emblems, items, companions, frames, backgrounds, loot boxes, floors, bosses and announcer faces. Dark sticker-sheet grid grouped by category, each tile showing name, rarity and id. A sprite sheet or asset gallery for a gamified classroom.">
<style>body{margin:0;padding:24px;background:#140f1d;color:#efeaf7;font:14px/1.4 system-ui,sans-serif}h1{margin:0 0 4px}h2{text-transform:capitalize;border-bottom:3px solid #ff8a1f;padding-bottom:4px;margin-top:36px}h2 small{color:#a99fc0;font-weight:400}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}.grid.wide{grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}
figure{margin:0;background:#1f182c;border:1px solid #352b48;border-radius:12px;padding:8px}.a{border-radius:10px;box-shadow:inset 0 0 0 2px var(--rc,#352b48);padding:6px;line-height:0}.a img,.a svg{width:100%;height:auto;display:block}
figcaption{display:grid;gap:2px;margin-top:6px}figcaption span{color:#a99fc0;font-size:12px;text-transform:capitalize}code{font-size:10px;color:#7d7396;word-break:break-all}</style></head>
<body><h1>Dungeon 404 — Art Library</h1><p>Painted species, class badges and floor scenes are bundled in <code>public/art/crawl</code>. The vector kit supplies equipment, frames, backgrounds and alternate artwork. ${rows.length} content entries. Generated by <code>npm run art:library</code>.</p>
${faces}${palette}${sections.join('')}</body></html>`

mkdirSync(new URL('../docs/', import.meta.url), { recursive: true })
writeFileSync(new URL('../docs/art-library.html', import.meta.url), html)
console.log(`Wrote docs/art-library.html (${rows.length} entries, ${Math.round(html.length / 1024)} KB)`)
