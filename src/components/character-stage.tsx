'use client'
// The reusable character composition: background → aura → platform → painted equipment behind → portrait → painted
// equipment in front → floating artifact → companion → frame → badges for everything without a painting made for this body. Positions come from lib/art/stage/compose.ts; this file only draws them.
//
// Pictures of fitted equipment appear together: lib/art/stage/outfit.ts decides what is visible while some are still loading.
//
// Safari rules (docs/premium-collections/PERFORMANCE.md): plain <img> layers, no filter anywhere, only transform and
// opacity are animated, movement stops while the stage is off screen and under Reduce Motion.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DrawnPortrait, ContentArt, FrameArt, BackgroundArt, type ContentLike } from './art'
import { backgroundArtPath, crawlerPortraitPath, frameArtPath, paintedArt } from '@/lib/art/painted'
import { sized } from '@/lib/art/sizes'
import { compose, zOf, type Placed, type StageInput } from '@/lib/art/stage/compose'
import { filesOf, sameOutfit, visibleOutfit, type Outfit } from '@/lib/art/stage/outfit'
import { anchorsFor, portraitId } from '@/lib/art/stage/anchors'
import { RARITY, type Rarity } from '@/lib/art/kit'
import { AURAS, PLATFORMS } from '@/lib/art/stage/effects'
import type { Backdrop } from '@/lib/art/customize'
import type { EquippedArt } from '@/lib/art/stage/equipped'
import './character-stage.css'

export type StageLook = {
  raceArt?: string | null; appearance?: string | null; palette?: string | null; border?: string | null
  frame?: ContentLike | null; background?: ContentLike | null; backdrop?: Backdrop | null
  headwear?: ContentLike | null; accessory?: ContentLike | null; tool?: ContentLike | null; artifact?: ContentLike | null; companion?: ContentLike | null
  aura?: string | null; platform?: string | null
}
type Props = StageLook & { layout?: 'card' | 'hero'; size?: number | string; /** Displayed width in CSS pixels, to pick the right file size. */ pixels?: number; label?: string; /** Another painting of the same crawler, for example an evolution stage. */ portrait?: string; /** Preview tools only: paintings that are not in the game yet. */ equipped?: EquippedArt; children?: ReactNode }

const ringOf = (i: { rarity?: string | null }) => (RARITY[i.rarity as Rarity] ?? RARITY.common).color
const pct = (n: number) => `${n}%`
export function CharacterStage({ layout = 'card', size = '100%', pixels = 360, label, portrait: own, equipped, children, ...look }: Props) {
  const box = useRef<HTMLDivElement>(null)
  // Pictures that did not arrive (weak Wi-Fi). The character falls back to its other file size, then to the drawn portrait;
  // a lost item falls back to its badge. Nobody ever sees an empty stage.
  const [lost, setLost] = useState<readonly string[]>([])
  const miss = (src: string) => setLost(l => l.includes(src) ? l : [...l, src])
  // Pictures that are loaded and decoded, so all of them can appear in the same frame.
  const [ready, setReady] = useState<readonly string[]>([]), [shown, setShown] = useState<Outfit | null>(null)
  const arrive = (el: HTMLImageElement, src: string) => { const done = () => { if (el.naturalWidth) setReady(l => l.includes(src) ? l : [...l, src]) }; el.decode().then(done, done); setTimeout(done, 1500) }
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => { el.dataset.live = e.isIntersecting ? 'yes' : 'no' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const wanted = own ?? crawlerPortraitPath(look.raceArt, look.appearance)
  const plain = wanted && [sized(wanted, pixels), wanted, sized(wanted, 1)].find(f => !lost.includes(f)), path = plain ? wanted : undefined
  const aura = AURAS.find(a => a.key === look.aura && a.key !== 'none')
  // A shoulders-up portrait has no feet to stand on, so it shows no platform.
  const platform = anchorsFor(portraitId(path) ?? '')?.bust ? undefined : PLATFORMS.find(p => p.key === look.platform && p.key !== 'none')
  const c = compose({ portrait: portraitId(path), headwear: look.headwear, accessory: look.accessory, tool: look.tool, artifact: look.artifact, companion: layout === 'card' ? look.companion : null, art: paintedArt, equipped, usable: s => !lost.includes(s), layout, raised: !!platform } satisfies StageInput)
  const src = c.body ? sized(c.body, pixels) : plain
  const isWorn = (p: Placed) => p.layer !== 'floating' && p.layer !== 'companion'
  const next: Outfit = { at: [portraitId(path), c.portrait.left, c.portrait.top, c.portrait.width].join(), portrait: src, full: c.body ?? src, worn: c.placed.filter(isWorn).map(p => ({ ...p, file: sized(p.src, pixels) })) }
  // The stand-in is the normal portrait: the large one if it is here already, else the small one, which the header of every page shows as well.
  const standIn = wanted && [...(plain && ready.includes(plain) ? [plain] : []), sized(wanted, 1), sized(wanted, pixels), wanted].find(f => !lost.includes(f))
  const { now, waits, complete } = visibleOutfit(next, shown, ready, standIn)
  if (waits && complete && !sameOutfit(shown, next)) setShown(next)
  const both = now === next ? [next] : [now, next], hidden = { opacity: 0, pointerEvents: 'none' } as const
  const portraits = [...new Map(both.filter(o => o.portrait).map(o => [o.portrait!, o.full!]))], fitted = [...new Map(both.flatMap(o => o.worn).map(w => [w.file, w])).values()]
  // A picture that arrived or failed before this code was looking is found here.
  const expected = filesOf(next).join()
  useEffect(() => { for (const i of box.current?.querySelectorAll<HTMLImageElement>('img[data-src]') ?? []) if (i.complete) { if (!i.naturalWidth) miss(i.dataset.src!); else if (i.dataset.fit) arrive(i, i.dataset.fit) } }, [expected])
  const worn = [look.headwear, look.accessory, look.tool, look.artifact, look.companion].filter(Boolean).map(i => i!.name)
  const image = look.backdrop?.image
  const here = (path: string | null | undefined) => path && !lost.includes(path) ? path : undefined
  const auraArt = here(aura?.image), platformArt = here(platform?.image)
  const bare = layout === 'hero'
  return <div ref={box} className={`cst cst-${layout}`} style={{ width: size, ['--ink' as string]: look.border ?? '#7d7692' }} role="img" aria-label={[label ?? 'Crawler', ...worn].join(' · ')}>
    <div className="cst-scene">
      {!bare && <div className={`cst-bg${look.backdrop ? ' scene-' + look.backdrop.key : ''}`} style={{ zIndex: zOf('background') }}>
        {look.backdrop ? here(image) && <img src={image!} data-src={image!} onError={() => miss(image!)} alt="" decoding="async" style={{ objectPosition: look.backdrop.align === 'xMidYMax' ? '50% 100%' : '50% 50%' }} /> : <BackgroundArt art={String(look.background?.data?.art ?? '')} id={here(backgroundArtPath(look.background?.id ?? '')) && look.background?.id} onLost={miss} />}
      </div>}
      {aura && <span className={`cst-aura aura-${aura.key}`} style={{ zIndex: zOf('aura'), left: pct(c.base.x), ['--aura' as string]: aura.color, ['--aura2' as string]: aura.accent }}>{auraArt ? <img src={auraArt} data-src={auraArt} onError={() => miss(auraArt)} alt="" decoding="async" /> : <><i /><i /></>}</span>}
      {platform && <span className={`cst-platform${platformArt ? ' is-painted' : ''}`} style={{ zIndex: zOf('platform'), left: pct(c.base.x), top: pct(c.base.y), ['--plat' as string]: platform.color }}>{platformArt && <img src={platformArt} data-src={platformArt} onError={() => miss(platformArt)} alt="" decoding="async" />}</span>}
      {!platform && !bare && <span className="cst-shadow" style={{ zIndex: zOf('platform'), left: pct(c.base.x), top: pct(c.base.y) }} />}
      {portraits.map(([file, full]) => <img key={file} className="cst-portrait" data-src={full} data-fit={file} onLoad={e => arrive(e.currentTarget, file)} onError={() => miss(full)} src={file} alt="" decoding={waits ? 'sync' : 'async'} style={{ zIndex: zOf('portrait'), left: pct(c.portrait.left), top: pct(c.portrait.top), width: pct(c.portrait.width), ...(file === now.portrait ? {} : hidden) }} />)}
      {!now.portrait && <span className="cst-portrait cst-vector" style={{ zIndex: zOf('portrait'), left: pct(c.portrait.left), top: pct(c.portrait.top), width: pct(c.portrait.width) }}><DrawnPortrait raceArt={look.raceArt} appearance={look.appearance} palette={look.palette} /></span>}
      {fitted.map(p => <img key={p.src} data-slot={p.slot} data-item={p.item.id} data-src={p.src} data-fit={p.file} onLoad={e => arrive(e.currentTarget, p.file)} onError={() => miss(p.src)} className={`cst-item cst-${p.layer}`} src={p.file} alt="" decoding="sync"
        style={{ zIndex: zOf(p.layer), left: pct(p.left), top: pct(p.top), width: pct(p.width), ['--at' as string]: `translate(-${p.x}%,-${p.y}%)`, ...(now.worn.some(w => w.file === p.file) ? {} : hidden) } as CSSProperties} />)}
      {c.placed.filter(p => !isWorn(p)).map(p => p.layer === 'floating' ? <span key={p.slot} className="cst-item cst-floating" style={{ zIndex: zOf(p.layer), left: pct(p.left), top: pct(p.top), width: pct(p.width), ['--at' as string]: 'translate(-50%,-50%)', ['--rc' as string]: ringOf(p.item) }}><i /><img data-slot={p.slot} data-item={p.item.id} data-src={p.src} onError={() => miss(p.src)} src={p.src} alt="" decoding="async" /></span>
        : <img key={p.src} data-slot={p.slot} data-item={p.item.id} data-src={p.src} onError={() => miss(p.src)} className={`cst-item cst-${p.layer}`} src={sized(p.src, pixels * p.width / 100)} alt="" decoding="async"
        style={{ zIndex: zOf(p.layer), left: pct(p.left), top: pct(p.top), width: pct(p.width), ['--at' as string]: `translate(-${p.x}%,-${p.y}%)` } as CSSProperties} />)}
      {!bare && look.companion && !here(paintedArt(look.companion.id)) && <span className="cst-item cst-companion" data-slot="companion" style={{ zIndex: zOf('companion'), left: '82%', top: '97%', width: '28%', ['--at' as string]: 'translate(-50%,-90%)' }}><ContentArt item={look.companion} size={pixels * 0.28} drawn /></span>}
      {aura && <span className={`cst-sparks aura-${aura.key}`} style={{ zIndex: zOf('foreground'), ['--aura' as string]: aura.color }} />}
    </div>
    {!bare && <span className="cst-frame" style={{ zIndex: zOf('frame') }}><FrameArt art={String(look.frame?.data?.art ?? 'standard-issue')} id={here(frameArtPath(look.frame?.id ?? '')) && look.frame?.id} onLost={miss} palette={look.palette} border={look.border} /></span>}
    {c.badges.map(b => <span key={b.slot} data-slot={b.slot} data-badge={b.item.id} className={`cst-badge cst-badge-${b.slot}`} style={{ zIndex: zOf('badges'), ['--rc' as string]: ringOf(b.item) }}><ContentArt item={b.item as ContentLike} size="100%" drawn={lost.includes(paintedArt(b.item.id) ?? '')} /></span>)}
    {children}
  </div>
}
