"""Every fitted hat with every fitted cape, on every character that has them: checked on the files a page would load.
Usage: python scripts/premium/combination-check.py <preview copy> [out.json]     (the copy comes from preview-copy.py; nothing is changed)
Per combination: is the face untouched, is everything below the importer's boundary complete (above it the old headwear is meant to go), does anything float, do hat and cape cover each other, is anything cut off by the card, is there a light or dark fringe?"""
import io, json, os, sys, itertools
import numpy as np
import cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equip_common import zone
from PIL import Image, ImageDraw
from scipy import ndimage as nd
C = os.path.realpath(sys.argv[1]); SPEC = {p['portrait']: p for p in json.load(open(os.path.join(C, 'scripts/premium/equip-pilot.json')))['characters']}; reg = json.loads(open(os.path.join(C, 'src/lib/art/stage/equipped-list.ts')).read().split('EquippedArt = ')[1])
A = os.path.join(C, 'public/art'); AT = (128, 224); load = lambda f: Image.open(f).convert('RGBA')
def canvas(f, at=(0, 0)): im = Image.new('RGBA', (1024, 1024)); im.alpha_composite(load(f), at); return im
def stack(*l):
    im = Image.new('RGBA', (1024, 1024))
    for x in l:
        if x is not None: im.alpha_composite(x)
    return im
def poly(pts): m = Image.new('L', (1024, 1024)); ImageDraw.Draw(m).polygon([(x + AT[0], y + AT[1]) for x, y in pts], fill=255); return np.asarray(m) > 0
def on(im, c): b = Image.new('RGBA', im.size, (*c, 255)); b.alpha_composite(im); return np.asarray(b.convert('RGB'), float)
def fringe(im):
    """Share of the soft edge that is much lighter or darker than the solid colour right beside it (halo)."""
    a = np.asarray(im, float); al = a[..., 3]; lum = a[..., :3] @ np.array([.3, .59, .11]); solid = al > 235
    if solid.sum() < 50: return 0, 0
    near, (y, x) = nd.distance_transform_edt(~solid, return_distances=True, return_indices=True); e = (al > 40) & (al < 200) & (near < 4); d = (lum - lum[y, x])[e]
    if d.size < 50: return 0, 0
    return round(float((d > 90).mean() * 100), 1), round(float((d < -90).mean() * 100), 1)
def main():
    rows, bad = [], []
    for p, own in sorted(reg.items()):
        src = canvas(os.path.join(A, 'crawl', p + '.webp'), AT); spec = SPEC.get(p) or SPEC[p.replace('-adventurer', '').replace('-vanguard', '').replace('-champion', '')]; E = os.path.join(A, 'equipped', p); body = canvas(os.path.join(E, 'body.webp'), AT) if own.get('bare') else src; face = poly(spec['face']); below = np.asarray(zone(p)) <= 0; soft = lambda q: cv2.blur(q, (7, 7))   # single pixels differ a little because the file is saved again; a real change is wider than that
        hats = [i for i in own['items'] if 'cape' not in i]; capes = [i for i in own['items'] if 'cape' in i]; get = lambda i, b='': canvas(f'{E}/{i}{b}.webp') if i and own['items'][i].get('back' if b else 'front') else None; L = {i: (get(i, '-back'), get(i)) for i in own['items']}
        islands0 = nd.label(np.asarray(src)[..., 3] > 128)[1]; orig = on(src, (43, 37, 64)); solid = np.asarray(src)[..., 3] > 235; so = soft(orig)
        # the yardstick: the untouched portrait, only saved again as small as this character's body file. What differs more than that is a real change
        noise_f = noise_b = 0
        if own.get('bare'):
            size = os.path.getsize(os.path.join(E, 'body.webp')); plain = load(os.path.join(A, 'crawl', p + '.webp')); share = np.asarray(load(os.path.join(E, 'body.webp')))[..., 3].astype(bool).sum() / max(1, np.asarray(plain)[..., 3].astype(bool).sum())
            for q in (88, 84, 78, 72, 66):
                b = io.BytesIO(); plain.save(b, 'WEBP', quality=q, method=6, alpha_quality=95)
                if len(b.getvalue()) * share <= size * 1.03: break
            again = canvas(b, AT); dn = np.abs(soft(on(again, (43, 37, 64))) - so).max(2); noise_f, noise_b = float(dn[face].max()), float(dn[solid].max())
        for h, c in itertools.product([None, *hats], [None, *capes]):
            if not h and not c: continue
            cb, cf = L.get(c, (None, None)); hb, hf = L.get(h, (None, None)); im = stack(cb, hb, body if h else src, cf, hf); al = np.asarray(im)[..., 3]; new = on(im, (43, 37, 64)); d = np.abs(soft(new) - so).max(2)
            alpha = lambda x: np.asarray(x)[..., 3] if x is not None else np.zeros((1024, 1024)); both = int(((alpha(hf) > 128) & (alpha(cf) > 128)).sum()); piece = (alpha(hf) > 8) | (alpha(cf) > 8) | (alpha(cb) > 8) | (alpha(hb) > 8); own_ = nd.binary_dilation(piece, iterations=5)
            lost = int((solid & below & (al < 200)).sum()); wrong = float(d[face & below & ~own_].max()) if (face & below & ~own_).any() else 0; body_ = float(d[solid & below & ~own_ & ~face].max()); covered = float((alpha(hf)[face] > 128).mean() * 100); lab, n = nd.label(al > 100); size = np.sort(nd.sum(al > 100, lab, range(1, n + 1)))[::-1]; loose = [int(s) for s in size[1:] if s > 25]
            old = max([float((np.abs(np.asarray(im, float)[..., :3] - np.asarray(src, float)[..., :3]).max(2)[poly(g) & solid & (al > 128)] < 16).mean() * 100) if (poly(g) & solid & (al > 128)).any() else 0 for g in spec['gone']] or [0]) if h else 0
            ys, xs = np.where(alpha(im) > 40); top, left, right, low = ys.min() / 1024, xs.min() / 1024, (xs.max() + 1) / 1024, (ys.max() + 1) / 1024
            box = lambda x0, y0, w: tuple(round(v, 1) for v in (x0 - w / 6 + left * w * 4 / 3, y0 - w * 224 / 768 + top * w * 4 / 3, x0 - w / 6 + right * w * 4 / 3, y0 - w * 224 / 768 + low * w * 4 / 3)); card, plat = box(10, 17.8, 80), box(15, 18, 70)
            r = dict(character=p, hat=h, cape=c, face_change=round(wrong, 1), body_change=round(body_, 1), saving_again=[round(noise_f, 1), round(noise_b, 1)], face_covered=round(covered, 1), body_missing=lost, loose_parts=loose, hat_over_cape=both, old_hat_left=round(old, 1), card=card, on_platform=plat); why = []
            if wrong > max(8, noise_f + 1.5): why.append(f'face changed ({wrong:.0f})')
            if body_ > max(8, noise_b + 1.5): why.append(f'body changed ({body_:.0f})')
            if covered > 1: why.append(f'hat covers {covered:.0f} % of the face')
            if lost > 20: why.append(f'{lost} px of the body missing')
            if loose and not (h and 'propeller' in h) and len(loose) > max(0, islands0 - 1): why.append(f'loose parts {loose[:4]}')
            if old > 45: why.append('old headwear visible')
            if card[1] < 0 or card[0] < 0 or card[2] > 100: why.append(f'cut off in the card {card}')
            if plat[1] < 0 or plat[0] < 0 or plat[2] > 100: why.append(f'cut off on a platform {plat}')
            r['look'] = why; rows.append(r); bad += [r] if why else []
    edges = {}
    for p, own in reg.items():
        if p not in SPEC: continue
        for i, k in own['items'].items():
            for b in ('', '-back'):
                f = f'{A}/equipped/{p}/{i}{b}.webp'
                if os.path.isfile(f): edges[f'{p}/{i}{b}'] = fringe(load(f))
    out = dict(combinations=len(rows), to_look_at=len(bad), rows=rows, soft_edge_lighter_darker_percent=edges)
    if len(sys.argv) > 2: json.dump(out, open(sys.argv[2], 'w'), indent=1)
    print(len(rows), 'combinations,', len(bad), 'to look at;', 'most hat over cape px:', max(r['hat_over_cape'] for r in rows), '| largest face change (0-255):', max(r['face_change'] for r in rows), '| largest body change:', max(r['body_change'] for r in rows), '| most body missing px:', max(r['body_missing'] for r in rows))
    print('saving again (face, body):', {r['character'].replace('race-', ''): r['saving_again'] + [r['face_change'], r['body_change']] for r in rows if r['hat']})
    for r in bad: print(' ', r['character'], '|', r['hat'], '|', r['cape'], '|', '; '.join(r['look']))
    print('soft edges, most lighter:', sorted(edges.items(), key=lambda x: -x[1][0])[:4], '\n  most darker:', sorted(edges.items(), key=lambda x: -x[1][1])[:4])
if __name__ == '__main__': main()
