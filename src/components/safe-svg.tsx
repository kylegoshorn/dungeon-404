'use client'
// A drawing that contains paintings (the small portrait in the page header, lists and dialogs). Safari shows a broken
// picture when an SVG <image> does not arrive, and SVG images report nothing after the page has loaded. So each painting is
// asked for once more from here: the answer comes from the browser's cache, or tells us that it is lost. A lost painting is
// replaced by its next choice, in the end by the approved drawing.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

/** `from` is a piece of the markup that shows the painting `src`; `to` is what replaces it when `src` is lost. */
export type Swap = { src: string; from: string; to: string }
export const applySwaps = (html: string, swaps: readonly Swap[], lost: readonly string[]) =>
  swaps.reduce((h, s) => lost.includes(s.src) ? h.replace(s.from, () => s.to) : h, html)

export function SafeSvg({ html, swaps, className, style, label }: { html: string; swaps: readonly Swap[]; className: string; style?: CSSProperties; label?: string }) {
  const [lost, setLost] = useState<readonly string[]>([])
  const box = useRef<HTMLSpanElement>(null)
  const shown = useMemo(() => applySwaps(html, swaps, lost), [html, swaps, lost])
  useEffect(() => {
    const el = box.current, arrived = new Set<string>(), timers: ReturnType<typeof setTimeout>[] = []
    const drop = (src: string) => setLost(l => l.includes(src) ? l : [...l, src])
    // What happens from now on, the drawing reports itself (these events do not bubble, so they are caught on the way down).
    const seen = (e: Event) => { const src = (e.target as Element).getAttribute?.('href'); if (!src) return; if (e.type === 'load') arrived.add(src); else if (swaps.some(s => s.src === src)) drop(src) }
    el?.addEventListener('load', seen, true); el?.addEventListener('error', seen, true)
    const probes = swaps.filter(s => shown.includes(`"${s.src}"`)).map(({ src }) => {
      const i = new Image()
      i.onerror = () => drop(src)
      i.src = src
      // Not in the cache, so the drawing has not shown it yet. If it stays without it although the file is here now, its
      // own request had failed earlier: let it ask once more. A drawing that is still loading is left alone.
      if (!i.complete) i.onload = () => { timers.push(setTimeout(() => { if (!arrived.has(src)) for (const im of el?.querySelectorAll('image') ?? []) if (im.getAttribute('href') === src) im.setAttribute('href', src) }, 1000)) }
      return i
    })
    return () => { el?.removeEventListener('load', seen, true); el?.removeEventListener('error', seen, true); timers.forEach(clearTimeout); for (const i of probes) i.onerror = i.onload = null }
  }, [shown, swaps])
  return <span ref={box} className={className} style={style} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} dangerouslySetInnerHTML={{ __html: shown }} />
}
