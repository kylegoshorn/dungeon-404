"""Cut the painted sheets into game files. Usage: python3 scripts/premium/slice.py <folder with sheets>

sheets.json (next to this file) lists every sheet: its picture, its grid and the id of each cell ("-" skips a cell).
Transparent sheets: every painted shape belongs to the cell its centre is in, so an object that leans over a cell edge
is never cut. The result is a square WebP. Scenes ("scene": true) are cut along the black gutters.
"""
import json, os, sys
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..', '..')
out = os.path.join(root, 'public/art/crawl'); sheets = json.load(open(os.path.join(here, 'sheets.json'))); src = sys.argv[1]

def label(mask):
    """Connected areas on a reduced copy (4x4 blocks), 8 directions, without extra packages."""
    h, w = mask.shape; lab = np.zeros((h, w), np.int32); n = 0
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]: continue
        n += 1; stack = [(y0, x0)]; lab[y0, x0] = n
        while stack:
            y, x = stack.pop()
            for yy in range(max(0, y - 1), min(h, y + 2)):
                for xx in range(max(0, x - 1), min(w, x + 2)):
                    if mask[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; stack.append((yy, xx))
    return lab, n

def save(im, name, q=84):
    p = os.path.join(out, name + '.webp'); im.save(p, quality=q, method=6, alpha_quality=92); return os.path.getsize(p)

made = []
for s in sheets:
    path = os.path.join(src, s['file'])
    if not os.path.exists(path): print('missing', s['file']); continue
    cols, rows = s['grid']; ids = s['ids']; assert len(ids) == cols * rows, s['file']
    if 'wide' in s:  # One panorama, cropped to the size of the approved worlds.
        im = Image.open(path).convert('RGB'); w, h = s['wide']; k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        x, y = (im.width - w) // 2, im.height - h; made.append((ids[0], save(im.crop((x, y, x + w, y + h)), ids[0], 80)))
        # The middle square, for cards and small previews.
        cx = round(im.width * s.get('card_x', .5)); card = im.crop((cx - h // 2, y, cx - h // 2 + h, y + h)).resize((512, 512), Image.LANCZOS)
        for name in [ids[0] + '-square'] + ([s['also']] if 'also' in s else []): made.append((name, save(card, name, 80)))
        continue
    if s.get('scene'):
        im = Image.open(path).convert('RGB'); W, H = im.size
        for i, name in enumerate(ids):
            if name == '-': continue
            c, r = i % cols, i // cols
            m = s.get('inset', 14); box = (round(c * W / cols) + m, round(r * H / rows) + m, round((c + 1) * W / cols) - m, round((r + 1) * H / rows) - m)
            made.append((name, save(im.crop(box).resize((512, 512), Image.LANCZOS), name, 82)))
        continue
    im = Image.open(path).convert('RGBA'); a = np.array(im); W, H = im.size
    f = 4; small = a[:H // f * f, :W // f * f, 3].reshape(H // f, f, W // f, f).max(axis=(1, 3)) > 40
    lab, n = label(small)
    owner = {}
    for k in range(1, n + 1):
        ys, xs = np.nonzero(lab == k); cy, cx = (ys.min() + ys.max()) / 2 * f, (xs.min() + xs.max()) / 2 * f
        owner[k] = (min(rows - 1, int(cy * rows / H)), min(cols - 1, int(cx * cols / W)), len(ys))
    # Soft glow under the threshold goes with the cell it is in.
    for i, name in enumerate(ids):
        if name == '-': continue
        r, c = i // cols, i % cols; keep = np.zeros_like(small)
        for k, (kr, kc, size) in owner.items():
            if (kr, kc) == (r, c) and size > 3: keep |= lab == k
        other = (lab > 0) & ~keep; big = np.zeros((H, W), bool); big[:H // f * f, :W // f * f] = np.kron(other, np.ones((f, f), bool))
        cell = np.zeros((H, W), bool); g = 0
        y0, y1, x0, x1 = round(r * H / rows), round((r + 1) * H / rows), round(c * W / cols), round((c + 1) * W / cols)
        cell[y0:y1, x0:x1] = True; mine = np.zeros((H, W), bool); mine[:H // f * f, :W // f * f] = np.kron(keep, np.ones((f, f), bool))
        px = a.copy(); px[~((cell & ~big) | mine)] = 0
        if 'fixed' in s:  # Frames: the same square from every cell, so all openings are the same size and in the same place.
            side = round(s['fixed'] * W / cols); cx, cy = (x0 + x1) // 2, (y0 + y1) // 2; crop = Image.fromarray(px).crop((cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side))
            made.append((name, save(crop.resize((s['size'],) * 2, Image.LANCZOS), name))); continue
        ys, xs = np.nonzero(px[..., 3] > 12)
        crop = Image.fromarray(px).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        side = round(max(crop.size) * 1.06); sq = Image.new('RGBA', (side, side)); sq.paste(crop, ((side - crop.width) // 2, (side - crop.height) // 2))
        size = s.get('size', 384); made.append((name, save(sq.resize((size, size), Image.LANCZOS), name)))
# Two helmets have a second picture for wearing: the visor (or the dark opening) is see-through, so the face stays visible.
from PIL import ImageDraw, ImageFilter
def worn(name, shape, alpha):
    p = os.path.join(out, name + '.webp')
    if not os.path.exists(p): return
    im = Image.open(p).convert('RGBA'); W = im.width; m = Image.new('L', im.size, 0); d = ImageDraw.Draw(m)
    pts = [(x * W / 100, y * W / 100) for x, y in shape['points']]
    d.rounded_rectangle((*pts[0], *pts[1]), radius=shape['radius'] * W / 100, fill=255) if 'radius' in shape else d.polygon(pts, fill=255)
    m = np.array(m.filter(ImageFilter.GaussianBlur(W / 200))) / 255; a = np.array(im).astype(float)
    if 'dark' in shape: m *= (a[..., :3].max(axis=2) < shape['dark'])
    a[..., 3] *= 1 - m * (1 - alpha); made.append(('worn-' + name, save(Image.fromarray(a.astype('uint8')), 'worn-' + name)))
worn('item-astronaut-helmet-of-deep-space', {'points': [(21, 27), (81, 71)], 'radius': 20}, .22)
worn('item-flaming-helmet-of-enthusiasm', {'points': [(28, 52), (72, 52), (74, 68), (55, 97), (45, 97), (26, 68)], 'dark': 92}, 0)
made.sort()
with open(os.path.join(root, 'src/lib/art/premium-painted.ts'), 'w') as fh:
    fh.write('// Written by scripts/premium/slice.py from the paintings in public/art/crawl. See docs/premium-collections/ARTWORK_MANIFEST.md.\nexport const PREMIUM_PAINTED: readonly string[] = [\n' + ''.join(f"  '{n}',\n" for n, _ in made) + ']\n')
print(f'{len(made)} files, {sum(b for _, b in made) // 1024} KB, largest {max(b for _, b in made) // 1024} KB')
