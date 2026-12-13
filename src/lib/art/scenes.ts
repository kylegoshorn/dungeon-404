// Frames, backgrounds, loot crates, floors, bosses and the System's face.
import { S, S2, INK, tone } from './kit.ts'
import { GLYPHS } from './glyphs.ts'

// ---------- Profile frames (drawn on a 140×140 canvas around a 120×120 portrait at 10,10) ----------
const ring = (stroke: string, w: number, extra = '') => `<rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="${INK}" stroke-width="${w + 4}"/><rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="${stroke}" stroke-width="${w}" ${extra}/>`
const corners = (fill: string) => [[10, 10], [130, 10], [10, 130], [130, 130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${fill}" ${S2}/>`).join('')

export const FRAMES: Record<string, (a: string) => string> = {
  'standard-issue': () => ring('#4a4458', 6),
  'hazard-tape': () => ring('#ffcc33', 8) + `<rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="${INK}" stroke-width="8" stroke-dasharray="10 10"/>`,
  'chrome-bolts': () => ring('#aab4c8', 8) + corners('#d9dfea'),
  'circuit-trace': a => ring('#123a3a', 8) + `<rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="${a}" stroke-width="2.5" stroke-dasharray="18 6 2 6"/>` + corners(a),
  'slime-drip': () => ring('#5ee06b', 8) + `<path d="M30 134 q4 10 8 0 M70 134 q5 14 10 0 M104 134 q3 8 6 0" fill="#5ee06b" ${S2}/>`,
  'pixel-border': a => ring(a, 8, 'stroke-dasharray="6 3"'),
  'neon-portal': () => `<rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="#b46bff" stroke-width="12" opacity=".35"/>` + ring('#d8b8ff', 5),
  'cardboard-certified': () => ring('#c99a62', 10) + `<text x="70" y="137" text-anchor="middle" font-size="9" font-family="monospace" font-weight="700" fill="${INK}">FRAGILE</text>`,
  'bureaucratic-stamps': () => ring('#e8e2d0', 9) + `<circle cx="120" cy="20" r="14" fill="none" stroke="#ef3e4a" stroke-width="3"/><text x="120" y="23" text-anchor="middle" font-size="7" font-weight="900" font-family="monospace" fill="#ef3e4a">OK?</text>`,
  'gold-filigree': () => ring('#f2b134', 9) + corners('#ffe08a') + `<path d="M50 6 q20 -8 40 0 M50 134 q20 8 40 0" fill="none" stroke="#f2b134" stroke-width="4"/>`,
  'starfield': () => ring('#1c1a4a', 9) + [[24, 8], [70, 6], [116, 10], [134, 60], [130, 112], [70, 134], [8, 90]].map(([x, y]) => `<path d="M${x} ${y - 5} l2 3 l3 2 l-3 2 l-2 3 l-2 -3 l-3 -2 l3 -2 Z" fill="#ffd23f"/>`).join(''),
  'loading-bar': () => ring('#2a2338', 8) + `<rect x="30" y="1" width="80" height="10" rx="5" fill="#151a2e" ${S2}/><rect x="32" y="3" width="47" height="6" rx="3" fill="#5ee06b"/>`,
  'game-show-lights': () => ring('#ef3e4a', 9) + Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return `<circle cx="${70 + Math.cos(t) * 64}" cy="${70 + Math.sin(t) * 64}" r="3.5" fill="${i % 2 ? '#ffd23f' : '#fff'}"/>` }).join(''),
  'executive-mahogany': () => ring('#6b3a22', 11) + `<rect x="50" y="128" width="40" height="11" rx="2" fill="#f2b134" ${S2}/><text x="70" y="136" text-anchor="middle" font-size="7" font-family="monospace" font-weight="700" fill="${INK}">EXEC</text>`,
  'mythic-prism': () => `<defs><linearGradient id="mp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4f8b"/><stop offset=".33" stop-color="#ffd23f"/><stop offset=".66" stop-color="#3fa7ff"/><stop offset="1" stop-color="#b46bff"/></linearGradient></defs>` + ring('url(#mp)', 10) + corners('#fff'),
}

// ---------- Backgrounds (120×120, behind portrait) ----------
const grad = (id: string, a: string, b: string) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="120" height="120" fill="url(#${id})"/>`

export const BACKGROUNDS: Record<string, () => string> = {
  'holding-cell': () => grad('bg1', '#2b2640', '#17131f') + `<path d="M0 90 H120" stroke="#3a3350" stroke-width="2"/>` + [20, 44, 68, 92].map(x => `<rect x="${x}" y="0" width="6" height="90" fill="#3a3350"/>`).join(''),
  'server-room': () => grad('bg2', '#0f2030', '#081018') + [10, 50, 90].map(x => `<rect x="${x}" y="10" width="26" height="100" rx="3" fill="#152a3e" stroke="#20405a" stroke-width="2"/>` + [20, 34, 48, 62, 76].map(y => `<circle cx="${x + 6}" cy="${y}" r="2" fill="${y % 28 ? '#5ee06b' : '#3fa7ff'}"/><rect x="${x + 11}" y="${y - 1.5}" width="11" height="3" fill="#20405a"/>`).join('')).join(''),
  'portal-chamber': () => grad('bg3', '#2a1050', '#10061f') + `<ellipse cx="60" cy="56" rx="40" ry="50" fill="none" stroke="#b46bff" stroke-width="6" opacity=".7"/><ellipse cx="60" cy="56" rx="28" ry="38" fill="#b46bff" opacity=".2"/>`,
  'hazard-zone': () => grad('bg4', '#3a2a10', '#1f1608') + `<g opacity=".5">${Array.from({ length: 10 }, (_, i) => `<path d="M${i * 16 - 20} 120 L${i * 16} 100 L${i * 16 + 8} 100 L${i * 16 - 12} 120 Z" fill="#ffcc33"/>`).join('')}</g><circle cx="96" cy="22" r="10" fill="#ff8a1f" opacity=".6"/>`,
  'cafeteria-of-doom': () => grad('bg5', '#2c3a2a', '#151c14') + `<g opacity=".35">${[0, 1, 2, 3, 4, 5].map(r => [0, 1, 2, 3, 4, 5].map(c => (r + c) % 2 ? '' : `<rect x="${c * 20}" y="${70 + r * 10}" width="20" height="10" fill="#e8e2d0"/>`).join('')).join('')}</g><rect x="10" y="20" width="44" height="26" rx="3" fill="#1d2a1c" stroke="#5a7a50" stroke-width="2"/><text x="32" y="36" text-anchor="middle" font-size="7" font-family="monospace" fill="#ffd23f">MYSTERY</text>`,
  'loading-screen': () => grad('bg6', '#14141e', '#06060a') + `<rect x="20" y="96" width="80" height="8" rx="4" fill="#2a2a3a"/><rect x="20" y="96" width="38" height="8" rx="4" fill="#3fa7ff"/><text x="60" y="88" text-anchor="middle" font-size="7" font-family="monospace" fill="#9aa3b5">PLEASE WAIT…</text>`,
  'deep-space': () => grad('bg7', '#090b26', '#02020a') + Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 47) % 120}" cy="${(i * 29) % 120}" r="${(i % 3) * 0.6 + 0.6}" fill="#fff" opacity="${0.4 + (i % 4) * 0.15}"/>`).join('') + `<circle cx="98" cy="24" r="12" fill="#ff8a1f" opacity=".8"/>`,
  'corporate-office': () => grad('bg8', '#2d3346', '#181b26') + `<rect x="8" y="14" width="40" height="30" fill="#3d4660" stroke="#58627e" stroke-width="2"/><path d="M14 38 L24 28 L32 34 L42 20" stroke="#5ee06b" stroke-width="2.5" fill="none"/><rect x="72" y="10" width="38" height="14" fill="#58627e"/><text x="91" y="20" text-anchor="middle" font-size="6" font-family="monospace" fill="#fff">SYNERGY</text>`,
  'slime-pit': () => grad('bg9', '#103018', '#06150a') + `<path d="M0 92 Q20 84 40 92 T80 92 T120 92 V120 H0 Z" fill="#5ee06b" opacity=".55"/><circle cx="26" cy="100" r="4" fill="#9cf5c3" opacity=".6"/><circle cx="90" cy="104" r="3" fill="#9cf5c3" opacity=".6"/>`,
  'forbidden-library': () => grad('bg10', '#3a2418', '#1a0f0a') + [0, 1, 2, 3].map(r => Array.from({ length: 12 }, (_, i) => `<rect x="${i * 10 + 1}" y="${r * 28 + 6}" width="8" height="22" fill="${['#b46bff', '#3fa7ff', '#ef3e4a', '#ffb020', '#4fd18b'][(i + r) % 5]}" opacity=".55"/>`).join('') + `<rect x="0" y="${r * 28 + 28}" width="120" height="3" fill="#6b3a22"/>`).join(''),
  'game-show-stage': () => grad('bg11', '#3a0f2a', '#160512') + `<path d="M0 0 L30 120 H0 Z M120 0 L90 120 H120 Z" fill="#ffd23f" opacity=".12"/>` + Array.from({ length: 9 }, (_, i) => `<circle cx="${i * 15}" cy="8" r="3" fill="${i % 2 ? '#ffd23f' : '#fff'}"/>`).join(''),
  'blueprint': () => `<rect width="120" height="120" fill="#123a7a"/>` + Array.from({ length: 12 }, (_, i) => `<path d="M${i * 10} 0 V120 M0 ${i * 10} H120" stroke="#3f6fb8" stroke-width=".7"/>`).join('') + `<circle cx="84" cy="30" r="14" fill="none" stroke="#bfe6ff" stroke-width="1.5" stroke-dasharray="3 2"/>`,
}

// ---------- Loot crates (100×100) ----------
export function boxSvg(color: string, label: string, tier: number) {
  const dark = tone(color, -0.35)
  return `<ellipse cx="50" cy="92" rx="36" ry="5" fill="#000" opacity=".35"/>` +
    `<path d="M12 38 L50 24 L88 38 L88 80 L50 94 L12 80 Z" fill="${color}" ${S}/>` +
    `<path d="M12 38 L50 52 L88 38 M50 52 V94" fill="none" ${S}/>` +
    `<path d="M12 38 L50 24 L88 38 L50 52 Z" fill="${tone(color, 0.25)}" ${S2}/>` +
    `<path d="M16 54 L46 65 M16 62 L46 73" stroke="${dark}" stroke-width="3"/>` +
    `<rect x="56" y="58" width="26" height="16" rx="2" fill="#f5f2e8" ${S2} transform="skewY(-20) translate(0 22)"/>` +
    `<text x="69" y="91" text-anchor="middle" font-size="7" font-family="monospace" font-weight="900" fill="${INK}" transform="skewY(-20)">${label}</text>` +
    Array.from({ length: tier }, (_, i) => `<path d="M${24 + i * 8} 13 l2 -4 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 Z" fill="#ffd23f" ${S2}/>`).join('')
}

// ---------- Floors (240×120 environment scenes) ----------
export function floorSvg(f: { wall: string; glow: string; props: string[]; number: number }) {
  const props = f.props.map((g, i) => `<g transform="translate(${30 + i * 64} ${58 + (i % 2) * 8}) scale(.7)">${(GLYPHS[g] ?? GLYPHS.sparkle)(f.glow, '#ffd23f')}</g>`).join('')
  return `<defs><linearGradient id="fw${f.number}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tone(f.wall, 0.15)}"/><stop offset="1" stop-color="${tone(f.wall, -0.55)}"/></linearGradient></defs>` +
    `<rect width="240" height="120" fill="url(#fw${f.number})"/>` +
    `<path d="M0 84 H240 V120 H0 Z" fill="${tone(f.wall, -0.65)}"/>` +
    Array.from({ length: 9 }, (_, i) => `<path d="M${120 + (i - 4) * 14} 84 L${120 + (i - 4) * 60} 120" stroke="${tone(f.wall, -0.3)}" stroke-width="1.5"/>`).join('') +
    `<path d="M0 18 H240" stroke="${tone(f.wall, -0.4)}" stroke-width="8"/><path d="M0 26 H240" stroke="${tone(f.wall, -0.45)}" stroke-width="4"/>` +
    `<ellipse cx="120" cy="58" rx="24" ry="30" fill="#0a0612" ${S}/><ellipse cx="120" cy="58" rx="16" ry="22" fill="${f.glow}" opacity=".45"/>` +
    `<path d="M0 84 l12 -6 l12 6 l12 -6 l12 6" fill="none" stroke="#ffcc33" stroke-width="3" opacity=".7"/>` +
    props +
    `<text x="14" y="16" font-size="10" font-family="monospace" font-weight="900" fill="${f.glow}">B${f.number}</text>`
}

// ---------- Bosses (200×200) ----------
const bossBase = (c: string) => `<ellipse cx="100" cy="186" rx="70" ry="9" fill="#000" opacity=".35"/><circle cx="100" cy="96" r="88" fill="${c}" opacity=".12"/>`
const bigEyes = (x1: number, x2: number, y: number, r: number, angry = true) => `<circle cx="${x1}" cy="${y}" r="${r}" fill="#fff" ${S}/><circle cx="${x2}" cy="${y}" r="${r}" fill="#fff" ${S}/><circle cx="${x1 + 2}" cy="${y + 2}" r="${r / 2}" fill="${INK}"/><circle cx="${x2 - 2}" cy="${y + 2}" r="${r / 2}" fill="${INK}"/>` + (angry ? `<path d="M${x1 - r} ${y - r - 4} L${x1 + r} ${y - r + 4} M${x2 + r} ${y - r - 4} L${x2 - r} ${y - r + 4}" ${S}/>` : '')

export const BOSS_ART: Record<string, () => string> = {
  'unskippable-cutscene': () => bossBase('#3fa7ff') + `<rect x="30" y="40" width="140" height="100" rx="14" fill="#2a2338" ${S}/><rect x="42" y="52" width="116" height="70" rx="6" fill="#3fa7ff"/>` + bigEyes(80, 120, 82, 12) + `<path d="M84 106 Q100 98 116 106" fill="none" ${S}/><rect x="60" y="150" width="80" height="22" rx="6" fill="#9aa3b5" ${S}/><text x="100" y="165" text-anchor="middle" font-size="11" font-family="monospace" font-weight="900" fill="${INK}">SKIP (99)</text><path d="M70 140 L60 176 M130 140 L140 176" ${S}/>`,
  'password-gremlin': () => bossBase('#5ee06b') + `<path d="M40 150 Q30 80 70 60 L60 24 L88 52 Q100 48 112 52 L140 24 L130 60 Q170 80 160 150 Z" fill="#7cc94a" ${S}/>` + bigEyes(82, 118, 96, 13) + `<path d="M76 128 Q100 146 124 128 Z" fill="#5a1a2e" ${S}/><path d="M84 130 l4 8 l4 -7 l4 8 l4 -8 l4 8 l4 -8" fill="#fff" ${S2}/><rect x="120" y="138" width="54" height="22" rx="4" fill="#fff" ${S}/><text x="147" y="153" text-anchor="middle" font-size="11" font-family="monospace" font-weight="900" fill="${INK}">*****</text>`,
  'conditional-committee': () => bossBase('#ffb020') + `<rect x="20" y="120" width="160" height="50" rx="4" fill="#6b3a22" ${S}/>` + [50, 100, 150].map((x, i) => `<circle cx="${x}" cy="88" r="24" fill="${['#f0573f', '#8d8a9c', '#53b86a'][i]}" ${S}/><circle cx="${x - 8}" cy="84" r="4" fill="${INK}"/><circle cx="${x + 8}" cy="84" r="4" fill="${INK}"/><path d="M${x - 8} 98 h16" ${S2}/><rect x="${x - 22}" y="126" width="44" height="20" rx="3" fill="#f5f2e8" ${S2}/><text x="${x}" y="140" text-anchor="middle" font-size="11" font-family="monospace" font-weight="900" fill="${INK}">${['IF', 'ELSE', 'ELIF?'][i]}</text>`).join('') + `<path d="M150 60 q8 -14 0 -22" ${S} fill="none"/>`,
  'missing-semicolon': () => bossBase('#b46bff') + `<circle cx="100" cy="56" r="30" fill="#b46bff" ${S}/><path d="M70 110 Q70 88 100 88 Q130 88 130 110 Q130 156 80 180 Q94 156 86 146 Q70 138 70 110 Z" fill="#b46bff" ${S}/>` + bigEyes(90, 112, 54, 9) + `<circle cx="112" cy="54" r="13" fill="none" stroke="#ffd23f" stroke-width="3"/><path d="M125 58 l12 30" stroke="#ffd23f" stroke-width="2"/><path d="M90 116 q10 8 20 0" fill="none" ${S}/>`,
  'infinite-loop': () => bossBase('#ff8a1f') + `<path d="M40 100 C40 50 90 50 100 100 C110 150 160 150 160 100 C160 50 110 50 100 100 C90 150 40 150 40 100 Z" fill="none" stroke="${INK}" stroke-width="26"/><path d="M40 100 C40 50 90 50 100 100 C110 150 160 150 160 100 C160 50 110 50 100 100 C90 150 40 150 40 100 Z" fill="none" stroke="#ff8a1f" stroke-width="18"/>` + bigEyes(66, 134, 100, 11) + `<rect x="74" y="156" width="52" height="18" rx="4" fill="#2a2338" ${S2}/><text x="100" y="169" text-anchor="middle" font-size="10" font-family="monospace" fill="#5ee06b">while(1)</text>`,
  'buffering-beast': () => bossBase('#3fa7ff') + `<rect x="24" y="30" width="152" height="120" rx="16" fill="#1d1730" ${S}/><circle cx="100" cy="90" r="40" fill="none" stroke="#2a3a5a" stroke-width="12"/><path d="M100 50 A40 40 0 0 1 140 90" fill="none" stroke="#3fa7ff" stroke-width="12" stroke-linecap="round"/>` + bigEyes(82, 118, 84, 8) + `<path d="M86 104 Q100 112 114 104" fill="none" stroke="#fff" stroke-width="3"/><path d="M40 150 L30 178 M160 150 L170 178 M70 150 L66 180 M130 150 L134 180" ${S}/><text x="100" y="142" text-anchor="middle" font-size="10" font-family="monospace" fill="#9aa3b5">99% (forever)</text>`,
  'bug-king': () => bossBase('#ef3e4a') + `<g transform="translate(20 22) scale(2.5)">${GLYPHS.bug('#ef3e4a', '#ffd23f')}</g><g transform="translate(66 -8) scale(1.05)">${GLYPHS.crown('#ffd23f', '#3fa7ff')}</g>`,
  'recursion-hydra': () => bossBase('#22c7b8') + `<path d="M60 180 Q60 120 100 110 Q140 120 140 180 Z" fill="#22c7b8" ${S}/>` + [[100, 66, 24], [52, 84, 18], [148, 84, 18], [34, 46, 11], [166, 46, 11], [70, 36, 8], [130, 36, 8]].map(([x, y, r]) => `<path d="M100 120 Q${(x + 100) / 2} ${y + 30} ${x} ${y}" fill="none" stroke="${INK}" stroke-width="${r / 1.6 + 4}"/><path d="M100 120 Q${(x + 100) / 2} ${y + 30} ${x} ${y}" fill="none" stroke="#22c7b8" stroke-width="${r / 1.6}"/><circle cx="${x}" cy="${y}" r="${r}" fill="#22c7b8" ${S}/><circle cx="${x - r / 3}" cy="${y - 2}" r="${r / 5}" fill="${INK}"/><circle cx="${x + r / 3}" cy="${y - 2}" r="${r / 5}" fill="${INK}"/>`).join(''),
  'final-compiler': () => bossBase('#ffd23f') + `<rect x="36" y="50" width="128" height="110" rx="12" fill="#b8c1d4" ${S}/><rect x="50" y="64" width="100" height="56" rx="6" fill="#0e1830" ${S2}/>` + `<path d="M40 52 Q30 20 60 22 Q70 6 100 12 Q130 6 140 22 Q170 20 160 52 Q150 40 140 50 Q130 36 120 48 Q110 34 100 46 Q90 34 80 48 Q70 36 60 50 Q50 40 40 52 Z" fill="#f5f2e8" ${S}/>` + `<rect x="68" y="80" width="18" height="10" fill="#ffd23f"/><rect x="114" y="80" width="18" height="10" fill="#ffd23f"/><path d="M80 104 h40" stroke="#ffd23f" stroke-width="4"/><rect x="60" y="132" width="80" height="16" rx="3" fill="#2a2338"/><text x="100" y="144" text-anchor="middle" font-size="10" font-family="monospace" fill="#5ee06b">0 ERRORS?</text><g transform="translate(150 120) scale(.8)">${GLYPHS.gavel('#6b3a22', '#ffd23f')}</g>`,
}

// ---------- The System: H.A.L.L. Monitor's face (160×140) ----------
export const EXPRESSIONS = ['smug', 'excited', 'confused', 'alarmed', 'proud', 'glitch', 'sleepy', 'suspicious'] as const
export type Expression = typeof EXPRESSIONS[number]

export function systemFaceSvg(expr: string, accent = '#5ee06b') {
  const face: Record<string, string> = {
    smug: `<path d="M48 54 h18 M94 54 h18" stroke="${accent}" stroke-width="6" stroke-linecap="round"/><path d="M58 84 Q84 96 104 80" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`,
    excited: `<path d="M46 60 l10 -12 l10 12 M94 60 l10 -12 l10 12" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M56 78 Q80 106 104 78 Z" fill="${accent}"/>`,
    confused: `<circle cx="58" cy="56" r="7" fill="${accent}"/><path d="M94 50 l16 8" stroke="${accent}" stroke-width="6" stroke-linecap="round"/><path d="M60 88 q8 -8 16 0 t16 0 t16 0" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><text x="122" y="44" font-size="22" font-family="monospace" font-weight="900" fill="${accent}">?</text>`,
    alarmed: `<circle cx="58" cy="56" r="10" fill="none" stroke="${accent}" stroke-width="5"/><circle cx="102" cy="56" r="10" fill="none" stroke="${accent}" stroke-width="5"/><ellipse cx="80" cy="88" rx="10" ry="12" fill="${accent}"/>`,
    proud: `<path d="M46 58 Q56 48 66 58 M94 58 Q104 48 114 58" fill="none" stroke="${accent}" stroke-width="6" stroke-linecap="round"/><path d="M58 80 Q80 98 102 80" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><path d="M40 72 h8 M112 72 h8" stroke="#ff7aa8" stroke-width="4" stroke-linecap="round"/>`,
    glitch: `<rect x="46" y="48" width="20" height="10" fill="${accent}"/><rect x="50" y="60" width="12" height="4" fill="#ff4f8b"/><rect x="94" y="50" width="20" height="10" fill="#ff4f8b"/><rect x="98" y="46" width="16" height="4" fill="${accent}"/><path d="M56 86 h12 v-6 h12 v6 h12 v-6 h12" fill="none" stroke="${accent}" stroke-width="5"/>`,
    sleepy: `<path d="M48 58 h18 M94 58 h18" stroke="${accent}" stroke-width="6" stroke-linecap="round"/><ellipse cx="80" cy="86" rx="8" ry="5" fill="${accent}"/><text x="118" y="42" font-size="14" font-family="monospace" font-weight="900" fill="${accent}">z</text>`,
    suspicious: `<path d="M46 56 h20 M94 52 h20" stroke="${accent}" stroke-width="6" stroke-linecap="round"/><circle cx="62" cy="62" r="4" fill="${accent}"/><circle cx="110" cy="58" r="4" fill="${accent}"/><path d="M62 86 h36" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>`,
  }
  return `<rect x="10" y="10" width="140" height="106" rx="18" fill="#c9c2b0" ${S}/>` +
    `<rect x="22" y="22" width="116" height="82" rx="12" fill="#0b1a12" ${S2}/>` +
    `<g opacity=".18">${Array.from({ length: 13 }, (_, i) => `<path d="M24 ${28 + i * 6} H136" stroke="${accent}" stroke-width="1"/>`).join('')}</g>` +
    (face[expr] ?? face.smug) +
    `<rect x="60" y="116" width="40" height="12" fill="#a8a190" ${S2}/><rect x="40" y="126" width="80" height="8" rx="3" fill="#8f8878" ${S2}/>` +
    `<circle cx="132" cy="110" r="3" fill="#ef3e4a"/><text x="28" y="112" font-size="7" font-family="monospace" font-weight="700" fill="${INK}">H.A.L.L.</text>`
}
