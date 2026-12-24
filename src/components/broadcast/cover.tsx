// A record sleeve drawn from the song's own title and artist: the same song always looks the same. Nothing is loaded from
// a video site (its thumbnails would tell that site which student opened the page), so there is nothing to track or embed.
const PALETTES = [['#ff5fa2', '#5b2bd6', '#ffd23f'], ['#3fa7ff', '#122b6b', '#5ee06b'], ['#ff8a1f', '#6b1230', '#ffe08a'], ['#5ee06b', '#0d4f4a', '#8fe3ff'], ['#b46bff', '#1d1147', '#ff9ec7'], ['#ffd23f', '#7a2f0b', '#ff6b6b']]
export function SongCover({ title, artist }: { title: string; artist: string }) {
  let h = 7
  for (const c of title + '|' + artist) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0
  const [a, b, c] = PALETTES[h % PALETTES.length], turn = h % 360
  return (
    <svg className="sotw-cover" viewBox="0 0 120 120" aria-hidden="true">
      <rect width="120" height="120" rx="10" fill={b} />
      <g transform={`rotate(${turn} 60 60)`} fill={a} opacity=".55">{Array.from({ length: 8 }, (_, i) => <path key={i} d="M60 60 L52 -40 L68 -40 Z" transform={`rotate(${i * 45} 60 60)`} />)}</g>
      <circle cx="60" cy="60" r="42" fill="#0c0a14" />
      {[37, 31, 25].map(r => <circle key={r} cx="60" cy="60" r={r} fill="none" stroke="#fff" strokeOpacity=".16" />)}
      <circle cx="60" cy="60" r="16" fill={c} /><circle cx="60" cy="60" r="3.5" fill="#0c0a14" />
    </svg>
  )
}
