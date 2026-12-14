// Original vector game art (Sprint 7): access keycards and loot containers. Vector, so it is sharp on every
// screen with no download cost. Painted replacements can be added later (see ART_MANIFEST.md); until then these
// are the final art, not placeholders. Styles in src/components/game-art.css.
import { useId } from 'react'
import './game-art.css'

// ------------------------------------------------------------------ keycards
export type KeycardKind = 'copper' | 'jade' | 'crystal'
const KEY: Record<KeycardKind, { name: string; tier: string; c1: string; c2: string; c3: string; glow: string; ink: string }> = {
  copper: { name: 'COPPER', tier: 'I', c1: '#ffc39b', c2: '#d9734e', c3: '#7a3519', glow: '#ff9a62', ink: '#3b1a0c' },
  jade: { name: 'JADE', tier: 'II', c1: '#b8ffd9', c2: '#3fc98a', c3: '#145c3c', glow: '#5ef0a8', ink: '#0b3322' },
  crystal: { name: 'CRYSTAL', tier: 'III', c1: '#f4fbff', c2: '#8fd0ff', c3: '#3a6fb0', glow: '#a8e4ff', ink: '#0f2747' },
}

/** An access keycard. Unearned cards render as a dark, locked silhouette (never hidden), so the goal is visible. */
export function Keycard({ kind, earned, size = 120, label = true }: { kind: KeycardKind; earned: boolean; size?: number; label?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + kind + (earned ? 'e' : 'l')
  const k = KEY[kind]
  const w = size, h = Math.round(size * 0.66)
  return (
    <svg className={`keycard kc-${kind}${earned ? ' is-earned' : ' is-locked'}`} viewBox="0 0 160 106" width={w} height={h} role="img"
      aria-label={`${k.name.charAt(0)}${k.name.slice(1).toLowerCase()} keycard, ${earned ? 'earned' : 'not yet earned'}`}>
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={k.c1} /><stop offset=".45" stopColor={k.c2} /><stop offset="1" stopColor={k.c3} /></linearGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ff8fd0" stopOpacity="0" /><stop offset=".3" stopColor="#ff8fd0" stopOpacity=".55" /><stop offset=".5" stopColor="#8fe3ff" stopOpacity=".6" /><stop offset=".7" stopColor="#ffe08a" stopOpacity=".55" /><stop offset="1" stopColor="#ffe08a" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}chip`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff2b8" /><stop offset=".5" stopColor="#e0b24a" /><stop offset="1" stopColor="#8a6418" /></linearGradient>
        <filter id={`${id}glow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5" /></filter>
        <clipPath id={`${id}c`}><rect x="6" y="6" width="148" height="94" rx="12" /></clipPath>
      </defs>
      {earned && <rect className="kc-aura" x="8" y="10" width="144" height="90" rx="14" fill={k.glow} opacity=".45" filter={`url(#${id}glow)`} />}
      {earned ? (
        <g>
          <rect x="6" y="6" width="148" height="94" rx="12" fill={`url(#${id}m)`} stroke={k.c3} strokeWidth="2" />
          <g clipPath={`url(#${id}c)`}>
            <path className="kc-holo" d="M60 0 L96 0 L56 106 L20 106 Z" fill={`url(#${id}h)`} opacity=".8" />
            <path d="M6 70 H154 V100 H6 Z" fill="#000" opacity=".16" />
            {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${6 + i * 30} 6 l-30 94`} stroke="#fff" strokeOpacity=".06" strokeWidth="10" />)}
          </g>
          <rect x="18" y="26" width="30" height="24" rx="4" fill={`url(#${id}chip)`} stroke="#6b4a10" strokeWidth="1" />
          <path d="M18 34 h10 M18 42 h10 M38 34 h10 M38 42 h10 M33 26 v24" stroke="#6b4a10" strokeWidth="1" opacity=".7" />
          <circle cx="140" cy="20" r="5.5" fill="#0d0b14" opacity=".55" />
          <path d="M128 52 l12 -12 l12 12 l-12 12 Z" fill="none" stroke={k.ink} strokeWidth="2.5" opacity=".75" />
          <path d="M140 46 l6 6 l-6 6 l-6 -6 Z" fill={k.ink} opacity=".75" />
          {label && <>
            <text x="18" y="70" fontFamily="var(--f-display, sans-serif)" fontWeight="700" fontSize="15" letterSpacing="2" fill={k.ink}>{k.name}</text>
            <text x="18" y="86" fontFamily="var(--f-mono, monospace)" fontWeight="700" fontSize="7.5" letterSpacing="1.1" fill={k.ink} opacity=".75">ACCESS · CLEARANCE {k.tier}</text>
            <text x="18" y="18" fontFamily="var(--f-mono, monospace)" fontWeight="700" fontSize="6.5" letterSpacing="1.4" fill={k.ink} opacity=".6">GLIMMERDYNE · D404</text>
          </>}
        </g>
      ) : (
        <g>
          <rect x="6" y="6" width="148" height="94" rx="12" fill="#14121c" stroke={k.c2} strokeOpacity=".45" strokeWidth="2" strokeDasharray="6 5" />
          <rect x="18" y="26" width="30" height="24" rx="4" fill="none" stroke="#3a3550" strokeWidth="1.5" />
          <g transform="translate(80 50)" stroke={k.c2} strokeOpacity=".7" fill="none" strokeWidth="3" strokeLinecap="round">
            <rect x="-10" y="-2" width="20" height="16" rx="3" fill="#1c1928" />
            <path d="M-6 -2 v-5 a6 6 0 0 1 12 0 v5" />
          </g>
          {label && <text x="80" y="88" textAnchor="middle" fontFamily="var(--f-mono, monospace)" fontWeight="700" fontSize="8" letterSpacing="2" fill={k.c2} opacity=".7">{k.name} · LOCKED</text>}
        </g>
      )}
    </svg>
  )
}

// ------------------------------------------------------------------ loot containers
export type BoxLike = { id?: string; tier?: number; color?: string; label?: string; name?: string }
const TIER_STYLE: Record<number, { trim: string; strap: boolean; hazard: boolean; ribbon: boolean; ornate: boolean; marker: boolean }> = {
  1: { trim: '#c9cfdb', strap: true, hazard: false, ribbon: false, ornate: false, marker: false },
  2: { trim: '#c9cfdb', strap: true, hazard: false, ribbon: false, ornate: false, marker: true },
  3: { trim: '#e8f2ff', strap: false, hazard: false, ribbon: true, ornate: false, marker: false },
  4: { trim: '#ffd23f', strap: false, hazard: true, ribbon: false, ornate: false, marker: false },
  5: { trim: '#fff1b8', strap: false, hazard: false, ribbon: false, ornate: true, marker: false },
  6: { trim: '#ffd6e6', strap: false, hazard: false, ribbon: true, ornate: true, marker: false },
}
const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.replace('#', ''), 16)
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + (amt < 0 ? c * amt : (255 - c) * amt))))
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('')
}

/**
 * A loot container in three-quarter view. Tier decides the trim (straps, marker scrawl, ribbon, hazard stripes,
 * gilded corners). `state="open"` lifts the lid and releases a beam in the box colour.
 */
export function LootCrate({ box, size = 140, state = 'closed', title }: { box: BoxLike; size?: number; state?: 'closed' | 'open' | 'shaking'; title?: string }) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const base = /^#[0-9a-f]{6}$/i.test(box.color ?? '') ? box.color! : '#9aa3b5'
  const tier = Math.min(6, Math.max(1, box.tier ?? 1))
  const st = TIER_STYLE[tier]
  // Unique per instance AND per look, so separately rendered trees can never share a gradient by accident.
  const id = `${rawId}t${tier}${base.slice(1)}${state[0]}`
  const front = shade(base, -0.25), side = shade(base, -0.5), top = shade(base, 0.12), dark = shade(base, -0.72)
  const open = state === 'open'
  return (
    <svg className={`lootcrate tier-${tier} is-${state}`} viewBox="0 0 200 190" width={size} height={Math.round(size * 0.95)} role="img" aria-label={title ?? box.name ?? 'Loot container'}>
      <defs>
        <radialGradient id={`${id}g`} cx="50%" cy="60%" r="50%"><stop offset="0" stopColor={shade(base, 0.4)} stopOpacity=".55" /><stop offset="1" stopColor={base} stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}beam`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={shade(base, 0.6)} stopOpacity=".95" /><stop offset="1" stopColor={shade(base, 0.6)} stopOpacity="0" /></linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={front} /><stop offset="1" stopColor={shade(base, -0.42)} /></linearGradient>
        <pattern id={`${id}hz`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="14" fill="#ffd23f" /><rect x="7" width="7" height="14" fill="#1b1128" /></pattern>
      </defs>
      <ellipse className="lc-aura" cx="100" cy="120" rx="96" ry="70" fill={`url(#${id}g)`} />
      <ellipse cx="100" cy="172" rx="72" ry="10" fill="#000" opacity=".4" />
      {open && <path className="lc-beam" d="M58 78 L142 78 L176 0 L24 0 Z" fill={`url(#${id}beam)`} />}
      <g className="lc-body">
        {/* side */}
        <path d="M150 84 L178 70 L178 142 L150 162 Z" fill={side} stroke={dark} strokeWidth="2.5" strokeLinejoin="round" />
        {/* front */}
        <path d="M30 84 L150 84 L150 162 L30 162 Z" fill={`url(#${id}f)`} stroke={dark} strokeWidth="2.5" strokeLinejoin="round" />
        {st.hazard && <rect x="30" y="140" width="120" height="14" fill={`url(#${id}hz)`} opacity=".9" />}
        {st.strap && <g fill={shade(base, -0.55)} opacity=".9"><rect x="52" y="84" width="12" height="78" /><rect x="116" y="84" width="12" height="78" /><path d="M156 81 l10 -5 v72 l-10 7 Z" /></g>}
        {st.ribbon && <g><rect x="84" y="84" width="12" height="78" fill={st.trim} opacity=".9" /><path d="M150 84 l28 -14" stroke={st.trim} strokeWidth="10" opacity=".8" /></g>}
        {st.ornate && <g fill={st.trim} stroke={dark} strokeWidth="1.5"><path d="M30 84 h18 l-18 18 Z" /><path d="M150 84 h-18 l18 18 Z" /><path d="M30 162 h18 l-18 -18 Z" /><path d="M150 162 h-18 l18 -18 Z" /><circle cx="90" cy="124" r="13" /><path d="M90 114 l7 10 l-7 10 l-7 -10 Z" fill={base} /></g>}
        {/* label plate */}
        {!st.ornate && <g><rect x="66" y="108" width="48" height="24" rx="4" fill="#f4f1ea" stroke={dark} strokeWidth="2" /><text x="90" y="124.5" textAnchor="middle" fontFamily="var(--f-mono, monospace)" fontSize="10" fontWeight="800" fill="#1b1128">{(box.label ?? '').slice(0, 7)}</text></g>}
        {st.marker && <text x="104" y="104" fontFamily="'Comic Sans MS', 'Marker Felt', cursive" fontSize="14" fill="#1b1128" transform="rotate(-8 104 104)">better</text>}
        {/* lid */}
        <g className="lc-lid" style={open ? { transform: 'translate(-6px, -34px) rotate(-14deg)' } : undefined}>
          <path d="M22 70 L158 70 L186 56 L50 56 Z" fill={top} stroke={dark} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M22 70 L158 70 L158 86 L22 86 Z" fill={shade(base, -0.12)} stroke={dark} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M158 70 L186 56 L186 72 L158 86 Z" fill={shade(base, -0.45)} stroke={dark} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M26 73 H154" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
          {st.ornate && <path d="M22 70 L158 70 L158 86 L22 86 Z" fill="none" stroke={st.trim} strokeWidth="3" />}
          <rect x="82" y="82" width="16" height="14" rx="3" fill={st.trim} stroke={dark} strokeWidth="2" />
        </g>
        {/* seam light: hints at the contents without revealing rarity */}
        {!open && <path className="lc-seam" d="M30 86 H150" stroke={shade(base, 0.7)} strokeWidth="3" opacity=".8" />}
      </g>
    </svg>
  )
}

/** Rarity order used for presentation (lighting, suspense length, card frames). */
export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'] as const
