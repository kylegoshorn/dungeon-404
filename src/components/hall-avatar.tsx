// H.A.L.L. Monitor, the mascot. An original character: a floating, slightly over-engineered hallway monitor
// with a CRT face, an antenna, side vents and a Glimmerdyne badge. Eight emotional states, a blink, a speaking
// mouth that animates only while H.A.L.L. talks, and two special modes (malfunction and dramatic).
// Pure SVG + CSS (src/components/hall-avatar.css). Every animation stops with reduced motion or quiet mode.
import { useId } from 'react'
import './hall-avatar.css'
import { HALL_MOODS, type HallMood } from '@/lib/hall/look'

export { HALL_MOODS, type HallMood }

type Palette = { a: string; b: string; label: string }
const PALETTE: Record<HallMood, Palette> = {
  neutral: { a: '#8fe3ff', b: '#3fb5e8', label: 'calm' },
  amused: { a: '#7fe0b5', b: '#2fbf86', label: 'amused' },
  excited: { a: '#ffd36a', b: '#ff9f43', label: 'excited' },
  disappointed: { a: '#9fb0e6', b: '#6a7bbd', label: 'disappointed' },
  suspicious: { a: '#c9a0ff', b: '#8f6cf0', label: 'suspicious' },
  shocked: { a: '#ff9a8a', b: '#ff5f6d', label: 'shocked' },
  malfunctioning: { a: '#4fe3d0', b: '#ff4f8b', label: 'malfunctioning' },
  dramatic: { a: '#ffb347', b: '#ff5a3c', label: 'in dramatic announcement mode' },
}

const L = 76, R = 124, EY = 84 // eye centres

function Eyes({ mood, a }: { mood: HallMood; a: string }) {
  switch (mood) {
    case 'amused':
      return <g fill="none" stroke={a} strokeWidth="6" strokeLinecap="round"><path d={`M${L - 11} ${EY + 4} Q${L} ${EY - 9} ${L + 11} ${EY + 4}`} /><path d={`M${R - 11} ${EY + 4} Q${R} ${EY - 9} ${R + 11} ${EY + 4}`} /></g>
    case 'excited':
      return <g>{[L, R].map(x => <g key={x}><circle cx={x} cy={EY} r="12" fill={a} /><circle cx={x + 4} cy={EY - 4} r="3.6" fill="#fff" opacity=".9" /><path d={`M${x - 15} ${EY - 17} l5 5 M${x + 15} ${EY - 17} l-5 5`} stroke={a} strokeWidth="3" strokeLinecap="round" /></g>)}</g>
    case 'disappointed':
      return <g stroke={a} strokeLinecap="round"><path d={`M${L - 11} ${EY - 10} L${L + 9} ${EY - 6} M${R + 11} ${EY - 10} L${R - 9} ${EY - 6}`} strokeWidth="4" /><path d={`M${L - 10} ${EY + 3} Q${L} ${EY + 9} ${L + 10} ${EY + 3}`} fill="none" strokeWidth="6" /><path d={`M${R - 10} ${EY + 3} Q${R} ${EY + 9} ${R + 10} ${EY + 3}`} fill="none" strokeWidth="6" /></g>
    case 'suspicious':
      return <g fill={a}><rect x={L - 9} y={EY - 2} width="22" height="7" rx="3.5" /><rect x={R - 7} y={EY - 6} width="20" height="12" rx="6" /><path d={`M${L - 12} ${EY - 10} L${L + 14} ${EY - 6}`} stroke={a} strokeWidth="4" strokeLinecap="round" /><path d={`M${R - 10} ${EY - 16} L${R + 14} ${EY - 12}`} stroke={a} strokeWidth="4" strokeLinecap="round" /></g>
    case 'shocked':
      return <g>{[L, R].map(x => <g key={x}><circle cx={x} cy={EY} r="13" fill="none" stroke={a} strokeWidth="5" /><circle cx={x} cy={EY} r="3.5" fill={a} /></g>)}<path d={`M${L - 12} ${EY - 22} l20 -3 M${R + 12} ${EY - 22} l-20 -3`} stroke={a} strokeWidth="3.5" strokeLinecap="round" /></g>
    case 'malfunctioning':
      return <g><path d={`M${L - 9} ${EY - 9} l18 18 M${L + 9} ${EY - 9} l-18 18`} stroke="#ff4f8b" strokeWidth="6" strokeLinecap="round" /><rect x={R - 10} y={EY - 10} width="20" height="20" fill={a} /><rect x={R - 14} y={EY + 2} width="10" height="4" fill="#ff4f8b" /><rect x={L + 4} y={EY + 12} width="14" height="3" fill={a} opacity=".7" /></g>
    case 'dramatic':
      return <g fill={a}><path d={`M${L - 14} ${EY - 4} L${L + 12} ${EY - 10} L${L + 10} ${EY + 6} Z`} /><path d={`M${R + 14} ${EY - 4} L${R - 12} ${EY - 10} L${R - 10} ${EY + 6} Z`} /><path d={`M${L - 16} ${EY - 16} L${L + 14} ${EY - 20} M${R + 16} ${EY - 16} L${R - 14} ${EY - 20}`} stroke={a} strokeWidth="4" strokeLinecap="round" /></g>
    default:
      return <g fill={a}><rect x={L - 8} y={EY - 11} width="16" height="22" rx="8" /><rect x={R - 8} y={EY - 11} width="16" height="22" rx="8" /><circle cx={L + 3} cy={EY - 5} r="2.6" fill="#fff" opacity=".85" /><circle cx={R + 3} cy={EY - 5} r="2.6" fill="#fff" opacity=".85" /></g>
  }
}

function Mouth({ mood, a }: { mood: HallMood; a: string }) {
  const p = { fill: 'none', stroke: a, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  switch (mood) {
    case 'amused': return <path d="M82 112 Q100 124 118 110" {...p} />
    case 'excited': return <path d="M78 108 Q100 132 122 108 Z" fill={a} stroke="none" />
    case 'disappointed': return <path d="M84 118 Q100 108 116 118" {...p} />
    case 'suspicious': return <path d="M86 115 L114 111" {...p} />
    case 'shocked': return <ellipse cx="100" cy="116" rx="8" ry="10" {...p} />
    case 'malfunctioning': return <path d="M80 114 l6 -5 l6 10 l6 -10 l6 10 l6 -10 l6 5" {...p} />
    case 'dramatic': return <path d="M80 112 Q100 104 120 112" {...p} strokeWidth={6} />
    default: return <path d="M86 114 H114" {...p} />
  }
}

/**
 * H.A.L.L.'s face. `speaking` swaps the resting mouth for an animated voice meter. `size` is the rendered
 * width in CSS pixels; the art is vector, so it stays sharp at any size.
 */
export function HallAvatar({ mood = 'neutral', speaking = false, size = 96, decorative = false, className = '' }: {
  mood?: HallMood; speaking?: boolean; size?: number; decorative?: boolean; className?: string
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + mood
  const m: HallMood = HALL_MOODS.includes(mood) ? mood : 'neutral'
  const { a, b, label } = PALETTE[m]
  return (
    <svg className={`hall-avatar mood-${m}${speaking ? ' is-speaking' : ''} ${className}`} viewBox="0 0 200 200" width={size} height={size}
      role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : `H.A.L.L. Monitor, ${label}`}>
      <defs>
        <radialGradient id={`${id}g`} cx="50%" cy="46%" r="52%"><stop offset="0" stopColor={a} stopOpacity=".55" /><stop offset=".55" stopColor={b} stopOpacity=".18" /><stop offset="1" stopColor={b} stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#363247" /><stop offset=".55" stopColor="#1f1c2b" /><stop offset="1" stopColor="#141220" /></linearGradient>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5b5574" /><stop offset=".5" stopColor="#2a2638" /><stop offset="1" stopColor={b} stopOpacity=".7" /></linearGradient>
        <radialGradient id={`${id}scr`} cx="45%" cy="35%" r="80%"><stop offset="0" stopColor={a} stopOpacity=".22" /><stop offset=".6" stopColor="#0b1018" /><stop offset="1" stopColor="#05070b" /></radialGradient>
        <linearGradient id={`${id}spot`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} stopOpacity=".55" /><stop offset="1" stopColor={a} stopOpacity="0" /></linearGradient>
        <clipPath id={`${id}clip`}><rect x="44" y="48" width="112" height="86" rx="20" /></clipPath>
      </defs>

      {m === 'dramatic' && <path className="ha-spot" d="M78 0 L122 0 L178 200 L22 200 Z" fill={`url(#${id}spot)`} opacity=".35" />}
      <circle className="ha-halo" cx="100" cy="96" r="94" fill={`url(#${id}g)`} />

      <g className="ha-float">
        {/* antenna */}
        <path d="M100 34 L100 18" stroke="#5b5574" strokeWidth="4" strokeLinecap="round" />
        <path d="M100 26 L112 14" stroke="#5b5574" strokeWidth="3" strokeLinecap="round" opacity=".7" />
        <circle className="ha-tip" cx="100" cy="14" r="6" fill={a} />
        <circle cx="112" cy="13" r="3" fill="#f2b45a" />

        {/* vents */}
        <rect x="16" y="70" width="18" height="46" rx="8" fill="#1a1724" stroke="#3a3550" strokeWidth="2" />
        <rect x="166" y="70" width="18" height="46" rx="8" fill="#1a1724" stroke="#3a3550" strokeWidth="2" />
        {[80, 90, 100].map(y => <g key={y}><path d={`M21 ${y} h8`} stroke={a} strokeWidth="2" opacity=".55" strokeLinecap="round" /><path d={`M171 ${y} h8`} stroke={a} strokeWidth="2" opacity=".55" strokeLinecap="round" /></g>)}

        {/* shell */}
        <rect x="28" y="32" width="144" height="122" rx="30" fill={`url(#${id}s)`} stroke={`url(#${id}rim)`} strokeWidth="3" />
        <rect x="52" y="37" width="96" height="3" rx="1.5" fill="#f2b45a" opacity=".85" />
        <path d="M40 140 Q100 152 160 140" stroke="#000" strokeOpacity=".35" strokeWidth="6" fill="none" strokeLinecap="round" />

        {/* screen */}
        <rect x="44" y="48" width="112" height="86" rx="20" fill={`url(#${id}scr)`} stroke="#0a0c12" strokeWidth="3" />
        <g clipPath={`url(#${id}clip)`}>
          <g className="ha-scan" opacity=".1">{Array.from({ length: 15 }, (_, i) => <path key={i} d={`M44 ${51 + i * 6} H156`} stroke={a} strokeWidth="1" />)}</g>
          <g className="ha-face">
            <g className="ha-eyes"><Eyes mood={m} a={a} /></g>
            <g className="ha-mouth"><Mouth mood={m} a={a} /></g>
            <g className="ha-voice">{[0, 1, 2, 3, 4, 5, 6].map(i => <rect key={i} x={73 + i * 8} y="106" width="5" height="16" rx="2.5" fill={a} style={{ animationDelay: `${(i * 137) % 600 - 600}ms` }} />)}</g>
            {m === 'amused' && <g fill="#ff8fb5" opacity=".5"><ellipse cx="60" cy="104" rx="7" ry="4" /><ellipse cx="140" cy="104" rx="7" ry="4" /></g>}
            {m === 'malfunctioning' && <g className="ha-glitch"><rect x="44" y="70" width="112" height="5" fill="#ff4f8b" opacity=".45" /><rect x="44" y="96" width="112" height="3" fill={a} opacity=".45" /></g>}
            {m === 'suspicious' && <text x="140" y="68" fontSize="16" fontWeight="900" fontFamily="monospace" fill={a} opacity=".8">?</text>}
            {m === 'excited' && <g fill="#fff" opacity=".85"><path d="M58 60 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" /><path d="M142 118 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 l4 -1.5 Z" /></g>}
          </g>
          <path d="M50 52 Q80 46 120 50 L60 92 Z" fill="#fff" opacity=".05" />
        </g>

        {/* badge + status light */}
        <path d="M100 141 l6 6 l-6 6 l-6 -6 Z" fill="#f2b45a" stroke="#0a0c12" strokeWidth="1.5" />
        <circle className="ha-led" cx="150" cy="146" r="3.2" fill={m === 'malfunctioning' ? '#ff4f8b' : '#ef3e4a'} />
        <text x="44" y="150" fontSize="8" fontFamily="monospace" fontWeight="700" fill="#8f89a8" letterSpacing="1">H.A.L.L.</text>

        {/* neck + base */}
        <path d="M86 154 L114 154 L110 166 L90 166 Z" fill="#24202f" stroke="#3a3550" strokeWidth="2" />
      </g>
      <ellipse cx="100" cy="182" rx="46" ry="8" fill="#000" opacity=".35" />
      <ellipse className="ha-ring" cx="100" cy="180" rx="40" ry="6" fill="none" stroke={a} strokeWidth="2" opacity=".6" />
    </svg>
  )
}
