"""What all artwork weighs on an iPad: download size, unpacked memory, unused transparent border, dirty edges, missing small copies.

    python3 scripts/premium/art-weight.py            (reads public/art, changes nothing)
"""
import json, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); ART = os.path.join(ROOT, 'public/art')
KIND = lambda f: 'small copies' if '/t/' in f else 'fitted' if f.startswith('equipped/') else {'item': 'items', 'race': 'characters', 'comp': 'companions', 'frame': 'frames', 'bg': 'backgrounds', 'chest': 'chests', 'aura': 'auras', 'platform': 'platforms', 'season': 'planned seasons', 'class': 'classes', 'world': 'wide worlds', 'scene': 'rooms', 'floor': 'floors'}.get(re.split(r'[-.]', os.path.basename(f))[0], 'other')
def one(f):
    im = Image.open(os.path.join(ART, f)); w, h = im.size; r = {'file': f, 'kind': KIND(f), 'w': w, 'h': h, 'kb': os.path.getsize(os.path.join(ART, f)) / 1024, 'mb': w * h * 4 / 1048576, 'ext': f.rsplit('.', 1)[-1], 'alpha': im.mode in ('RGBA', 'LA', 'P') and 'A' in im.convert('RGBA').getbands() and im.convert('RGBA').getextrema()[3][0] < 255}
    if r['alpha']:
        a = np.asarray(im.convert('RGBA')).astype(int); al = a[..., 3]; ys, xs = np.where(al > 8); r['empty'] = 1 - (xs.max() - xs.min() + 1) * (ys.max() - ys.min() + 1) / (w * h); faint = (al > 0) & (al <= 8); r['faint'] = float(faint.mean())
        edge = (al > 20) & (al < 200); lum = a[..., :3].mean(axis=2); r['white'] = float((edge & (lum > 235)).sum() / max(1, edge.sum()))
    return r
if __name__ == '__main__':
    files = sorted(os.path.relpath(os.path.join(d, f), ART) for d, _, fs in os.walk(ART) for f in fs if f.lower().endswith(('.webp', '.png', '.jpg', '.jpeg')))
    with ProcessPoolExecutor(3) as pool: rows = list(pool.map(one, files, chunksize=16))
    print(f"{len(rows)} pictures, {sum(r['kb'] for r in rows) / 1024:.1f} MB to store, formats {sorted({r['ext'] for r in rows})}\n")
    print(f"{'kind':18}{'files':>6}{'average KB':>12}{'largest KB':>12}{'unpacked MB each':>18}")
    for k in sorted({r['kind'] for r in rows}): s = [r for r in rows if r['kind'] == k]; print(f"{k:18}{len(s):6}{np.mean([r['kb'] for r in s]):12.0f}{max(r['kb'] for r in s):12.0f}{np.mean([r['mb'] for r in s]):18.1f}")
    small = {os.path.basename(r['file']) for r in rows if '/t/' in r['file']}
    print('\nlarger than 512 px without a small copy:', [r['file'] for r in rows if min(r['w'], r['h']) > 512 and '/t/' not in r['file'] and r['kind'] in ('items', 'characters', 'companions', 'chests', 'classes') and os.path.basename(r['file']) not in small] or 'none')
    print('heavier than 250 KB:', [(r['file'], round(r['kb'])) for r in rows if r['kb'] > 250] or 'none')
    print('more than half of the picture is empty border:', [(r['file'], round(r['empty'], 2)) for r in rows if r['alpha'] and r['empty'] > .5 and r['kind'] in ('items', 'companions')] or 'none')
    print('white rim (over 5 % of the soft edge):', [(r['file'], round(r['white'], 2)) for r in rows if r['alpha'] and r['white'] > .05 and '/t/' not in r['file']] or 'none')
    print('faint invisible haze (over 3 % of the picture):', [(r['file'], round(r['faint'], 2)) for r in rows if r['alpha'] and r['faint'] > .03 and '/t/' not in r['file']][:30] or 'none')
