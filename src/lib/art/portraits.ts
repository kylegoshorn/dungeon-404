// Race portraits: 30 original head-and-shoulders illustrations on a shared 120×120 grid.
// Every crawler wears the same standard-issue jumpsuit (shoulders) tinted with their palette color,
// so any race pairs with any class emblem, frame, background and accessory.
import { S, S2, INK, eyes, sleepyEyes, smile, grin, blush, shine, shoulders, tone } from './kit.ts'

type Portrait = (c: string) => string

const head = (cx: number, cy: number, r: number, fill: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${S}/>`

export const PORTRAITS: Record<string, Portrait> = {
  human: c => shoulders(c) +
    `<rect x="52" y="82" width="16" height="12" fill="#2a2338" ${S}/>` +
    `<circle cx="60" cy="54" r="34" fill="#d9dfea" ${S}/>` +
    `<path d="M32 50 Q60 34 88 50 L86 70 Q60 82 34 70 Z" fill="#26304a" ${S}/>` +
    `<path d="M38 50 Q60 40 82 50" stroke="${c}" stroke-width="3" fill="none" opacity=".9"/>` +
    eyes(49, 71, 58, 6) + smile(60, 68, 6) +
    `<rect x="54" y="18" width="12" height="8" rx="3" fill="${c}" ${S2}/>` + shine(44, 38, 9, 4),

  robot: c => shoulders(c) +
    `<rect x="54" y="80" width="12" height="14" fill="#6b7489" ${S}/>` +
    `<path d="M60 22 V10" ${S}/><circle cx="60" cy="9" r="5" fill="${c}" ${S2}/>` +
    `<rect x="28" y="22" width="64" height="60" rx="12" fill="#b8c1d4" ${S}/>` +
    `<rect x="36" y="34" width="48" height="30" rx="7" fill="#151a2e" ${S2}/>` +
    `<rect x="43" y="42" width="10" height="10" rx="2" fill="${c}"/><rect x="67" y="42" width="10" height="10" rx="2" fill="${c}"/>` +
    `<path d="M46 58 h28" stroke="${c}" stroke-width="3" stroke-dasharray="4 3"/>` +
    `<circle cx="24" cy="52" r="5" fill="#8a93a8" ${S2}/><circle cx="96" cy="52" r="5" fill="#8a93a8" ${S2}/>` +
    `<circle cx="34" cy="74" r="2" fill="${INK}"/><circle cx="86" cy="74" r="2" fill="${INK}"/>` + shine(42, 30, 8, 3),

  slime: c => shoulders(c) +
    `<path d="M24 86 Q18 40 60 22 Q102 40 96 86 Q88 96 78 90 Q70 98 60 92 Q48 100 40 91 Q30 96 24 86 Z" fill="${tone(c, 0.15)}" ${S}/>` +
    eyes(48, 72, 56, 8) + grin(60, 70, 9) + blush(40, 80, 68) + shine(44, 36, 10, 5) +
    `<circle cx="80" cy="40" r="3" fill="#fff" opacity=".6"/>`,

  goosefolk: c => shoulders(c) +
    `<path d="M50 94 Q46 70 54 58 L70 58 Q74 74 70 94 Z" fill="#f4f4f0" ${S}/>` +
    `<ellipse cx="62" cy="44" rx="24" ry="22" fill="#f4f4f0" ${S}/>` +
    `<path d="M80 40 Q104 42 106 50 Q98 56 80 52 Z" fill="#ff9d2e" ${S}/>` +
    `<path d="M82 47 Q96 48 104 50" stroke="${INK}" stroke-width="2" fill="none"/>` +
    `<circle cx="66" cy="38" r="5" fill="${INK}"/><circle cx="67.5" cy="36.5" r="1.6" fill="#fff"/>` +
    `<path d="M58 30 L74 33" ${S}/>` + shine(50, 32, 7, 3),

  catfolk: c => shoulders(c) +
    `<path d="M30 40 L26 12 L50 28 Z M90 40 L94 12 L70 28 Z" fill="#f29a4a" ${S}/>` +
    `<path d="M32 34 L30 20 L42 29 Z M88 34 L90 20 L78 29 Z" fill="#ffc6d6"/>` +
    head(60, 54, 32, '#f29a4a') +
    `<path d="M48 26 Q52 34 50 40 M60 23 V36 M72 26 Q68 34 70 40" stroke="#c96a1e" stroke-width="4" fill="none" stroke-linecap="round"/>` +
    eyes(48, 72, 54, 7) + `<path d="M56 64 L64 64 L60 69 Z" fill="#ff7aa8" ${S2}/>` +
    `<path d="M60 69 Q56 75 52 72 M60 69 Q64 75 68 72" fill="none" ${S2}/>` +
    `<path d="M22 62 L38 64 M22 70 L38 68 M98 62 L82 64 M98 70 L82 68" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="44" y="84" width="32" height="7" rx="3" fill="${c}" ${S2}/>`,

  skeleton: c => shoulders(c) +
    `<rect x="52" y="78" width="16" height="16" fill="#e9e4d4" ${S}/><path d="M52 84 h16 M52 89 h16" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M28 50 Q28 18 60 18 Q92 18 92 50 Q92 66 80 70 L80 82 L40 82 L40 70 Q28 66 28 50 Z" fill="#f2eedf" ${S}/>` +
    `<ellipse cx="47" cy="50" rx="9" ry="10" fill="${INK}"/><ellipse cx="73" cy="50" rx="9" ry="10" fill="${INK}"/>` +
    `<circle cx="47" cy="51" r="3.5" fill="${c}"/><circle cx="73" cy="51" r="3.5" fill="${c}"/>` +
    `<path d="M57 62 L60 57 L63 62 Z" fill="${INK}"/>` +
    `<path d="M46 74 V82 M53 74 V82 M60 74 V82 M67 74 V82 M74 74 V82" stroke="${INK}" stroke-width="2"/>` + shine(42, 28, 8, 3),

  goblin: c => shoulders(c) +
    `<path d="M34 50 L4 36 L30 64 Z M86 50 L116 36 L90 64 Z" fill="#7cc94a" ${S}/>` +
    head(60, 54, 30, '#7cc94a') +
    `<path d="M40 40 Q48 36 54 42 M66 42 Q72 36 80 40" fill="none" ${S}/>` +
    eyes(48, 72, 52, 6.5) + `<ellipse cx="60" cy="62" rx="6" ry="4" fill="#5ea533" ${S2}/>` +
    smile(60, 70, 10) + `<path d="M52 72 L54 78 L57 73 Z" fill="#fff" ${S2}/>` +
    `<path d="M40 26 Q60 14 80 26 L76 32 Q60 24 44 32 Z" fill="${c}" ${S2}/>`,

  raccoonfolk: c => shoulders(c) +
    `<circle cx="34" cy="28" r="11" fill="#7d7f8c" ${S}/><circle cx="86" cy="28" r="11" fill="#7d7f8c" ${S}/>` +
    head(60, 54, 32, '#9a9cab') +
    `<path d="M30 52 Q44 40 58 52 Q60 56 62 52 Q76 40 90 52 Q84 64 72 62 Q62 58 60 60 Q58 58 48 62 Q36 64 30 52 Z" fill="#2c2a38"/>` +
    eyes(46, 74, 53, 6) + `<ellipse cx="60" cy="72" rx="15" ry="11" fill="#e8e8ee" ${S2}/>` +
    `<ellipse cx="60" cy="67" rx="5" ry="3.5" fill="${INK}"/>` + smile(60, 75, 5) +
    `<rect x="46" y="84" width="28" height="6" rx="3" fill="${c}" ${S2}/>`,

  alien: c => shoulders(c) +
    `<path d="M44 26 Q36 10 30 8 M76 26 Q84 10 90 8" fill="none" ${S}/><circle cx="30" cy="8" r="5" fill="${c}" ${S2}/><circle cx="90" cy="8" r="5" fill="${c}" ${S2}/>` +
    `<path d="M24 48 Q24 18 60 18 Q96 18 96 48 Q96 76 60 92 Q24 76 24 48 Z" fill="${tone(c, 0.25)}" ${S}/>` +
    `<path d="M32 50 Q40 38 54 48 Q52 62 40 62 Q30 60 32 50 Z M88 50 Q80 38 66 48 Q68 62 80 62 Q90 60 88 50 Z" fill="${INK}"/>` +
    `<circle cx="40" cy="49" r="3" fill="#fff"/><circle cx="74" cy="49" r="3" fill="#fff"/>` +
    `<path d="M54 76 Q60 79 66 76" fill="none" ${S2}/>` + shine(44, 28, 9, 4),

  'sentient-potato': c => shoulders(c) +
    `<path d="M30 52 Q26 26 52 20 Q80 14 90 38 Q98 60 88 80 Q72 96 48 90 Q28 82 30 52 Z" fill="#c9965a" ${S}/>` +
    `<circle cx="42" cy="34" r="2.5" fill="#8a5f2e"/><circle cx="82" cy="66" r="3" fill="#8a5f2e"/><circle cx="44" cy="78" r="2" fill="#8a5f2e"/><circle cx="78" cy="30" r="2" fill="#8a5f2e"/>` +
    `<path d="M62 20 Q60 8 52 4 M62 18 Q68 6 76 6" fill="none" stroke="#3c8a3a" stroke-width="4" stroke-linecap="round"/>` +
    eyes(50, 72, 50, 7, -1) + smile(61, 66, 8) + blush(42, 82, 62),

  capybara: c => shoulders(c) +
    `<circle cx="38" cy="30" r="7" fill="#8f6438" ${S}/><circle cx="82" cy="30" r="7" fill="#8f6438" ${S}/>` +
    `<path d="M30 46 Q30 22 60 22 Q90 22 90 46 L92 72 Q90 90 60 90 Q30 90 28 72 Z" fill="#b07d4a" ${S}/>` +
    `<path d="M38 66 Q38 56 60 56 Q82 56 82 66 L82 76 Q80 88 60 88 Q40 88 38 76 Z" fill="#9a6a3c" ${S2}/>` +
    `<ellipse cx="52" cy="64" rx="3" ry="2" fill="${INK}"/><ellipse cx="68" cy="64" rx="3" ry="2" fill="${INK}"/>` +
    sleepyEyes(44, 76, 44, 6) + `<path d="M54 78 Q60 82 66 78" fill="none" ${S2}/>` +
    `<circle cx="60" cy="16" r="9" fill="#ffb020" ${S}/><path d="M60 7 q4 -5 8 -2" fill="none" stroke="#3c8a3a" stroke-width="3" stroke-linecap="round"/>`,

  duckfolk: c => shoulders(c) +
    head(60, 50, 32, '#ffd84a') +
    `<path d="M58 22 Q64 12 70 18" fill="none" ${S}/>` +
    eyes(48, 72, 44, 6) +
    `<path d="M36 60 Q60 52 84 60 Q86 72 60 74 Q34 72 36 60 Z" fill="#ff9d2e" ${S}/>` +
    `<path d="M40 64 Q60 60 80 64" stroke="${INK}" stroke-width="2" fill="none"/>` + blush(36, 84, 54) +
    `<path d="M40 84 L80 84" stroke="${c}" stroke-width="6" stroke-linecap="round"/>` + shine(46, 30, 8, 4),

  mushroomfolk: c => shoulders(c) +
    `<rect x="40" y="52" width="40" height="40" rx="16" fill="#f3e3c8" ${S}/>` +
    `<path d="M14 54 Q14 14 60 12 Q106 14 106 54 Q60 64 14 54 Z" fill="#e8434f" ${S}/>` +
    `<circle cx="38" cy="32" r="7" fill="#fff"/><circle cx="66" cy="24" r="6" fill="#fff"/><circle cx="86" cy="40" r="5" fill="#fff"/><circle cx="54" cy="46" r="4" fill="#fff"/>` +
    eyes(51, 69, 70, 5) + smile(60, 80, 5) + blush(46, 74, 78) +
    `<path d="M40 88 L80 88" stroke="${c}" stroke-width="5"/>`,

  lizardfolk: c => shoulders(c) +
    `<path d="M26 40 L14 30 L22 50 L10 52 L26 62 Z M94 40 L106 30 L98 50 L110 52 L94 62 Z" fill="${c}" ${S2}/>` +
    `<path d="M30 52 Q30 22 60 22 Q90 22 92 52 Q94 82 60 88 Q28 82 30 52 Z" fill="#53b86a" ${S}/>` +
    `<path d="M40 30 l6 6 M52 26 l4 7 M66 26 l-2 7 M78 30 l-6 6" stroke="#2f7a43" stroke-width="3" stroke-linecap="round"/>` +
    `<ellipse cx="46" cy="52" rx="7" ry="8" fill="#ffe14a" ${S2}/><ellipse cx="74" cy="52" rx="7" ry="8" fill="#ffe14a" ${S2}/>` +
    `<ellipse cx="46" cy="52" rx="1.8" ry="6" fill="${INK}"/><ellipse cx="74" cy="52" rx="1.8" ry="6" fill="${INK}"/>` +
    `<path d="M44 72 Q60 80 76 72" fill="none" ${S}/><circle cx="56" cy="64" r="1.8" fill="${INK}"/><circle cx="64" cy="64" r="1.8" fill="${INK}"/>`,

  frogfolk: c => shoulders(c) +
    `<ellipse cx="60" cy="62" rx="38" ry="26" fill="#5fcf5a" ${S}/>` +
    `<circle cx="40" cy="38" r="14" fill="#5fcf5a" ${S}/><circle cx="80" cy="38" r="14" fill="#5fcf5a" ${S}/>` + eyes(40, 80, 38, 8) +
    `<path d="M32 66 Q60 84 88 66" fill="none" ${S}/>` + blush(32, 88, 70) +
    `<path d="M50 88 L60 82 L70 88" fill="${c}" ${S2}/>`,

  'rock-golem': c => shoulders(c) +
    `<path d="M28 40 L42 18 L74 14 L94 32 L96 66 L80 88 L42 88 L24 68 Z" fill="#8d8a9c" ${S}/>` +
    `<path d="M42 18 L50 36 L40 50 M74 14 L70 30 L84 44 M80 88 L74 74 M42 88 L50 76" stroke="#5d5a6c" stroke-width="3" fill="none"/>` +
    `<path d="M38 52 L54 50 L52 58 L40 58 Z M82 52 L66 50 L68 58 L80 58 Z" fill="${INK}"/>` +
    `<circle cx="47" cy="54" r="3" fill="${c}"/><circle cx="73" cy="54" r="3" fill="${c}"/>` +
    `<path d="M48 72 L72 72" ${S}/>` + `<path d="M84 26 l6 -4 M30 44 l-6 -2" stroke="#5ee06b" stroke-width="4" stroke-linecap="round"/>`,

  'land-shark': c => shoulders(c) +
    `<path d="M56 24 L76 0 L72 26 Z" fill="#5d7fa3" ${S}/>` +
    `<path d="M24 56 Q24 22 60 22 Q96 22 96 56 Q96 88 60 90 Q24 88 24 56 Z" fill="#7fa3c7" ${S}/>` +
    `<path d="M30 64 Q60 98 90 64 Q60 78 30 64 Z" fill="#eef3f8" ${S2}/>` +
    `<path d="M36 68 l4 6 l4 -5 l4 6 l4 -5 l4 6 l4 -5 l4 6 l4 -5 l4 6 l4 -5 l4 5" fill="#fff" ${S2}/>` +
    eyes(44, 76, 46, 6) + `<path d="M86 48 q4 4 0 8 M90 46 q4 6 0 12" fill="none" ${S2}/>` +
    `<rect x="44" y="30" width="32" height="6" rx="3" fill="${c}" ${S2}/>`,

  'tiny-dinosaur': c => shoulders(c) +
    `<path d="M40 22 l6 -10 l6 10 M54 18 l6 -11 l6 11 M68 22 l6 -10 l6 10" fill="${c}" ${S2}/>` +
    `<path d="M26 54 Q26 22 60 22 Q94 22 98 50 Q104 74 82 80 L48 84 Q26 80 26 54 Z" fill="#6ccf76" ${S}/>` +
    `<path d="M50 74 Q74 82 96 66" fill="none" ${S}/><path d="M60 76 l2 5 l3 -4 M72 76 l2 5 l3 -5 M84 72 l2 5 l3 -5" fill="#fff" ${S2}/>` +
    eyes(48, 70, 46, 7) + `<circle cx="92" cy="52" r="2" fill="${INK}"/>` + blush(40, 80, 60),

  penguinfolk: c => shoulders(c) +
    head(60, 54, 34, '#232637') +
    `<path d="M36 60 Q36 32 60 40 Q84 32 84 60 Q84 86 60 88 Q36 86 36 60 Z" fill="#fff" ${S2}/>` +
    eyes(50, 70, 54, 6) + `<path d="M52 64 L68 64 L60 74 Z" fill="#ff9d2e" ${S}/>` + blush(42, 78, 68) +
    `<path d="M36 26 Q60 12 84 26" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>`,

  ghost: c => shoulders(c) +
    `<path d="M28 92 L28 50 Q28 16 60 16 Q92 16 92 50 L92 92 L84 84 L76 92 L68 84 L60 92 L52 84 L44 92 L36 84 Z" fill="#f4f1ff" ${S}/>` +
    `<ellipse cx="48" cy="50" rx="6" ry="9" fill="${INK}"/><ellipse cx="72" cy="50" rx="6" ry="9" fill="${INK}"/>` +
    `<circle cx="50" cy="46" r="2" fill="#fff"/><circle cx="74" cy="46" r="2" fill="#fff"/>` +
    `<ellipse cx="60" cy="68" rx="5" ry="6" fill="${INK}"/>` + blush(38, 82, 62) +
    `<path d="M20 40 q-6 -4 -4 -10 M100 40 q6 -4 4 -10" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`,

  octopusfolk: c => shoulders(c) +
    `<path d="M34 76 q-12 10 -6 20 M46 80 q-6 12 2 18 M74 80 q6 12 -2 18 M86 76 q12 10 6 20" fill="none" stroke="#e07ac0" stroke-width="9" stroke-linecap="round"/>` +
    `<path d="M34 76 q-12 10 -6 20 M46 80 q-6 12 2 18 M74 80 q6 12 -2 18 M86 76 q12 10 6 20" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".5"/>` +
    `<path d="M26 54 Q26 14 60 14 Q94 14 94 54 Q94 82 60 84 Q26 82 26 54 Z" fill="#ee8fcf" ${S}/>` +
    `<circle cx="42" cy="28" r="4" fill="#d06aae"/><circle cx="78" cy="30" r="5" fill="#d06aae"/><circle cx="62" cy="22" r="3" fill="#d06aae"/>` +
    eyes(48, 72, 56, 7) + smile(60, 70, 6) + `<circle cx="60" cy="88" r="4" fill="${c}" ${S2}/>`,

  snailfolk: c => shoulders(c) +
    `<circle cx="80" cy="48" r="30" fill="#e0a85c" ${S}/><path d="M80 48 m-4 0 a4 4 0 1 1 8 0 a10 10 0 1 1 -18 0 a16 16 0 1 1 30 0 a22 22 0 1 1 -40 0" fill="none" stroke="#a8702e" stroke-width="3.5"/>` +
    `<path d="M40 40 L34 16 M52 40 L54 14" ${S}/><circle cx="34" cy="14" r="6" fill="#fff" ${S2}/><circle cx="54" cy="12" r="6" fill="#fff" ${S2}/><circle cx="35" cy="15" r="2.8" fill="${INK}"/><circle cx="55" cy="13" r="2.8" fill="${INK}"/>` +
    `<path d="M26 92 Q22 52 46 40 Q62 40 64 62 L64 92 Z" fill="#b6d98a" ${S}/>` + smile(46, 64, 7) + blush(34, 58, 58) +
    `<circle cx="80" cy="48" r="4" fill="${c}"/>`,

  'sentient-cardboard-box': c => shoulders(c) +
    `<path d="M26 36 L60 26 L94 36 L94 86 L26 86 Z" fill="#c99a62" ${S}/>` +
    `<path d="M26 36 L10 24 L44 16 L60 26 M94 36 L110 24 L76 16 L60 26" fill="#dcb07a" ${S}/>` +
    `<path d="M60 26 L60 44" stroke="#a87840" stroke-width="3"/><rect x="50" y="40" width="20" height="8" fill="#e8d2a6" opacity=".9"/>` +
    eyes(46, 74, 60, 6) + `<path d="M52 74 Q60 70 68 74" fill="none" ${S}/>` +
    `<path d="M74 78 l10 -6 M80 80 l8 -4" stroke="#a87840" stroke-width="2"/><text x="32" y="82" font-size="7" font-family="monospace" fill="#7a5328">THIS SIDE UP</text>` +
    `<rect x="78" y="40" width="10" height="10" fill="${c}" ${S2}/>`,

  'living-toast': c => shoulders(c) +
    `<path d="M26 50 Q18 22 42 18 Q60 8 78 18 Q102 22 94 50 L92 90 L28 90 Z" fill="#b8753a" ${S}/>` +
    `<path d="M33 50 Q28 28 46 26 Q60 18 74 26 Q92 28 87 50 L86 84 L34 84 Z" fill="#f2c27a"/>` +
    `<rect x="52" y="32" width="16" height="10" rx="2" fill="#ffe680" ${S2} transform="rotate(-8 60 37)"/>` +
    eyes(48, 72, 56, 6) + grin(60, 68, 8) + blush(40, 80, 66),

  'animated-sock': c => shoulders(c) +
    `<path d="M36 12 L80 12 L80 62 Q80 92 50 92 Q28 92 30 74 Q32 62 42 60 L36 60 Z" fill="#f6f6f6" ${S}/>` +
    `<path d="M36 22 H80 M36 32 H80 M36 42 H80" stroke="${c}" stroke-width="6"/>` +
    `<path d="M36 12 L80 12 L80 18 L36 18 Z" fill="#ddd" ${S2}/>` +
    `<circle cx="52" cy="58" r="5" fill="${INK}"/><circle cx="68" cy="56" r="5" fill="${INK}"/><path d="M50 58 h4 M52 56 v4 M66 56 h4 M68 54 v4" stroke="#fff" stroke-width="1.5"/>` +
    `<path d="M50 74 Q60 70 70 76" fill="none" ${S}/><path d="M34 82 l6 4 l-6 2" fill="none" ${S2}/>`,

  crabfolk: c => shoulders(c) +
    `<path d="M22 48 Q6 30 18 16 Q26 30 34 26 Q30 12 18 16" fill="#f0573f" ${S}/><path d="M98 48 Q114 30 102 16 Q94 30 86 26 Q90 12 102 16" fill="#f0573f" ${S}/>` +
    `<ellipse cx="60" cy="62" rx="36" ry="26" fill="#f0573f" ${S}/>` +
    `<path d="M48 40 L46 26 M72 40 L74 26" ${S}/><circle cx="46" cy="24" r="7" fill="#fff" ${S2}/><circle cx="74" cy="24" r="7" fill="#fff" ${S2}/><circle cx="47" cy="25" r="3.2" fill="${INK}"/><circle cx="73" cy="25" r="3.2" fill="${INK}"/>` +
    smile(60, 66, 9) + blush(40, 80, 64) + `<path d="M40 82 L80 82" stroke="${c}" stroke-width="5"/>`,

  'miniature-dragon': c => shoulders(c) +
    `<path d="M38 30 Q28 10 18 8 Q28 20 30 36 Z M82 30 Q92 10 102 8 Q92 20 90 36 Z" fill="#ffd875" ${S}/>` +
    `<path d="M28 56 Q28 24 60 24 Q92 24 92 56 Q92 70 84 76 L36 76 Q28 70 28 56 Z" fill="${c}" ${S}/>` +
    `<path d="M40 70 Q40 58 60 58 Q80 58 80 70 Q80 90 60 90 Q40 90 40 70 Z" fill="${tone(c, 0.35)}" ${S}/>` +
    `<circle cx="52" cy="68" r="2.2" fill="${INK}"/><circle cx="68" cy="68" r="2.2" fill="${INK}"/>` +
    eyes(46, 74, 46, 7) + `<path d="M52 82 Q60 86 68 82" fill="none" ${S2}/>` +
    `<path d="M70 92 q6 -6 4 -12 q6 4 6 10" fill="#ff8a1f" ${S2}/>` + shine(42, 34, 7, 3),

  'cosmic-blob': c => shoulders(c) +
    `<path d="M26 74 Q14 46 34 26 Q56 8 82 22 Q106 40 96 70 Q86 94 60 92 Q36 92 26 74 Z" fill="#1c1a4a" ${S}/>` +
    `<path d="M34 72 Q26 50 40 34 Q56 22 74 30" fill="none" stroke="${c}" stroke-width="6" opacity=".55" stroke-linecap="round"/>` +
    `<circle cx="38" cy="40" r="1.8" fill="#fff"/><circle cx="84" cy="36" r="2.4" fill="#fff"/><circle cx="76" cy="78" r="1.5" fill="#fff"/><circle cx="34" cy="64" r="1.4" fill="#fff"/><path d="M88 58 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 Z" fill="#ffd23f"/>` +
    eyes(52, 72, 54, 7) + `<path d="M54 70 Q62 76 70 70" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,

  'enchanted-teddy-bear': c => shoulders(c) +
    `<circle cx="32" cy="28" r="12" fill="#b88454" ${S}/><circle cx="88" cy="28" r="12" fill="#b88454" ${S}/><circle cx="32" cy="28" r="6" fill="#e0b48a"/><circle cx="88" cy="28" r="6" fill="#e0b48a"/>` +
    head(60, 54, 33, '#b88454') +
    `<ellipse cx="60" cy="68" rx="14" ry="11" fill="#e0b48a" ${S2}/>` +
    `<circle cx="46" cy="50" r="5.5" fill="${INK}"/><circle cx="74" cy="50" r="5.5" fill="${INK}"/><circle cx="47.5" cy="48.5" r="1.8" fill="#fff"/><circle cx="75.5" cy="48.5" r="1.8" fill="#fff"/>` +
    `<ellipse cx="60" cy="63" rx="5" ry="3.5" fill="${INK}"/>` + smile(60, 70, 5) +
    `<path d="M76 30 l4 4 M80 30 l-4 4 M84 34 l4 4 M88 34 l-4 4" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M98 16 l2 -6 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 Z" fill="${c}" ${S2}/>`,

  'sentient-trash-can': c => shoulders(c) +
    `<path d="M32 38 L88 38 L82 92 L38 92 Z" fill="#8f99ad" ${S}/>` +
    `<path d="M46 46 L48 86 M60 46 V86 M74 46 L72 86" stroke="#6b7489" stroke-width="3"/>` +
    `<path d="M26 30 Q60 18 94 30 L94 38 L26 38 Z" fill="#a8b2c6" ${S}/><rect x="54" y="16" width="12" height="7" rx="3" fill="#a8b2c6" ${S2}/>` +
    `<rect x="38" y="48" width="44" height="18" rx="9" fill="#2a2338"/>` + eyes(50, 70, 57, 6) +
    `<path d="M90 30 q8 -8 4 -16" fill="none" stroke="#7cc94a" stroke-width="3" stroke-linecap="round"/><path d="M84 26 l8 -2" stroke="#ffd23f" stroke-width="3"/>` +
    `<rect x="52" y="74" width="16" height="6" rx="2" fill="${c}" ${S2}/>`,
}

export function portraitSvg(raceArt: string | null | undefined, color: string) {
  const fn = PORTRAITS[raceArt ?? ''] ?? PORTRAITS.human
  return fn(color)
}
