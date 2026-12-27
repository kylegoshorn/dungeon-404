"""Which hats does the upper edge of the My Crawler scene cut off?  python scripts/premium/hero-room.py <preview copy> <hero-room.json of scripts/qa/hero-room.mjs>
A fitted picture has the same scale as the portrait on a canvas of 1024 with the portrait 224 px below its upper edge. Cut off = visible pixels of the hat above the scene's edge."""
import glob, json, os, sys
import numpy as np
from PIL import Image
A = os.path.realpath(sys.argv[1]) + '/public/art/equipped'; views = [v for v in json.load(open(sys.argv[2])) if not v['platform']]; same = {(v['width'], v['height']): v for v in json.load(open(sys.argv[2])) if v['platform']}
for v in views: assert abs(same[v['width'], v['height']]['top'] - v['top']) < 1.5, 'a platform moves the character here'
hats = {}
for f in glob.glob(A + '/*/item-*.webp'):
    if f.endswith('-384.webp') or 'cape' in f: continue
    a = np.asarray(Image.open(f).convert('RGBA'))[..., 3]; a = a if a.shape[0] == 1024 else np.asarray(Image.fromarray(a).resize((1024, 1024), 3)); hats[f.split('/')[-2] + ' ' + os.path.basename(f)[5:-5]] = a > 32
print(len(hats), 'pictures of hats (front or back)'); total = {}
for v in views:
    room = v['top'] - max(c[1] for c in v['clip']); scale = v['size'] / 768; line = 224 - room / scale; row = max(0, int(np.ceil(line)))
    cut = {n: (round((np.nonzero(m.any(1))[0][0] - line) * -scale), round(100 * m[:row].sum() / m.sum(), 1)) for n, m in hats.items() if m[:row].any()}
    print(f"{v['width']}x{v['height']}: character {v['size']:.0f} px, room {room:.0f} px, a hat may rise {224 * scale:.0f} px; cut off: {len(cut)}", '; '.join(f'{n} {p} px ({q} %)' for n, (p, q) in sorted(cut.items(), key=lambda x: -x[1][0])[:12:4]), '| every hat concerned:', ', '.join(sorted({n.split(' ')[1] for n in cut})), '| characters:', ', '.join(sorted({n.split(' ')[0] for n in cut})))
