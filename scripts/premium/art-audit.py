"""Review of all 177 collectibles: measures each painting, adds the judgement made by looking at it, and writes the result.

    node --experimental-strip-types scripts/premium/art-audit-rows.ts > rows.json     (the catalog, read only)
    python3 scripts/premium/art-audit.py rows.json

Writes art-production/audit.json (read by the Artwork Production Center) and docs/art-production/AUDIT.md. It never changes a
painting, an id, a price, a rarity or a probability. Re-cropped pictures go to art-production/proposals/ and stay proposals."""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); ART = os.path.join(ROOT, 'public/art/crawl'); OUT = os.path.join(ROOT, 'art-production')
RARITY = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']
# What a better version would show. Craft and shape carry the rarity; glow alone never does.
CRAFT = {'common': 'Honest everyday material with real wear: scuffs, stitching, dents. No glow.', 'uncommon': 'One crafted detail: a brass fitting, a carved edge or a second material.', 'rare': 'Two worked materials and one small set stone or engraving. A clear, recognizable outline.',
         'epic': 'Rich material, layered shape and a light source inside the object itself.', 'legendary': 'Master craft: sculpted gold or steel, deep relief, a gem or moving part as the center, dramatic key light.', 'mythic': 'A shape nothing else in the game has, precious or impossible material, and light that falls on the object from within.'}
# Judged by looking at every painting beside its neighbours. first: repaint proposal. later: good enough now, worth improving. Everything else: keep.
FIRST = {
    'item-bowtie-of-the-executive': 'Legendary, but reads as a plain bow tie with one stone. Velvet with raised gold filigree and a sculpted gold knot.',
    'item-the-thinking-cap': 'Mythic, but a pink party-shop hat with a light bulb. The most valuable hat should look like one: midnight velvet, brass clockwork, a living bulb.',
    'item-cape-of-the-overachiever': 'Epic, but one flat yellow surface. Heavy gold brocade, embroidered border, sculpted shoulder clasps.',
    'item-gavel-of-the-committee': 'Epic, but an ordinary wooden gavel. Dark carved wood, a banded gold head, engraved seal.',
    'item-flag-of-floor-nine': 'Epic, but an empty purple cloth. Heavy fringe, embroidered crest, a forged spear tip.',
    'item-scarf-of-infinite-length': 'Legendary, but the same knitted scarf as the uncommon one in purple. It should visibly have no end: a loop of star-lit yarn.',
    'item-rocket-of-rapid-progress': 'Legendary, but a toy rocket. Polished enamel, brass ribs, a jewel porthole, a sculpted flame.',
    'item-laptop-of-zero-updates': 'Legendary, but less impressive than the uncommon Chromebook. Ivory and gold case, engraved lid, a calm green light.',
    'item-coffee-mug-of-absolutely-no-coffee': 'The flattest painting of all (surface detail 2.8). Glazed stoneware with drips, a chip and a used spoon ring.',
    'item-star-of-gold-sticker': 'A single flat gold shape. Embossed foil with a peeling corner and tiny scratches.',
    'item-official-redundancy-badge': 'Flat red square. Enamel over stamped metal, worn corners, two raised stars.',
    'item-top-hat-of-corporate-formality': 'Large even black areas. Silk nap, a satin band and an engraved buckle.',
}
LATER = {
    'bg-blueprint': 'Legendary, but the emptiest background. A drafting hall where the lines rise off the paper.', 'frame-executive-mahogany': 'Legendary, but plain wood. Deep carving, inlay, sculpted corner brackets.',
    'frame-circuit-trace': 'Thin and dark at small size. Raised copper traces.', 'item-banana-for-scale': 'Very smooth. Freckles and a small brass measuring tag.', 'item-chef-hat-of-flavor-text': 'Smooth white folds. Linen weave, a stitched band and flour marks.',
    'item-envelope-of-good-news': 'Flat paper and simple rays. Laid paper, a deep wax seal, light from inside the flap.', 'item-rubber-band-of-elastic-deadlines': 'One flat red loop. Stretched rubber with stress marks.', 'item-lanyard-of-visitor-access': 'Large blank white card. A worn pass with a stamped hologram, no readable text.',
    'item-phone-of-unanswered-calls': 'Even red surface. Aged bakelite and brass rings.', 'item-party-hat-of-scheduled-fun': 'Flat paper cone. Printed foil and a frayed pom-pom.', 'item-clipboard-of-perceived-authority': 'Large empty page. Leather board and a forged clip.', 'item-spoon-of-unnecessary-power': 'Good stone, plain bowl. Engraved bowl and a stronger blue light.',
    'item-monocle-of-sudden-sophistication': 'The glass is an empty grey disc. A real reflection.', 'item-the-golden-lanyard': 'Mythic, but the same shape as the common lanyard in gold. Woven gold thread and a sculpted seal instead of a blank card.', 'item-the-sacred-chicken-nugget': 'Mythic joke that works; the cushion could be richer velvet.',
    'item-usb-cable-of-incorrect-orientation': 'Thin at small size. A thicker braid and a brass plug.', 'item-paperclip-of-infinite-uses': 'Thin at small size. A heavier forged wire.', 'item-duct-tape-of-questionable-engineering': 'Fine painting, too small.',
    'item-gauntlets-of-gentle-typing': 'Epic, but mostly plain brown leather. Metal knuckle plates like small keys, without letters.', 'item-propeller-crown-of-ascension': 'Legendary: strong idea, thin propeller. Heavier brass gearing.', 'item-legendary-pencil-of-finding': 'Legendary: strong idea, simple body. Deeper carving and a gem at the ferrule.',
    'comp-his-royal-starchness': 'Legendary companion with a simple face and a flat body. Real potato skin, richer fur and gold.', 'comp-nugget-buddy': 'Drawn with an outline; softer light would match the painted companions.', 'comp-suspicious-toaster': 'Drawn with an outline; brushed metal would match.', 'comp-briefcase-goose': 'Drawn with an outline; feather detail would match.',
    'comp-buffering-caterpillar': 'Drawn with an outline; softer light would match.', 'comp-ambitious-box': 'Drawn with an outline; cardboard texture would match.', 'comp-floating-keyboard': 'Drawn with an outline and thin wings.', 'comp-pet-rock': 'Drawn with an outline; stone texture is already good.',
    'frame-game-show-lights': 'Epic with one flat red border. Enamel, brass sockets and real bulbs.', 'item-trophy-of-adequate-performance': 'Good shape, even grey. Tarnish and a dented cup.', 'item-toaster-of-prophecy': 'Legendary that looks like a normal toaster with a pattern. Engraved bronze plates and an oracle light.',
}
def art(i): return os.path.join(ART, i + '.webp')
def measure(i):
    im = Image.open(art(i)).convert('RGBA'); a = np.asarray(im); al = a[..., 3] > 40; ys, xs = np.where(al); w, h = im.size
    fill = max(xs.max() - xs.min() + 1, ys.max() - ys.min() + 1) / max(w, h); g = np.asarray(im.convert('L').resize((384, 384), Image.LANCZOS), float); m = np.asarray(im.resize((384, 384), Image.LANCZOS))[..., 3] > 200
    d = np.abs(g - np.asarray(Image.fromarray(g.astype('uint8')).filter(ImageFilter.GaussianBlur(3)), float)); inner = np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MinFilter(9))) > 200
    core = np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MinFilter(5))) > 200; ring = m & ~core; dark = float((g[ring] < 60).mean()) if ring.any() else 0
    return {'width': w, 'height': h, 'kb': round(os.path.getsize(art(i)) / 1024, 1), 'fill': round(float(fill), 2), 'detail': round(float(d[inner].mean()), 1) if inner.any() else 0, 'outline': round(dark, 2)}
def recrop(i, m, to=.9):
    """The same painting, larger in its picture. The source has enough pixels, so nothing is invented and nothing gets softer."""
    im = Image.open(art(i)).convert('RGBA'); x0, y0, x1, y1 = Image.fromarray(((np.asarray(im)[..., 3] > 8) * 255).astype('uint8')).getbbox(); side = max(x1 - x0, y1 - y0) / to; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    size = min(768, max(384, round(side))); out = im.convert('RGBa').transform((size, size), Image.EXTENT, (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2), Image.BICUBIC).convert('RGBA')
    out.save(os.path.join(OUT, 'proposals', i + '.webp'), quality=88, method=4); return size
# Portraits with a grey haze behind the head that ends in a hard line. Found by measuring all 94; the others are clean.
HAZE = {'race-frogfolk-girl': 'Frogfolk, girl', 'race-lizardfolk-girl': 'Lizardfolk, girl'}
def clean(i):
    """Takes away only see-through pixels away from the body. Every solid pixel stays exactly as it is."""
    a = np.asarray(Image.open(art(i)).convert('RGBA')).copy(); al = a[..., 3].copy(); near = np.asarray(Image.fromarray(((al > 225) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.8)), float) / 255
    a[..., 3] = np.where(al > 225, al, al * np.clip(near * 1.2, 0, 1)); a[a[..., 3] < 6] = 0; Image.fromarray(a).save(os.path.join(OUT, 'proposals', i + '.webp'), quality=92, method=4)
    return {'id': i, 'name': HAZE[i], 'kind': 'portrait', 'slot': None, 'rarity': 'common', 'verdict': 'clean', 'why': 'A grey haze behind the head ends in a hard line on dark backgrounds. The same portrait without the haze; the character is untouched.', 'facts': measure(i), 'proposal': {'kind': 'clean', 'file': i + '.webp', 'size': a.shape[0]}}
# The five auras are the heaviest stage pictures. Saved again at normal quality they weigh half and look the same.
AURAS = {'aura-arcane-current': 'Arcane Current', 'aura-data-stream': 'Data Stream', 'aura-ember-glow': 'Ember Glow', 'aura-frost-field': 'Frost Field', 'aura-legendary-radiance': 'Legendary Radiance'}
def lighter(i):
    a = np.asarray(Image.open(art(i)).convert('RGBA')).copy(); a[a[..., 3] <= 4] = 0; to = os.path.join(OUT, 'proposals', i + '.webp'); Image.fromarray(a).save(to, quality=82, alpha_quality=80, method=4)
    return {'id': i, 'name': AURAS[i] + ' aura', 'kind': 'aura', 'slot': None, 'rarity': 'rare', 'verdict': 'lighter', 'why': f"The same picture, {os.path.getsize(art(i)) / 1024:.0f} KB now and {os.path.getsize(to) / 1024:.0f} KB saved again. No visible difference; quicker on school Wi-Fi.", 'facts': measure(i), 'proposal': {'kind': 'lighter', 'file': i + '.webp', 'size': a.shape[0]}}
def main():
    rows = json.load(open(sys.argv[1])); os.makedirs(os.path.join(OUT, 'proposals'), exist_ok=True); done = []
    with ProcessPoolExecutor(4) as pool: ids = [r['id'] for r in rows if r['kind'] != 'title' and os.path.exists(art(r['id']))]; facts = dict(zip(ids, pool.map(measure, ids))); portraits = [*pool.map(clean, HAZE), *pool.map(lighter, AURAS)]
    for r in rows:
        i, kind = r['id'], r['kind']; base = {'id': i, 'name': r['name'], 'kind': kind, 'slot': r.get('slot'), 'rarity': r['rarity']}
        if kind == 'title': done.append({**base, 'verdict': 'text', 'why': 'A title is text. It has no picture on purpose.'}); continue
        if not os.path.exists(art(i)): done.append({**base, 'verdict': 'keep', 'why': 'The plain starter frame is drawn by the website. It is meant to look like nothing special.'}); continue
        m = facts[i]; small = kind in ('item', 'companion') and m['fill'] < .8
        v = 'first' if i in FIRST else 'recrop' if small else 'later' if i in LATER else 'keep'
        why = FIRST.get(i) or (f'Good painting, but it fills only {round(m["fill"] * 100)} % of its picture. The same painting, moved closer.' if small else LATER.get(i)) or 'Good shape, material and light. No change needed.'
        e = {**base, 'verdict': v, 'why': why, 'facts': m}
        if v in ('first', 'later'): e['craft'] = CRAFT[r['rarity']]
        if v == 'recrop': e['proposal'] = {'kind': 'recrop', 'file': i + '.webp', 'size': recrop(i, m)}
        p = os.path.join(OUT, 'proposals', i + '.webp')
        if v in ('first', 'later') and os.path.exists(p): e['proposal'] = {'kind': 'repaint', 'file': i + '.webp', 'size': Image.open(p).width}
        done.append(e)
    missing = (set(FIRST) | set(LATER)) - {r['id'] for r in rows}; assert not missing, missing
    json.dump({'about': 'Written by scripts/premium/art-audit.py. Proposals only: nothing here changes the game.', 'items': done, 'portraits': portraits}, open(os.path.join(OUT, 'audit.json'), 'w'), indent=1, ensure_ascii=False); open(os.path.join(OUT, 'audit.json'), 'a').write('\n')
    painted = [e for e in done if 'facts' in e]; n = lambda v: sum(e['verdict'] == v for e in done); cell = lambda s: str(s).replace('|', '/')
    avg = lambda k, r: np.mean([e['facts'][k] for e in painted if e['rarity'] == r and e['kind'] in ('item', 'companion')])
    t = lambda head, body: '| ' + ' | '.join(head) + ' |\n|' + '---|' * len(head) + '\n' + '\n'.join('| ' + ' | '.join(cell(c) for c in b) + ' |' for b in body)
    line = lambda e: [e['name'], f"`{e['id']}`", e['rarity'], e['why']] + ([e['craft']] if 'craft' in e else [])
    outline = [e for e in painted if e['kind'] == 'item' and e['facts']['outline'] > .6]; big = sum(e['kind'] == 'item' and e['facts']['width'] >= 768 for e in painted)
    open(os.path.join(ROOT, 'docs/art-production/AUDIT.md'), 'w').write(f'''# Review of all {len(done)} collectibles
<!-- Written by scripts/premium/art-audit.py. Change the judgements there and run it again. -->

Every painting was looked at beside its neighbours and measured. **Nothing in the game was changed.** Item ids, prices, rarity, ownership and loot chances are untouched. Each proposal needs Kyle's yes.

| Result | Number | Meaning |
|---|---|---|
| Keep | {n('keep')} | Good as it is |
| Move closer | {n('recrop')} | Good painting, too small in its picture. A ready proposal exists |
| Improve first | {n('first')} | Weakest for its rarity. A repaint proposal exists or is described |
| Improve later | {n('later')} | Good enough today. Worth a repaint when there is time |
| Text only | {n('text')} | Titles have no picture on purpose |

## What the numbers say
{t(['Rarity', 'Pictures', 'Surface detail (average)', 'Fills the picture (average)'], [[r, sum(e['rarity'] == r and e['kind'] in ('item', 'companion') for e in painted), f"{avg('detail', r):.1f}", f"{avg('fill', r) * 100:.0f} %"] for r in RARITY])}

1. **Rarity does not show in the craft.** Surface detail hardly rises from common to mythic, so today the colored border does all the work. This is the most valuable thing to improve.
2. **Two styles are mixed.** {big} of {sum(e['kind'] == 'item' for e in painted)} items were painted at 768 px in the warm and purple light of the characters. The other {sum(e['kind'] == 'item' for e in painted) - big} are 384 px with flatter light, and {len(outline)} items have a dark drawn edge all around. New paintings should follow the characters.
3. **Some good paintings are too small.** {n('recrop')} pictures leave a wide empty border and look less important than they are.

## Rarity through craft
{t(['Rarity', 'What a painting has to show'], [[r, CRAFT[r]] for r in RARITY])}

## Improve first
{t(['Item', 'ID', 'Rarity', 'Why, and the idea', 'Craft'], [line(e) for e in done if e['verdict'] == 'first'])}

## Move closer
{t(['Item', 'ID', 'Rarity', 'Why'], [line(e) for e in done if e['verdict'] == 'recrop'])}

## Portraits and auras
Not collectibles, but found in the same check.
- **Two portraits** ({', '.join(HAZE.values())}): {portraits[0]['why']}
- **Five auras**: the heaviest stage pictures. Saved again at normal quality they weigh about half, without a visible difference.

## Improve later
{t(['Item', 'ID', 'Rarity', 'Why, and the idea', 'Craft'], sorted((line(e) for e in done if e['verdict'] == 'later'), key=lambda x: -RARITY.index(x[2])))}

## Keep
{t(['Item', 'ID', 'Rarity', 'Detail', 'Fills', 'Size', 'KB'], [[e['name'], f"`{e['id']}`", e['rarity'], *([e['facts']['detail'], f"{e['facts']['fill'] * 100:.0f} %", f"{e['facts']['width']} x {e['facts']['height']}", e['facts']['kb']] if 'facts' in e else ['drawn', '', '', ''])] for e in done if e['verdict'] == 'keep'])}

## Titles
{', '.join(e['name'] for e in done if e['verdict'] == 'text')}.
''')
    print(len(done), {v: n(v) for v in ('keep', 'recrop', 'first', 'later', 'text')}, 'outlined', len(outline))
if __name__ == '__main__': main()
