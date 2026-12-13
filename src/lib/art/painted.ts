// Only bundled art keys can become image paths. Studio-created art retains its vector fallback.
import { RACES } from '../content/races.ts'
import { CLASSES } from '../content/classes.ts'
import { FLOORS } from '../content/world.ts'

const paths = new Map([...RACES, ...CLASSES, ...FLOORS].map(({ id }) => [id, `/art/crawl/${id}.webp`]))

export function paintedArt(id: string) {
  return paths.get(id)
}
