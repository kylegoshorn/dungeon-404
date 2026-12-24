import { PaintedImage } from './painted-image'
import { LootCrate, type BoxLike } from './game-art'
import { paintedArt } from '@/lib/art/painted'
import { sized } from '@/lib/art/sizes'

/** The painted chest for a box, or the approved drawn crate when there is no painting or premium loot is off. */
export function LootChest({ box, size = 140, state = 'closed', premium }: { box: BoxLike; size?: number; state?: 'closed' | 'open' | 'shaking'; premium: boolean }) {
  const key = premium && box.id ? box.id.replace(/^box-/, 'chest-') : null
  const src = key ? paintedArt(state === 'open' ? `${key}-open` : key) : undefined
  if (!src) return <LootCrate box={box} size={size} state={state} />
  return <PaintedImage className={`lootcrate lootchest is-${state}`} src={sized(src, size)} size={size} alt={box.name ?? 'Loot container'} fallback={<LootCrate box={box} size={size} state={state} />} />
}
