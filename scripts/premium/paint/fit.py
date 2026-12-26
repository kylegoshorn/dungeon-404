"""One hat on one character, before and after the paint-over.
python fit.py under <item> <head>            hat render + bare head (bare.py) -> u_*.png (transparent), u_*_flat.png, m_*.png
python fit.py done  <item> <head> <painted>  painted picture -> delivered/<portrait>__<item id>.png, original pixels everywhere outside the repaint area"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
from heads import POSE
import cv2, math
ID = dict(crown='item-crown-of-temporary-royalty', wizard='item-wizard-hat-of-questionable-origin', pirate='item-pirate-hat-of-legal-sailing', tophat='item-top-hat-of-corporate-formality', propeller='item-propeller-crown-of-ascension', viking='item-viking-helmet-of-indoor-voice', cap='item-the-thinking-cap')
OPEN = ('crown', 'propeller')   # the top of the head shows through these
# ears that stand in front of the hat (portrait pixels); everything else of the head goes under it
EARS = {'raccoon': [[(262, 78), (300, 78), (322, 100), (330, 128), (322, 150), (262, 160)], [(455, 88), (462, 60), (486, 36), (512, 60), (512, 124), (486, 128), (470, 104)]],
        'raccoong': [[(290, 88), (322, 90), (348, 106), (352, 126), (330, 152), (290, 170)], [(441, 84), (456, 60), (478, 40), (512, 60), (512, 124), (490, 126), (468, 110), (452, 100)]]}
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def square(item, who):
    if item != 'viking': return POSE[who]['crop']
    import re; return tuple(map(int, re.search(rf"'{who}':\s*dict\(.*?crop=\(([^)]*)\)", open(os.path.join(HERE, 'helmet.py')).read())[1].split(',')))
def setup(item, who, render):
    p, box, f = region(who); C = POSE[who]; x0, y0, w0 = W[who][1]; cx, cy, cw = square(item, who)
    n = 3; layer = Image.new('RGBA', (1024 * n, 1024 * n)); layer.paste(Image.open(render).convert('RGBA').resize((cw * n, cw * n), Image.LANCZOS), ((cx + AT[0]) * n, (cy + AT[1]) * n))
    hat = np.asarray(layer.crop(tuple(v * n for v in box)).resize((1024, 1024), Image.LANCZOS), float)
    yy, xx = np.mgrid[0:1024, 0:1024]; X, Y = xx / f + x0, yy / f + y0; r = math.radians(C['roll']); dx, dy = X - C['cx'], Y - C['cy']; u, v = (dx * math.cos(r) + dy * math.sin(r)) / C['rx'], (-dx * math.sin(r) + dy * math.cos(r)) / C['rx']   # along the rim, and below it
    Z = np.clip(np.asarray(Image.fromarray((zone(p) * 255).astype('uint8')).crop(box).resize((1024, 1024), Image.BICUBIC), float) / 255, 0, 1)
    ears = np.zeros((1024, 1024))
    for e in EARS.get(who, []): m = Image.new('L', (1024, 1024)); ImageDraw.Draw(m).polygon([((x - x0) * f, (y - y0) * f) for x, y in e], fill=255); ears = np.maximum(ears, np.asarray(m, float) / 255)
    return p, box, f, C, hat, u, v, Z, ears
def compose(item, who, render):
    p, box, f, C, hat, u, v, Z, ears = setup(item, who, render); head = np.asarray(Image.open(f'b_{who}.png'), float); rgb, al = head[..., :3], head[..., 3] / 255; ha = hat[..., 3] / 255
    ear = blur(ears, 1.5) * al if ears.any() else ears
    if item in ('wizard', 'cap'): hat[..., :3] *= (1 - .62 * np.exp(-((v + .02) / .17) ** 2) * np.clip((1.25 - np.abs(u)) / .3, 0, 1))[..., None]   # the underside is dark where the head goes in
    # the part of the head that is inside the hat: gone, unless the hat is open
    line = -.06; inside = np.clip((line - v) / .05, 0, 1)
    if item in OPEN: inside = np.maximum(inside * np.clip((np.abs(u) - .90) / .06, 0, 1), np.clip((-v - C['top'] * np.sqrt(np.clip(1 - (u / .95) ** 2, 0, 1))) / .04, 0, 1) * (v < -.04))   # pressed down to the height that headwear.py expects
    if who.startswith('robot'):   # the antenna stays; the box is flat, so nothing of it is above the rim
        inside = inside * (np.abs(u) < 1.02)
    al = al * (1 - inside * (1 - ear) * (Z > .02))
    # contact: a narrow dark line under the rim, a wider soft shadow further down
    sh = np.clip(blur(np.roll(ha, round(4 * f / 3.2), 0), 2.2 * f / 3.2) * .55 + blur(np.roll(ha, round(12 * f / 3.2), 0), 8 * f / 3.2) * .50, 0, .74) * (1 - ear * .6) * np.clip(cv2.distanceTransform((Z > .5).astype('uint8'), cv2.DIST_L2, 5) / (7 * f), 0, 1)   # fades out before the area ends, so no line is left there
    shade = (1 - sh)[..., None]; tint = np.array([1.0, .90, .96]); rgb = rgb * shade * (1 - sh[..., None] * (1 - tint)); hat_a = ha * (1 - ear); a = hat_a * Z
    out = a + al * (1 - a); col = np.where(out[..., None] > 1e-4, (hat[..., :3] * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], 0)
    lost = float((ha * (1 - Z)).sum() / max(1, ha.sum())); free = np.maximum(cv2.dilate((hat_a > .3).astype('uint8'), np.ones((13, 13))).astype(float) * .9, np.clip(sh * 1.4, 0, .8) * (al > .02)); free = free * (1 - ear)
    return p, box, f, col, out, hat_a, free * Z, lost, inside, ear, sh
def finish(item, who, painted, mix=.35):
    p, box, f, col, out, ha, free, lost, inside, ear, sh = compose(item, who, f'h_{item}_{who}.png'); C = POSE[who]; x0, y0, w0 = W[who][1]; w = box[2] - box[0]; human = who.startswith('human')
    paint = np.asarray(Image.open(painted).convert('RGB'), float); bg = np.median(paint[:100].reshape(-1, 3), axis=0); flat = np.asarray(over(Image.fromarray(np.dstack([col, out * 255]).clip(0, 255).round().astype('uint8'))), float)
    yy, xx = np.mgrid[0:1024, 0:1024]; r = math.radians(C['roll']); v = (-(xx / f + x0 - C['cx']) * math.sin(r) + (yy / f + y0 - C['cy']) * math.cos(r)) / C['rx']
    # the hat: brushwork of the paint-over, with the crisp light and edges of the 3D render
    hm = blur(ha, 1.2)[..., None] * mix; rgb = paint * (1 - hm) + flat * hm; al = out.copy(); near = (cv2.dilate((free > .3).astype('uint8'), np.ones((9, 9))) > 0) & (ear < .5); h1 = np.clip(ha * 1.02, 0, 1)
    if human:   # hair pressed out under the rim comes from the paint-over; the gaps between the curls stay open
        d = blur(np.sqrt((((paint - bg) * np.array([1, 1.15, 1])) ** 2).sum(axis=2)), 1.0); soft = np.clip((d - 9) / 12, 0, 1); low = near & (v > -.13) & (h1 < .5); n, lab, st, _ = cv2.connectedComponentsWithStats((soft < .9).astype('uint8'), connectivity=4)
        for i in range(1, n):
            if st[i][4] < 160: soft[lab == i] = 1
        al = np.where(low, np.maximum(soft, h1), al); mine = near
    else: mine = near & (h1 > .02)   # fur, metal and slime keep their own surface, with the shadow of the rim
    k = np.where(mine, 1.0, 0.0); k = np.where(h1 > .02, np.maximum(k * h1, 0) if not human else k, k)[..., None]
    if item in OPEN and human: k = np.where((v < -.13) & (h1 < .5), 0, k[..., 0])[..., None]   # the hair inside the crown: from the bare head
    A = al[..., None]; clean = np.where(A > .04, (rgb - (1 - A) * bg) / np.maximum(A, .04), 0).clip(0, 255); rgb = clean * k + np.where(A > 0, col, 0) * (1 - k)
    pre = np.dstack([rgb * (al > .9)[..., None], (al > .9).astype(float)]); pre = blur(pre, 2.5); t = np.clip((.85 - al) / .5, 0, 1)[..., None] * (pre[..., 3:] > .02) * near[..., None]; rgb = rgb * (1 - t) + pre[..., :3] / np.maximum(pre[..., 3:], 1e-3) * t   # no dark fringe
    n, lab, st, _ = cv2.connectedComponentsWithStats((al > .15).astype('uint8')); al = al * cv2.dilate(np.isin(lab, [i for i in range(1, n) if st[i][4] > 1500]).astype('uint8'), np.ones((3, 3)))
    small = cv2.resize(np.dstack([rgb * al[..., None], al * 255]).astype('float32'), (w, w), interpolation=cv2.INTER_AREA); full = np.asarray(portrait(p), float); prem = np.dstack([full[..., :3] * full[..., 3:] / 255, full[..., 3]]); new = prem.copy(); new[box[1]:box[3], box[0]:box[2]] = small; z = zone(p)[..., None]; m = new * z + prem * (1 - z)
    res = np.dstack([np.where(m[..., 3:] > 0, m[..., :3] * 255 / np.maximum(m[..., 3:], 1e-3), 0), m[..., 3]]); res = np.where(z > 0, res, full).clip(0, 255).round().astype('uint8'); assert (res[z[..., 0] == 0] == np.asarray(portrait(p))[z[..., 0] == 0]).all()
    os.makedirs('delivered', exist_ok=True); im = Image.fromarray(res); im.save(f'delivered/{p}__{ID[item]}.png'); return im, p, box
if __name__ == '__main__':
    mode, item, who = sys.argv[1:4]; k = f'{item}_{who}'
    if mode == 'under':
        p, box, f, col, out, ha, free, lost, *_ = compose(item, who, f'h_{k}.png'); im = Image.fromarray(np.dstack([col, out * 255]).clip(0, 255).round().astype('uint8')); im.save(f'u_{k}.png'); over(im).save(f'u_{k}_flat.png'); Image.fromarray((blur(free, 4) * 255).clip(0, 255).astype('uint8')).save(f'm_{k}.png'); print(k, f'hat outside the repaint area: {lost:.1%}')
    else:
        im, p, box = finish(item, who, sys.argv[4], float(sys.argv[5]) if len(sys.argv) > 5 else .35); s = Image.new('RGB', (2020, 1000))
        for i, c in enumerate(((43, 37, 64), (225, 220, 210))): s.paste(over(im, c).crop(box).resize((1000, 1000), Image.LANCZOS), (i * 1020, 0))
        s.save(f'f_{k}.png'); print(p, ID[item], 'finished, original pixels outside the area unchanged')
