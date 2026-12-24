// React wrappers around the SVG art kit. All markup comes from trusted generator code; content rows
// only select art keys and validated colors, so no user text is ever injected into SVG.
import { svg, paletteHex, RARITY, type Rarity, INK } from '@/lib/art/kit'
import { paintedArt, crawlerPortraitPath, frameArtPath, backgroundArtPath } from '@/lib/art/painted'
import './painted.css'
import { PaintedImage } from './painted-image'
import { SafeSvg, type Swap } from './safe-svg'
import { sized } from '@/lib/art/sizes'
import { isAppearance, recruitSvg } from '@/lib/art/appearance'
import type { Backdrop } from '@/lib/art/customize'
import { portraitSvg } from '@/lib/art/portraits'
import { glyphSvg } from '@/lib/art/glyphs'
import { companionSvg } from '@/lib/art/companions'
import { FRAMES, BACKGROUNDS, BOSS_ART, boxSvg, floorSvg, systemFaceSvg } from '@/lib/art/scenes'

type Data = Record<string, unknown> | null | undefined
export type ContentLike = { id: string; kind: string; name: string; rarity?: string | null; slot?: string | null; data?: Data }

const HEX = /^#[0-9a-fA-F]{6}$/
const safeHex = (v: unknown, fb: string) => (typeof v === 'string' && HEX.test(v) ? v : fb)
const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb)

function Svg({ html, className, label, size }: { html: string; className?: string; label?: string; size?: number | string }) {
  return <span className={`art ${className ?? ''}`} style={size ? { width: size, height: size } : undefined} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} dangerouslySetInnerHTML={{ __html: html }} />
}

export function Glyph({ glyph, color, accent = '#ffd23f', size, label }: { glyph: string; color?: string; accent?: string; size?: number | string; label?: string }) {
  return <Svg size={size} label={label} html={svg(glyphSvg(glyph, safeHex(color, '#8b5cf6'), safeHex(accent, '#ffd23f')), '0 0 64 64')} />
}

export function ClassEmblem({ klass, size = 64 }: { klass: ContentLike | null | undefined; size?: number }) {
  if (!klass) return <Svg size={size} label="No class yet" html={svg(`<path d="M32 3 L58 17 V47 L32 61 L6 47 V17 Z" fill="#2a2338" stroke="${INK}" stroke-width="3.5"/><text x="32" y="40" text-anchor="middle" font-size="22" font-weight="900" fill="#6b6480" font-family="monospace">?</text>`, '0 0 64 64')} />
  const painted = paintedArt(klass.id)
  if (painted) return <img className="painted-emblem" src={painted} alt={klass.name + ' emblem'} width={size} height={size} loading="lazy" />
  const c = safeHex(klass.data?.color, '#8b5cf6')
  const inner = glyphSvg(str(klass.data?.glyph, 'sparkle'), c, '#ffd23f')
  return <Svg size={size} label={`${klass.name} emblem`} html={svg(`<path d="M32 2 L60 17 V47 L32 62 L4 47 V17 Z" fill="#1d1730" stroke="${INK}" stroke-width="3.5"/><path d="M32 7 L55 19.5 V44.5 L32 57 L9 44.5 V19.5 Z" fill="none" stroke="${c}" stroke-width="2.5" opacity=".9"/><g transform="translate(14 14) scale(.5625)">${inner}</g>`, '0 0 64 64')} />
}

export function RarityTile({ rarity, children, size }: { rarity?: string | null; children: React.ReactNode; size?: number }) {
  const r = RARITY[(rarity ?? 'common') as Rarity] ?? RARITY.common
  return <span className={`tile rarity-${rarity ?? 'common'}`} style={{ ['--rc' as string]: r.color, ['--rg' as string]: r.glow, width: size, height: size }}>{children}</span>
}

/** Race portrait for an appearance; see crawlerPortraitPath for the fallback order. art null = no race yet. */
function portraitLayer(art: string | null | undefined, color: string, appearance?: string | null, size = 120, drawn = false) {
  const path = drawn ? undefined : sized(crawlerPortraitPath(art, appearance), size)
  if (!path) return !art && isAppearance(appearance) ? recruitSvg(appearance, color) : portraitSvg(art ?? 'human', color)
  return `<image href="${path}" width="120" height="120"/><path d="M6 114h25" stroke="${color}" stroke-width="4" stroke-linecap="round"/>`
}

/** What the browser shows when the paintings in a small portrait do not arrive: the other file size, then the drawing. */
function portraitSwaps(art: string | null | undefined, color: string, appearance: string | null | undefined, size: number): Swap[] {
  const full = crawlerPortraitPath(art, appearance), path = sized(full, size)
  if (!full || !path) return []
  const from = portraitLayer(art, color, appearance, size), drawn = portraitLayer(art, color, appearance, size, true), again = from.replace(path, full)
  return path === full ? [{ src: path, from, to: drawn }] : [{ src: path, from, to: again }, { src: full, from: again, to: drawn }]
}
const SafeArt = ({ html, swaps, size, className, label }: { html: string; swaps: Swap[]; size: number | string; className?: string; label?: string }) =>
  swaps.length ? <SafeSvg html={html} swaps={swaps} className={`art ${className ?? ''}`} style={{ width: size, height: size }} label={label} /> : <Svg size={size} className={className} label={label} html={html} />

/** A painting nobody has found yet: its shape in one flat color. A CSS mask, not a filter, so grids stay light in Safari. */
function Silhouette({ src, size, scene }: { src: string; size: number | string; scene?: boolean }) {
  const px = typeof size === 'number' ? `${size}px` : size, mask = scene ? undefined : `url("${src}") center / contain no-repeat`
  return <span role="img" aria-label="Undiscovered" className={`painted-silhouette${scene ? ' is-scene' : ''}`} style={{ width: px, height: px, WebkitMask: mask, mask }}>{scene && '?'}</span>
}

/** Only what the drawing needs, so a page never carries more of a catalog row than it shows. */
const sketch = (i: ContentLike): ContentLike => ({ id: i.id, kind: i.kind, name: i.name, rarity: i.rarity, data: { glyph: i.data?.glyph, color: i.data?.color, art: i.data?.art } })

/** Renders any content row's artwork by kind. `drawn`: the approved drawing even when a painting exists. */
export function ContentArt({ item, size = 64, silhouette = false, appearance, drawn = false }: { item: ContentLike; size?: number | string; silhouette?: boolean; appearance?: string | null; drawn?: boolean }) {
  const d = item.data ?? {}
  if (!drawn && (item.kind === 'companion' || item.kind === 'item' || item.kind === 'boss' || item.kind === 'achievement')) {
    const painted = paintedArt(item.id)
    if (painted && silhouette) return <Silhouette src={sized(painted, 100)} size={size} />
    if (painted) return <PaintedImage className="painted-art" src={sized(painted, Number(size) || 100)} alt={item.name} size={size} lazy item={sketch(item)} />
  }
  // A repainted frame or backdrop replaces the drawing everywhere it is shown as a collectible.
  const cosmetic = drawn ? undefined : item.kind === 'frame' ? frameArtPath(item.id) : item.kind === 'background' ? backgroundArtPath(item.id) : undefined
  if (cosmetic && silhouette) return <Silhouette src={sized(cosmetic, 100)} size={size} scene={item.kind === 'background'} />
  if (cosmetic) return <PaintedImage className={`painted-art${item.kind === 'background' ? ' painted-scene' : ''}`} src={sized(cosmetic, Number(size) || 100)} alt={item.name} size={size} lazy item={sketch(item)} />
  let html = ''
  switch (item.kind) {
    case 'race': html = svg(portraitLayer(str(d.art, 'human'), '#8b5cf6', appearance, Number(size) || 400), '0 0 120 120'); break
    case 'class': return <span className={silhouette ? 'silhouette' : ''}><ClassEmblem klass={item} size={Number(size) || 100} /></span>
    case 'companion': html = svg(companionSvg(str(d.art)), '0 0 64 64'); break
    case 'frame': html = svg(`<rect x="10" y="10" width="120" height="120" rx="22" fill="#241d33"/>` + (FRAMES[str(d.art)] ?? FRAMES['standard-issue'])('#5ee06b'), '0 0 140 140'); break
    case 'background': html = svg((BACKGROUNDS[str(d.art)] ?? BACKGROUNDS['holding-cell'])(), '0 0 120 120'); break
    case 'boss': html = svg((BOSS_ART[str(d.art)] ?? BOSS_ART['bug-king'])(), '0 0 200 200'); break
    case 'box': html = svg(boxSvg(safeHex(d.color, '#9aa3b5'), escapeText(str(d.label, 'BOX')), Number(d.tier) || 1), '0 0 100 100'); break
    case 'title': html = svg(glyphSvg('certificate', RARITY[(item.rarity ?? 'common') as Rarity]?.color ?? '#9aa3b5', '#ffd23f'), '0 0 64 64'); break
    case 'color': html = svg(`<circle cx="32" cy="32" r="24" fill="${safeHex(d.hex, '#8b5cf6')}" stroke="${INK}" stroke-width="3.5"/><ellipse cx="24" cy="22" rx="7" ry="4" fill="#fff" opacity=".4"/>`, '0 0 64 64'); break
    case 'achievement': html = svg(`<circle cx="32" cy="32" r="29" fill="#1d1730" stroke="${INK}" stroke-width="3.5"/><circle cx="32" cy="32" r="25" fill="none" stroke="${RARITY[(item.rarity ?? 'common') as Rarity]?.color ?? '#9aa3b5'}" stroke-width="3"/><g transform="translate(13 13) scale(.6)">${glyphSvg(str(d.glyph, 'star'), safeHex(d.color, '#ffd23f'), '#fff')}</g>`, '0 0 64 64'); break
    default: html = svg(glyphSvg(str(d.glyph, 'sparkle'), safeHex(d.color, '#8b5cf6'), '#ffd23f'), '0 0 64 64')
  }
  return <Svg size={size} className={silhouette ? 'silhouette' : ''} label={silhouette ? 'Undiscovered' : item.name} html={html} />
}

export function escapeText(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

export type AvatarProps = {
  raceArt?: string | null; palette?: string | null; border?: string | null; frameArt?: string | null; backgroundArt?: string | null
  headwear?: ContentLike | null; accessory?: ContentLike | null; size?: number; label?: string
  /** Avatar appearance preference ('boy' | 'girl'); art only. */
  appearance?: string | null
  /** A chosen level-unlocked background; replaces the collected backdrop behind the character. */
  backdrop?: Backdrop | null
}

/** The chosen background, inside the portrait. Drawn first, so the transparent character art always stands in front of it. */
function backdropSvg(b: Backdrop) {
  const stars = [[14, 18], [34, 74], [52, 12], [70, 40], [88, 22], [104, 60], [24, 48], [96, 96], [60, 98], [110, 30], [8, 90], [44, 34]]
  const art = b.image && /^\/art\/[\w./-]+$/.test(b.image)
    ? `<rect width="120" height="120" fill="#141824"/><image href="${b.image}" width="120" height="120" preserveAspectRatio="${b.align === 'xMidYMax' ? 'xMidYMax' : 'xMidYMid'} slice"/>`
    : `<rect width="120" height="120" fill="#05030d"/><ellipse cx="78" cy="52" rx="62" ry="46" fill="#5a26a6" opacity=".35"/><ellipse cx="84" cy="48" rx="34" ry="24" fill="#8b4be0" opacity=".3"/>${stars.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 0.9 : 1.4}" fill="#fff"/>`).join('')}`
  return `<g data-backdrop="${b.key}">${art}<ellipse cx="60" cy="116" rx="46" ry="9" fill="#000" opacity=".4"/></g>`
}

/** The chosen border colours the standard frame; a collected frame keeps its own look and gets the colour as an outline. */
function frameSvg(frameArt: string | null | undefined, color: string, border: string | null | undefined) {
  const ink = border ? safeHex(border, '#7d7692') : null, own = frameArt && frameArt !== 'standard-issue' && FRAMES[frameArt]
  return (own || FRAMES['standard-issue'])(color) + (!ink ? '' : own
    ? `<rect x="1.5" y="1.5" width="137" height="137" rx="30" fill="none" stroke="${ink}" stroke-width="3"/>`
    : `<rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="${ink}" stroke-width="12" opacity=".3"/><rect x="6" y="6" width="128" height="128" rx="26" fill="none" stroke="${ink}" stroke-width="6"/>`)
}
/** Frame and backdrop layers for components/character-stage.tsx: the painting when there is one, else the drawing. */
export function FrameArt({ art, id, palette, border, onLost }: { art: string; id?: string; palette?: string | null; border?: string | null; onLost?: (src: string) => void }) {
  const painted = id ? frameArtPath(id) : undefined
  if (painted) return <img className="painted-frame" src={painted} data-src={painted} onError={onLost && (() => onLost(painted))} alt="" decoding="async" />
  return <Svg html={svg(frameSvg(art, paletteHex(palette), border), '0 0 140 140')} />
}
export function BackgroundArt({ art, id, onLost }: { art: string; id?: string; onLost?: (src: string) => void }) {
  const painted = id ? backgroundArtPath(id) : undefined
  if (painted) return <img src={painted} data-src={painted} onError={onLost && (() => onLost(painted))} alt="" decoding="async" />
  return <Svg html={svg((BACKGROUNDS[art] ?? BACKGROUNDS['holding-cell'])(), '0 0 120 120')} />
}

/** Layered crawler portrait: background → race portrait → frame and border → headwear → accessory badge. */
export function Avatar({ raceArt, palette, border, frameArt, backgroundArt, backdrop, headwear, accessory, size = 120, label, appearance }: AvatarProps) {
  const color = paletteHex(palette)
  const bg = backdrop ? backdropSvg(backdrop) : (BACKGROUNDS[backgroundArt ?? ''] ?? BACKGROUNDS['holding-cell'])()
  // Equipment docks preserve independent cosmetics without obscuring nonhuman heads.
  const hat = headwear ? `<g data-slot="headwear" transform="translate(106 12)"><circle cx="12" cy="12" r="14" fill="#1d1730" stroke="${INK}" stroke-width="2.5"/><g transform="translate(1 1) scale(.34)">${glyphSvg(str(headwear.data?.glyph, 'cap'), safeHex(headwear.data?.color, '#8b5cf6'), '#ffd23f')}</g></g>` : ''
  const acc = accessory ? `<g transform="translate(98 92)"><circle cx="16" cy="16" r="17" fill="#1d1730" stroke="${INK}" stroke-width="3"/><g transform="translate(2 2) scale(.44)">${glyphSvg(str(accessory.data?.glyph, 'badge'), safeHex(accessory.data?.color, '#8b5cf6'), '#ffd23f')}</g></g>` : ''
  const frame = frameSvg(frameArt, color, border)
  const html = svg(`<defs><clipPath id="avclip"><rect x="10" y="10" width="120" height="120" rx="22"/></clipPath></defs><g clip-path="url(#avclip)"><g transform="translate(10 10)">${bg}${portraitLayer(raceArt, color, appearance, size)}</g></g>${frame}${hat}${acc}`, '0 0 140 140')
  const image = backdrop?.image && bg.match(/<image [^>]*>/)?.[0]
  const swaps = [...portraitSwaps(raceArt, color, appearance, typeof size === 'number' ? size : 120), ...(image ? [{ src: backdrop!.image!, from: image, to: '' }] : [])]
  return <SafeArt size={size} className="avatar" swaps={swaps} label={(label ?? 'Crawler portrait') + (headwear ? ' · Headwear: '+headwear.name : '') + (accessory ? ' · Accessory: '+accessory.name : '')} html={html} />
}

/** The drawn character alone, without a frame or background, for when no painting is available. */
export function DrawnPortrait({ raceArt, palette, appearance }: { raceArt?: string | null; palette?: string | null; appearance?: string | null }) {
  return <Svg className="drawn-portrait" html={svg(portraitLayer(raceArt, paletteHex(palette), appearance, 120, true), '0 0 120 120')} />
}

export function Portrait({ raceArt, palette = 'violet', size = 96, appearance }: { raceArt: string | null; palette?: string; size?: number; appearance?: string | null }) {
  return <SafeArt size={size} swaps={portraitSwaps(raceArt, paletteHex(palette), appearance, size)} html={svg(`<rect width="120" height="120" rx="18" fill="#241d33"/>${portraitLayer(raceArt, paletteHex(palette), appearance, size)}`, '0 0 120 120')} />
}

export function SystemFace({ expression = 'smug', size = 120, accent }: { expression?: string; size?: number; accent?: string }) {
  return <Svg size={size} className="system-face" label={`H.A.L.L. Monitor looking ${expression}`} html={svg(systemFaceSvg(expression, safeHex(accent, '#5ee06b')), '0 0 160 140')} />
}

export function FloorScene({ floor, size = '100%' }: { floor: ContentLike; size?: number | string }) {
  const painted = paintedArt(floor.id)
  if (painted) return <span className="art floor-scene" style={{ width: size }}><img src={painted} width={416} height={208} alt={floor.name + ' environment'} loading="lazy" /></span>
  const d = floor.data ?? {}
  const props = Array.isArray(d.props) ? (d.props as unknown[]).map(p => str(p)).slice(0, 4) : []
  return <span className="art floor-scene" style={{ width: size }} role="img" aria-label={`${floor.name} environment`} dangerouslySetInnerHTML={{ __html: svg(floorSvg({ wall: safeHex(d.wall, '#3a4a6a'), glow: safeHex(d.glow, '#3fa7ff'), props, number: Number(d.number) || 1 }), '0 0 240 120') }} />
}

export function RarityBadge({ rarity }: { rarity?: string | null }) {
  if (!rarity) return null
  const r = RARITY[rarity as Rarity]
  return <span className={`rarity-badge rarity-${rarity}`} style={{ ['--rc' as string]: r?.color }}>{r?.label ?? rarity}</span>
}

export function Corp() {
  return <Svg size={28} label="Glimmerdyne logo" html={svg(`<path d="M32 4 L58 32 L32 60 L6 32 Z" fill="#ffcc33" stroke="${INK}" stroke-width="3.5"/><path d="M32 16 L46 32 L32 48 L18 32 Z" fill="#1d1730"/><circle cx="32" cy="32" r="5" fill="#b46bff"/>`, '0 0 64 64')} />
}
