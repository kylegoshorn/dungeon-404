"""Margins and transparency of the 24 small corrections (17 moved closer, 2 portraits, 5 lighter auras), before anybody brings them into the game.
Usage: python scripts/premium/check-small-corrections.py     writes docs/art-production/SMALL_CORRECTIONS_CHECK.md, changes nothing else"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); W = os.path.join(ROOT, 'art-production'); A = lambda f: np.asarray(Image.open(f).convert('RGBA'), float)
def pad(a, n=768):
    """The free space on each side in percent: left, top, right, bottom (what is more than faintly visible counts)."""
    m = a[..., 3] > 40; h, w = m.shape; ys, xs = np.where(m); return [round(100 * v, 1) for v in (xs.min() / w, ys.min() / h, 1 - (xs.max() + 1) / w, 1 - (ys.max() + 1) / h)]
def main():
    inv = json.load(open(os.path.join(W, 'inventory.json'))); aud = json.load(open(os.path.join(W, 'audit.json'))); rows = {r['id']: r for r in aud['items'] + aud.get('portraits', [])}; out, bad = [], 0
    for r in inv['rows']:
        i = r['id']; p = rows.get(i, {}).get('proposal'); kind = (p or {}).get('kind')
        if not p or kind in (None, 'repaint', 'painting'): continue
        old, new = A(os.path.join(ROOT, f'public/art/crawl/{i}.webp')), A(os.path.join(W, 'proposals', p['file'])); h, w = new.shape[:2]; al = new[..., 3]; edge = max(al[0].max(), al[-1].max(), al[:, 0].max(), al[:, -1].max()); mx = pad(new); note = []
        t = np.asarray(Image.open(os.path.join(W, 'proposals', p['file'])).convert('RGBA').resize((384, 384), Image.LANCZOS), float); tm = pad(t); lab, n = nd.label(al > 24); size = nd.sum(al > 24, lab, range(1, n + 1)); specks = int((size < 12).sum()); haze = float(((al > 0) & (al < 24)).mean() * 100); was = float(((old[..., 3] > 0) & (old[..., 3] < 24)).mean() * 100)
        if edge > 12: note.append(f'touches the edge (opacity {edge:.0f} of 255)')
        if min(mx) < 1: note.append('less than 1 % free space')
        if (new[..., 3] == 0).mean() < .02: note.append('no transparent background')
        dark = (al > 40) & (al < 200) & (new[..., :3].max(2) < 14); light = (al > 40) & (al < 200) & (new[..., :3].min(2) > 244)
        if light.mean() > .004: note.append(f'light fringe {light.mean():.1%}')
        bad += bool(note); out.append((i, kind, f'{old.shape[1]} → {w}', pad(old), mx, tm, round(was, 1), round(haze, 1), specks, os.path.getsize(os.path.join(ROOT, f'public/art/crawl/{i}.webp')) // 1024, os.path.getsize(os.path.join(W, 'proposals', p['file'])) // 1024, '; '.join(note) or 'fine'))
    L = ['# Check of the small corrections', '', f'{len(out)} pictures, {bad} to look at. Free space in percent: left, top, right, bottom. The small picture (384 px) is made from the new file and measured as well. Haze: share of the picture that is almost, but not quite, transparent.', '', '| Picture | Kind | Size px | Free space today | Free space new | Free space small picture | Haze today → new % | KB today → new | Result |', '|---|---|---|---|---|---|---|---|---|']
    L += [f"| {i} | {k} | {s} | {' / '.join(map(str, a))} | {' / '.join(map(str, b))} | {' / '.join(map(str, c))} | {h0} → {h1} | {k0} → {k1} | {n} |" for i, k, s, a, b, c, h0, h1, sp, k0, k1, n in out]
    open(os.path.join(ROOT, 'docs/art-production/SMALL_CORRECTIONS_CHECK.md'), 'w').write('\n'.join(L) + '\n'); print('\n'.join(L[2:]))
if __name__ == '__main__': main()
