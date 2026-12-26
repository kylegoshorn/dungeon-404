"""From the paint-over to the delivered file: cut-out, original pixels everywhere outside the repaint area, 1024 canvas, transparent."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import re, cv2
who, src, mix = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else .35
ITEM = 'item-viking-helmet-of-indoor-voice'; p, box, f = region(who); w = box[2] - box[0]
paint = np.asarray(Image.open(src).convert('RGB'), float); u = np.asarray(Image.open(f'u_{who}.png'), float); flat = np.asarray(Image.open(f'u_{who}_flat.png'), float); free = np.asarray(Image.open(f'm_{who}.png'), float) / 255
crop = tuple(map(int, re.search(rf"'{who}':\s+dict\(.*?crop=\(([^)]*)\)", open(os.path.join(HERE, 'helmet.py')).read())[1].split(','))); hr = Image.open(f'r_{who}.png').convert('RGBA'); layer = Image.new('RGBA', (3072, 3072)); layer.paste(hr.resize((crop[2] * 3,) * 2, Image.LANCZOS), ((crop[0] + AT[0]) * 3, (crop[1] + AT[1]) * 3)); ha = np.asarray(layer.crop(tuple(v * 3 for v in box)).resize((1024, 1024), Image.LANCZOS), float)[..., 3] / 255
if who == 'raccoon':
    # This head never wore a hat, so the fur under the rim is the original fur. It replaces two marks the paint-over invented there (loose rings, a white squiggle).
    o = np.asarray(over(up(portrait(p), box), (43, 37, 64)), float); m = Image.new('L', (1024, 1024)); d_ = ImageDraw.Draw(m)
    for e in ((352, 640, 510, 760), (722, 612, 790, 684)): d_.ellipse(e, fill=255)
    m = cv2.GaussianBlur(np.asarray(m, float), (0, 0), 7)[..., None] / 255 * (1 - np.clip(ha * 1.5, 0, 1))[..., None]; shade = 1 - .5 * np.clip(cv2.GaussianBlur(np.roll(ha, 10, 0), (0, 0), 9) * 1.5, 0, 1)[..., None]
    paint = paint * (1 - m) + o * shade * m
# keep the crisp light and edges of the 3D render in the metal, and the brushwork of the paint-over
hm = cv2.GaussianBlur(ha, (0, 0), 1.2)[..., None] * mix; rgb = paint * (1 - hm) + flat * hm
bg = np.median(paint[:120].reshape(-1, 3), axis=0); d = np.sqrt((((paint - bg) * np.array([1, 1.15, 1])) ** 2).sum(axis=2)); d = cv2.GaussianBlur(d, (0, 0), 1.0); soft = np.clip((d - 7) / 13, 0, 1); soft = np.maximum(soft, cv2.morphologyEx(soft, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))) * (cv2.GaussianBlur(soft, (0, 0), 6) > .5))
near = (cv2.dilate((free > .5).astype('uint8'), np.ones((9, 9))) > 0); hair = np.where(near, soft, 0); cap = cv2.dilate((ha > .5).astype('uint8'), np.ones((17, 17))) > 0; low = np.where(cap.any(axis=0), 1023 - cap[::-1].argmax(axis=0), -1); beside = cap & (np.arange(1024)[:, None] < low[None] - 22)
hair = np.where(beside, 0, hair)  # beside the metal only the edge of the metal counts, so no dark line is left around it
solid = cv2.erode((u[..., 3] > 250).astype('uint8'), np.ones((13, 13))) > 0
inner = cv2.morphologyEx((soft > .5).astype('uint8'), cv2.MORPH_CLOSE, np.ones((15, 15))); inner = cv2.erode(inner, np.ones((5, 5))).astype(float); inner = np.where(beside, 0, inner)
al = np.maximum.reduce([np.where(near, 0, u[..., 3] / 255), ha, hair, solid.astype(float), inner * near])
n, lab, st, _ = cv2.connectedComponentsWithStats((al > .15).astype('uint8')); keep = np.isin(lab, [i for i in range(1, n) if st[i][4] > 6000]); al = al * cv2.dilate(keep.astype('uint8'), np.ones((3, 3)))
n, lab, st, _ = cv2.connectedComponentsWithStats((al < .97).astype('uint8'), connectivity=4); outer = set(lab[0]) | set(lab[:, 0]) | set(lab[:, -1])
for i in range(1, n):  # pinholes inside the hair are not background
    if i not in outer and st[i][4] < 2600: al[lab == i] = 1
if who == 'human':  # above the rim line there is only metal: hair that the paint-over put behind the dome is removed
    import math; from heads import POSE; h_ = POSE['human']; yy, xx = np.mgrid[0:1024, 0:1024]; x0_, y0_ = W[who][1][:2]; r_ = math.radians(h_['roll']); v_ = (-(xx / f + x0_ - h_['cx']) * math.sin(r_) + (yy / f + y0_ - h_['cy']) * math.cos(r_)) / h_['rx']; al = np.where(v_ < -.13, ha, al)
if who == 'human': al = np.where(near & (ha < .5), np.minimum(al, np.clip((d - 9) / 12, 0, 1)), al)  # gaps between the curls stay open, also on light pages
rgb0 = rgb.copy(); a = al[..., None]; rgb = np.where(a > .04, (rgb - (1 - a) * bg) / np.maximum(a, .04), 0).clip(0, 255)
# colour of nearly clear pixels: taken from their solid neighbours, so no dark fringe is left
pre = cv2.GaussianBlur(np.dstack([rgb * (al > .9)[..., None], (al > .9).astype(float)]), (0, 0), 2.5); near_rgb = pre[..., :3] / np.maximum(pre[..., 3:], 1e-3); t = np.clip((.85 - al) / .5, 0, 1)[..., None] * (pre[..., 3:] > .02); rgb = rgb * (1 - t) + near_rgb * t
P = np.dstack([rgb * a, al * 255]).astype('float32'); small = cv2.resize(P, (w, w), interpolation=cv2.INTER_AREA); A = small[..., 3:]; small = np.dstack([np.where(A > 0, small[..., :3] * 255 / np.maximum(A, 1e-3), 0), A[..., 0]])
orig = np.asarray(portrait(p), float); new = orig.copy(); new[box[1]:box[3], box[0]:box[2]] = small; z = zone(p)[..., None]
if who == 'slime':
    # Two small places by hand: the body edge below the rim continues the character's own edge, with its own surface (mirrored at the border of the area).
    H = np.asarray(layer.resize((1024, 1024), Image.LANCZOS), float)[..., 3] / 255; yy, xx = np.mgrid[0:1024, 0:1024].astype(np.float32); A0 = orig[..., 3] > 128
    left = np.array([np.argmax(r) if r.any() else 0 for r in A0], float); right = np.array([1023 - np.argmax(r[::-1]) if r.any() else 1023 for r in A0], float)
    def edge(y0, y1, xs, side, inner, outer):
        global new
        e0 = np.median(xs[y0:y0 + 3]); y = yy[y1:y0]; k = (xs[y0 + 40] - xs[y0]) / 40; t = (y0 - y); xc = e0 - k * t + side * .0016 * t * t  # the edge goes on in the same direction and rounds off a little
        d = (xx[y1:y0] - xc) * side; my = 2 * y0 - y; mx = np.interp(my.ravel(), np.arange(1024), cv2.GaussianBlur(xs[None].astype('float32'), (9, 1), 0)[0]).reshape(my.shape) + d * side
        src = cv2.remap(np.dstack([orig[..., :3], orig[..., 3]]).astype('float32'), mx.astype('float32'), my.astype('float32'), cv2.INTER_LINEAR)
        w = np.clip((outer - d) / (outer - inner), 0, 1)[..., None]; w = w * w * (3 - 2 * w); near_x = (np.abs(d) < 60)[..., None]; part = new[y1:y0]; a = np.clip(d + .5, 0, 1)
        shade = 1 - .3 * np.clip(cv2.GaussianBlur(H, (0, 0), 7)[y1:y0] * 1.6, 0, 1)[..., None]
        rgbn = np.where(near_x, part[..., :3] * (1 - w) + src[..., :3] * shade * w, part[..., :3]); al2 = np.where(np.abs(d) < 60, np.where(d < 1, a * 255, np.maximum(part[..., 3], 255 * (d >= 1))), part[..., 3])
        h = H[y1:y0]; al2 = np.where((d < 0) | (d < 60), np.maximum(al2 * (1 - h), 0) + h * part[..., 3], part[..., 3]); new[y1:y0] = np.dstack([rgbn * (1 - h[..., None]) + part[..., :3] * h[..., None], al2])
    # the fold beside the brow: the colour of the forehead instead of a dark gap
    fold = cv2.GaussianBlur(((xx > 588) & (xx < 650) & (yy > 336) & (yy < 412)).astype('float32'), (0, 0), 3) * (1 - H); body_c = np.array([92., 160., 122.]); lum = new[..., :3] @ np.array([.3, .59, .11]); low = np.clip((112 - lum) / 45, 0, 1) * fold
    new[..., :3] = new[..., :3] * (1 - low[..., None]) + body_c * (1 - .22 * np.clip(cv2.GaussianBlur(H, (0, 0), 6) * 2, 0, 1))[..., None] * low[..., None]
    edge(493, 400, left, 1, 16, 40); edge(412, 330, right, -1, 7, 15)
prem = lambda q: np.dstack([q[..., :3] * q[..., 3:] / 255, q[..., 3]]); m = prem(new) * z + prem(orig) * (1 - z); out = np.dstack([np.where(m[..., 3:] > 0, m[..., :3] * 255 / np.maximum(m[..., 3:], 1e-3), 0), m[..., 3]]); out = np.where(z > 0, out, orig)
os.makedirs('delivered', exist_ok=True); im = Image.fromarray(out.clip(0, 255).round().astype('uint8')); im.save(f'delivered/{p}__{ITEM}.png')
assert (np.asarray(im)[z[..., 0] == 0] == np.asarray(portrait(p))[z[..., 0] == 0]).all(); print(p, 'pixels outside the area unchanged:', int((z == 0).sum()))
x, y, ww = SPEC[p]['crop']; b = (x + 128 - 60, y + 224 - 160, x + 128 + ww + 60, y + 224 - 160 + ww + 120)
s = Image.new('RGB', (2020, 1000)); 
for i, (q, c) in enumerate(((im, (43, 37, 64)), (im, (225, 220, 210)))): s.paste(over(q, c).crop(b).resize((1000, 1000), Image.LANCZOS), (i * 1020, 0))
s.save(f'f_{who}.png')
