// The artwork production queue: every painting worth ordering, in order of importance, with its exact prompt, file name and
// rules. scripts/premium/art-production.ts writes it to art-production/queue.json, which the importer and the Artwork
// Production Center read. Nothing here adds an item, a rarity or a loot row: every equipped piece names an existing live item.
import { EXPANSIONS } from '../../collections/seasonal.ts'
import { libraryRows } from '../../content/library.ts'

export const PRIORITIES = [
  { n: 1, name: 'Viking helmet pilot', why: 'Proves the method on four very different bodies. Nothing else should be ordered before these four are approved.' },
  { n: 2, name: 'High-impact hats, helmets and crowns', why: 'The rarest and most recognizable headwear on the four pilot characters, then the pilot helmet on their girl portraits, then all hats for the human girl.' },
  { n: 3, name: 'Capes and back accessories', why: 'The two live capes. The live catalog has no wings.' },
  { n: 4, name: 'Companions and unique backgrounds', why: 'All 20 companions are already painted. The 12 collected backgrounds are square; wide versions would look sharper on large screens.' },
  { n: 5, name: 'Legendary artifacts, auras and platforms', why: 'All 24 artifacts, 5 auras and 5 platforms are already painted and work on every character. Nothing is needed.' },
  { n: 6, name: 'Planned seasonal collections', why: 'Larger final paintings of the 30 previews and one wide scene each. Only when a season is approved. Everything stays hidden.' },
] as const

type Common = { name: string; priority: number; batch: string; /** The live item or preview this picture belongs to. */ item: string; itemName: string; rarity: string; prompt: string; file: string; width: number; height: number; /** Files in the job's own folder of the kit. 1, 2, 3: attach in this order. */ references: string[]; destination: string; restrictions: string; criteria: string[]; /** Everything needed to paint it exists. */ ready: boolean; season?: string; note?: string }
export type EquippedJob = Common & { type: 'equipped'; portrait: string; slot: 'headwear' | 'back' }
export type ObjectJob = Common & { type: 'object'; kind: 'object' | 'frame' | 'background'; /** Approved picture to repaint, public/art/crawl/<design>.webp. */ design?: string; /** Longest side of the finished WebP. */ finish: number; maxKB: number }
export type Job = EquippedJob | ObjectJob

export const VIKING = 'item-viking-helmet-of-indoor-voice'
const rows = new Map(libraryRows().map(r => [r.id, r]))
const BODY: Record<string, { name: string; hat: string; cape: string }> = {
  'race-human-boy': { name: 'Human', hat: 'Remove the cap and goggles. Paint flattened dark hair where the cap was, and let the side hair and ponytail stick out. The hat sits just above the eyebrows; both eyebrows stay visible.', cape: 'The cape is fastened at the collar and lies over the shoulders and over the backpack, which makes a soft bulge under the cloth on the left.' },
  'race-robot-boy': { name: 'Robot', hat: 'Remove the hair cables. The head is a box: the hat sits flat on the metal top edge and follows its square corners. The antenna stays whole. The whole screen and its metal border stay visible.', cape: 'The cape hooks onto two bolts on the shoulder armor and lies over the shoulders.' },
  'race-raccoonfolk-boy': { name: 'Raccoonfolk', hat: 'Remove the tuft of hair. Both ears stay whole and stick out through or beside the hat, which sits between them and follows the brow, tilted up to the right. A little fur is pushed out under the front edge.', cape: 'The cape is fastened over the orange scarf, which still shows at the throat, and lies over the backpack.' },
  'race-slime-boy': { name: 'Slime', hat: 'Remove the cap and goggles. There is no skull: the soft green body fills the hat, which has sunk in a little on the left, and a small roll of slime bulges out under its edge. Both eyes and both eyebrows stay completely free.', cape: 'There are no shoulders: the cape is fastened below the mouth, sinks into the soft body a little, and green light shines through its edge.' },
}
/** The same four races as girls. They have their own hair, ribbons and measurements, so they never share a painting with the boys. */
const GIRL: Record<string, { name: string; hat: string; cape: string }> = {
  'race-human-girl': { name: 'Human girl', hat: 'Remove the cap and goggles. Paint flattened dark hair where the cap was. The fringe, the loose strand beside the ear and the ponytail stay. The hat sits just above the eyebrows; both eyebrows stay visible.', cape: 'The cape is fastened at the collar and lies over the shoulders and over the backpack, which makes a soft bulge under the cloth on the left. The ponytail and its tips stay whole, in front of the cape.' },
  'race-robot-girl': { name: 'Robot girl', hat: 'Remove both braided cable loops and their metal sockets. The head is a box: the hat sits flat on the metal top edge and follows its square corners. The antenna stays whole. The whole screen and its metal border stay visible.', cape: '' },
  'race-raccoonfolk-girl': { name: 'Raccoonfolk girl', hat: 'Remove only the tuft on top of the head. Both ears stay whole; the hat is narrow, sits between them and follows the brow, tilted up to the right. The long fringe comes out from under the front edge and still sweeps to the left. The ponytail, the gear, the lantern charm and the teal ribbon stay exactly as they are.', cape: '' },
  'race-slime-girl': { name: 'Slime girl', hat: 'Remove the cap and goggles. The purple bow and its gear stay. There is no skull: the soft green body fills the hat, which has sunk in a little on the left, and a small roll of slime bulges out under its edge. Both eyes and both eyebrows stay completely free.', cape: '' },
}
const PILOT_FIT: Record<string, string> = {
  'race-human-boy': 'The band covers the tops of the ears.', 'race-robot-boy': 'The antenna passes through a small riveted slot in the left side.',
  'race-raccoonfolk-boy': 'The ears pass through two leather-edged openings behind the horns; the horns must not hide them.', 'race-slime-boy': 'Green light glows on the inside of the rim.',
}
const LOOK: Record<string, string> = {
  [VIKING]: 'a weathered steel dome with bronze bands and round rivets, a small spike on top and two curved ivory horns',
  'item-crown-of-temporary-royalty': 'a tall golden royal crown with amber gems',
  'item-wizard-hat-of-questionable-origin': 'a tall, slightly bent wizard hat; copy its colors, band and trimmings from the second image',
  'item-pirate-hat-of-legal-sailing': 'a dark three-cornered pirate hat; copy its trim and emblem from the second image, without any letters',
  'item-top-hat-of-corporate-formality': 'a black velvet top hat with a violet band and a gold buckle',
  'item-propeller-crown-of-ascension': 'a golden crown with a small propeller on top, exactly as designed in the second image',
  'item-the-thinking-cap': 'the thinking cap exactly as designed in the second image, with the same materials, lights and colors',
  'item-cape-of-the-overachiever': 'a flowing golden cape with a clasp',
  'item-cape-of-unnecessary-flourish': 'a dramatic flowing cape; copy its colors, lining and clasp from the second image',
}
const EQUIPPED_CRITERIA = ['The picture is square and at least 1024 x 1024', 'Transparent or flat blue background', 'The character is in the same place and unchanged outside the repaint area', 'No visible line at the edge of the repaint area', 'The old headwear is gone', 'A person has looked at it and approved it']
const OBJECT_CRITERIA = ['Correct shape and size', 'Clean transparent edge (backgrounds: no transparency)', 'Nothing cut off at the edge', 'No text, logo or real person', 'A person has looked at it and approved it']

function equippedPrompt(portrait: string, item: string, slot: 'headwear' | 'back') {
  const b = BODY[portrait] ?? GIRL[portrait], hat = slot === 'headwear'
  return `Edit the FIRST image. It is a finished game character on a flat blue background. ${hat ? 'Paint the headwear' : 'Paint the cape'} from the SECOND image onto this exact character so that it is really worn. The THIRD image ${hat && item === VIKING ? 'is a construction drawing: the white lines show where the helmet sits, how it is turned and how big it is, and the yellow area is the only part you may change' : 'shows in yellow the only area you may change' + (hat ? '' : ', together with the empty background around the body')}. Do not draw any of those lines and do not copy the yellow tint.

For this character: ${hat ? b.hat : b.cape}${item === VIKING ? ' ' + PILOT_FIT[portrait.replace(/girl$/, 'boy')] : ''}

The piece: ${LOOK[item]}. Repaint it from the character's own viewpoint: the character is turned to the viewer's right and seen at eye level, so the middle of the piece is right of center and its far side is shorter. ${hat ? 'The inside of the hat is hidden.' : 'Most of the cape hangs behind the body and shows on both sides; only the collar and shoulders are in front.'} Do not paste the second image.

Light: warm gold from the left and a thin purple rim light on the right edge, exactly like the rest of the character. Add a soft contact shadow where the piece touches the body. Same painterly 3D style, same sharpness, no dark outline.

Keep everything else identical, pixel for pixel if you can: face, expression, eyes, body, clothes, pose, size and position in the picture. Do not zoom, crop, move or turn the character. Keep the background one flat blue, RGB 0, 60, 255, with no shadow or glow on it. Square picture, 1024 x 1024. No text, no logo, no extra objects. Friendly for ages 11 to 14.`
}
function equipped(priority: number, batch: string, portrait: string, item: string, slot: 'headwear' | 'back', ready = true, note?: string): EquippedJob {
  const r = rows.get(item)!, name = `${portrait}__${item}`
  return { type: 'equipped', name, priority, batch, item, itemName: r.name, rarity: r.rarity ?? 'common', portrait, slot, ready, ...(note ? { note } : {}), prompt: ready ? equippedPrompt(portrait, item, slot) : '', file: name + '.png', width: 1024, height: 1024,
    references: ready ? ['1-character.png', '2-item.jpg', '3-area.jpg', 'mask.png'] : [],
    destination: `public/art/equipped/${portrait}/${item}.webp`, restrictions: slot === 'headwear' ? 'Only the head area above the brow (white in the mask).' : 'Only the shoulders, the pack and the empty space around the body (white in the mask).', criteria: EQUIPPED_CRITERIA }
}
const STYLE = 'Premium painterly 3D fantasy game art, bold clear silhouette, rich materials, warm key light from the upper left, thin purple rim light on the right.'
const SAFE = 'Friendly for ages 11 to 14. No text, no letters, no numbers, no logo, no brand, no people.'
function object(o: { name: string; priority: number; batch: string; item?: string; itemName: string; rarity: string; kind: ObjectJob['kind']; subject: string; season?: string; reference?: string; destination?: string; note?: string }): ObjectJob {
  const bg = o.kind === 'background', [width, height] = bg ? [1536, 1024] : [1024, 1024]
  const shape = bg ? 'A wide place with nobody in it. Keep the middle third calmer and darker, so a character can stand in front of it. Eye-level view, floor visible at the bottom. Fill the whole picture, no border.'
    : o.kind === 'frame' ? 'A square picture frame seen straight on, the same width on all four sides. The whole middle is empty and transparent. Transparent outside as well.'
    : 'One object, centered, seen slightly from the front, with a small empty margin on all sides. Fully transparent background, no floor, no shadow on the ground.'
  return { type: 'object', name: o.name, priority: o.priority, batch: o.batch, item: o.item ?? o.name, itemName: o.itemName, rarity: o.rarity, kind: o.kind, ready: true, season: o.season, ...(o.note ? { note: o.note } : {}),
    prompt: `${STYLE}\n${shape}\n${bg ? 'Place' : 'Subject'}: ${o.subject}.\n${o.reference ? 'The attached picture is the approved design. Keep its idea, colors and materials; paint it larger and with finer detail.\n' : ''}${bg ? 'Wide picture, 1536 x 1024.' : 'Square picture, 1024 x 1024.'} ${SAFE}`,
    file: o.name + '.png', width, height, finish: bg ? 1536 : 768, maxKB: bg ? 320 : 200, references: o.reference ? ['1-design.jpg'] : [], ...(o.reference ? { design: o.reference } : {}), destination: o.destination ?? `public/art/crawl/${o.name}.webp`, restrictions: 'A new, independent picture. No character is repainted.', criteria: OBJECT_CRITERIA }
}
const PILOTS = Object.keys(BODY), HATS = ['item-crown-of-temporary-royalty', 'item-wizard-hat-of-questionable-origin', 'item-pirate-hat-of-legal-sailing', 'item-top-hat-of-corporate-formality', 'item-propeller-crown-of-ascension', 'item-the-thinking-cap'], CAPES = ['item-cape-of-the-overachiever', 'item-cape-of-unnecessary-flourish']
const PLACES: Record<string, string> = {
  'bg-holding-cell': 'a cozy dungeon waiting cell with stone walls, bars and a bench', 'bg-server-room': 'an underground server room with rows of blinking racks and cable trunks', 'bg-portal-chamber': 'a stone chamber with a large glowing portal ring',
  'bg-hazard-zone': 'an industrial test hall with striped warning edges, pipes and steam', 'bg-cafeteria-of-doom': 'a grand, slightly spooky dungeon cafeteria with long tables and a bubbling pot', 'bg-loading-screen': 'an endless digital hall where the floor is still being built from glowing tiles',
  'bg-deep-space': 'a stone balcony open to deep space, nebulae and planets', 'bg-corporate-office': 'a dungeon office with cubicles between stone pillars, desk lamps and plants', 'bg-slime-pit': 'a cavern with a glowing green slime lake and stepping stones',
  'bg-forbidden-library': 'a candle-lit library with towering shelves and floating books', 'bg-game-show-stage': 'a glittering game show stage with curtains and light bulbs', 'bg-blueprint': 'a hall drawn as a glowing blue construction plan, lines and grids without any writing',
}
const PIECE = { headwear: 'object', back: 'object', companion: 'object', artifact: 'object', tool: 'object', frame: 'frame', background: 'background', aura: 'object', platform: 'object' } as const

export const QUEUE: readonly Job[] = [
  ...PILOTS.map(p => equipped(1, 'P1 Viking helmet', p, VIKING, 'headwear')),
  ...HATS.flatMap(h => PILOTS.map(p => equipped(2, `P2 ${rows.get(h)!.name}`, p, h, 'headwear'))),
  ...Object.keys(GIRL).map(p => equipped(2, 'P2 Viking helmet, girl portraits', p, VIKING, 'headwear', true, 'Wait for the pilot decision. Boy and girl portraits cannot share a painting.')),
  ...HATS.map(h => equipped(2, 'P2 Human girl, the other six hats', 'race-human-girl', h, 'headwear', true, 'The human girl gets the same equipment as the human boy.')),
  ...CAPES.flatMap(c => PILOTS.map(p => equipped(3, `P3 ${rows.get(c)!.name}`, p, c, 'back'))),
  ...CAPES.map(c => equipped(3, 'P3 Human girl, both capes', 'race-human-girl', c, 'back', true, 'The human girl gets the same equipment as the human boy.')),
  ...Object.entries(PLACES).map(([id, subject]) => object({ name: id + '-wide', item: id, itemName: rows.get(id)!.name, rarity: rows.get(id)!.rarity ?? 'common', priority: 4, batch: 'P4 Wide backgrounds', kind: 'background', subject, reference: id, note: 'Optional. The approved square painting stays in use until the large character page is taught to use a wide one.' })),
  ...EXPANSIONS.flatMap(e => [
    ...e.concepts.map(c => object({ name: c.art, itemName: c.name, rarity: c.rarity, priority: 6, batch: `P6 ${e.name}`, kind: PIECE[c.kind], subject: c.look, season: e.key, reference: c.art, note: 'Preview only. Not a live item.' })),
    object({ name: `season-${e.key}-wide`, item: `season-${e.key}`, itemName: `${e.name} (scene)`, rarity: 'none', priority: 6, batch: `P6 ${e.name}`, kind: 'background', subject: e.environment, season: e.key, reference: `season-${e.key}`, note: 'Preview only.' }),
  ]),
]
export const jobOf = (name: string) => QUEUE.find(j => j.name === name)

export const STATUSES = { 'not-started': 'Not started', ready: 'Ready for generation', 'awaiting-validation': 'Awaiting validation', 'needs-correction': 'Needs correction', validated: 'Validated', approved: 'Approved for integration' } as const
export type Status = keyof typeof STATUSES
export type Entry = { status: Status; integrated?: boolean; source?: string; approvedBy?: string; at?: string; problems?: string[]; warnings?: string[] }
/** What is known about a job: the importer's record, or what the queue itself says. */
export const statusOf = (job: Job, saved: Record<string, Entry>): Entry => Object.hasOwn(saved, job.name) ? saved[job.name] : { status: job.ready ? 'ready' : 'not-started' }
