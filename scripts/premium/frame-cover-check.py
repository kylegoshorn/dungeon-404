"""How much of a fitted hat or cape disappears under each painted frame? The frame lies in front of the character (as today), and its opening is smaller than the card.
Usage: python scripts/premium/frame-cover-check.py <preview copy>      Compared with what the same frame covers of the character without equipment."""
import glob, json, os, sys
import numpy as np
from PIL import Image
C = os.path.realpath(sys.argv[1]); A = C + '/public/art'; reg = json.loads(open(C + '/src/lib/art/stage/equipped-list.ts').read().split('EquippedArt = ')[1]); N = 600   # the whole card in pixels
def alpha(f, w): return np.asarray(Image.open(f).convert('RGBA').resize((w, w), 3))[..., 3]
def put(a, left, top): o = np.zeros((N, N)); h, w = a.shape; x0, y0 = max(0, left), max(0, top); x1, y1 = min(N, left + w), min(N, top + h); o[y0:y1, x0:x1] = a[y0 - top:y1 - top, x0 - left:x1 - left]; return o
s0, sw = N * .072, N * .856; F = {os.path.basename(f)[:-5]: put(alpha(f, round(N * 1.14)), -round(N * .07), -round(N * .07)) > 128 for f in glob.glob(A + '/crawl/frame-*.webp') if not f.endswith('-384.webp')}; assert len(F) >= 13, sorted(F)
rows = []
for raised, (bl, bt, bw) in {'card': (10, 17.8, 80), 'platform': (15, 18, 70)}.items():
    w = sw * bw / 100; L, T = s0 + sw * bl / 100, s0 + sw * bt / 100
    for p, own in reg.items():
        body = put(alpha(f'{A}/crawl/{p}.webp', round(w)), round(L), round(T)) > 128
        for i in own['items']:
            fs = [f for f in (f'{A}/equipped/{p}/{i}.webp', f'{A}/equipped/{p}/{i}-back.webp') if os.path.isfile(f)]; m = np.max([put(alpha(f, round(w * 4 / 3)), round(L - w / 6), round(T - w * 224 / 768)) for f in fs], 0) > 128
            for n, fr in F.items(): rows.append((round(100 * (m & fr).sum() / m.sum(), 1), round(100 * (body & fr).sum() / body.sum(), 1), p, i, n, raised))
rows.sort(reverse=True); a = np.array([r[0] for r in rows]); print(len(F), 'frames,', len(rows), 'combinations; piece hidden under the frame: more than 3 %:', int((a > 3).sum()), '| more than 8 %:', int((a > 8).sum()), '| largest', a.max(), '%'); by = {}
for r in rows: by.setdefault((r[2], r[3], r[5]), r)
for k, r in list(by.items())[:14]: print(f'  {r[0]:5} % of {r[3]} on {r[2]} ({r[5]}), frame {r[4]}; character without equipment {r[1]} %')
