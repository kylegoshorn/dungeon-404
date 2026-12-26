"""The heads without their old headwear, once for each character. Every hat and crown uses the same head.
python bare.py <head>            the head as it is, or b_<head>.in.png and .mask.png for the paint-over
python bare.py <head> <painted>  cuts the painted head out: b_<head>.png (transparent, 1024 px, the square of heads.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import cv2, random, math
who = sys.argv[1]; rnd = random.Random(5); p, box, f = region(who); x0, y0, w0 = W[who][1]
P = lambda pts: [((x - x0) * f, (y - y0) * f) for x, y in pts]
def poly(pts, soft=0): m = Image.new('L', (1024, 1024), 0); ImageDraw.Draw(m).polygon(P(pts), fill=255); return np.asarray(m.filter(ImageFilter.GaussianBlur(soft)) if soft else m, float) / 255
def curve(q, n=16, closed=False):
    q = [q[0]] + list(q) + [q[-1]]; o = []
    for i in range(1, len(q) - 2):
        for k in range(n): t = k / n; o.append(tuple(.5 * (2 * q[i][c] + (q[i + 1][c] - q[i - 1][c]) * t + (2 * q[i - 1][c] - 5 * q[i][c] + 4 * q[i + 1][c] - q[i + 2][c]) * t * t + (3 * q[i][c] - q[i - 1][c] - 3 * q[i + 1][c] + q[i + 2][c]) * t ** 3) for c in (0, 1)))
    return o + [q[-1]]
orig = np.asarray(up(portrait(p), box), float); orig[..., :3] = np.where(orig[..., 3:] > 4, orig[..., :3], 0)
Z = np.asarray(Image.fromarray((zone(p) * 255).astype('uint8')).crop(box).resize((1024, 1024), Image.BICUBIC), float) / 255
rgb, al = orig[..., :3].copy(), orig[..., 3] / 255; Z1 = Z > .02
save = lambda: Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).round().astype('uint8'))
def lay(L):
    global rgb, al; a = L[..., 3] / 255 * np.clip(Z, 0, 1); out = a + al * (1 - a); rgb = np.where(out[..., None] > 1e-4, (L[..., :3] * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], 0); al = out
def hair(dome, flow, n, width, cols, right, jitter):
    """a dark body of hair, then many tapered strands from the parting to the edge; gold light on the left, purple on the right"""
    S = 2; im = Image.new('RGBA', (1024 * S,) * 2); d = ImageDraw.Draw(im); lay(np.dstack([np.zeros((1024, 1024, 3)) + cols[0], poly(curve(dome), 2) * 255]))
    for _ in range(n):
        a, b = rnd.choice(flow); t = rnd.random(); L = [(x1 * (1 - t) + x2 * t + rnd.gauss(0, jitter), y1 * (1 - t) + y2 * t + rnd.gauss(0, jitter)) for (x1, y1), (x2, y2) in zip(a, b)]; q = curve(L, 10); c0 = np.array(cols[min(len(cols) - 1, int(rnd.random() ** 1.6 * len(cols)))]); w_ = width * rnd.uniform(.5, 1.3)
        for i in range(len(q) - 1):
            s = i / len(q); (x, y), (x2, y2) = q[i], q[i + 1]; k = np.clip((x - (right - 45)) / 45, 0, 1); g = .72 + .75 * math.exp(-((s - .35) / .22) ** 2); c = c0 * g * (1 - k * .5) + np.array([88, 50, 130]) * k * .5 * g; r = w_ * f * S / 3.2 * (1 - s ** 1.8) * .5 + .8; X, Y = (x - x0) * f * S, (y - y0) * f * S; X2, Y2 = (x2 - x0) * f * S, (y2 - y0) * f * S; d.line((X, Y, X2, Y2), fill=tuple(int(min(255, v)) for v in c) + (255,), width=max(1, int(2 * r)))
    lay(np.asarray(im.resize((1024, 1024), Image.LANCZOS), float))
DARK = [(30, 20, 20), (46, 30, 26), (62, 40, 31), (88, 56, 36), (138, 88, 42)]
if who in ('human', 'humang'):
    boy = who == 'human'
    old = poly([(318, 30), (486, 30), (486, 124), (462, 124), (452, 112), (444, 105), (430, 101), (405, 101), (388, 104), (374, 111), (364, 121), (356, 132), (349, 142), (338, 142), (335, 126), (334, 100)]) if boy else poly([(322, 30), (492, 30), (492, 122), (462, 121), (455, 112), (448, 103), (430, 91), (420, 92), (400, 101), (378, 109), (366, 118), (357, 128), (351, 141), (344, 141), (338, 131), (333, 122), (333, 100)])
    al = al * (1 - old * Z1)
    if boy:
        dome = [(330, 146), (321, 126), (324, 106), (334, 88), (347, 73), (366, 62), (390, 55), (415, 54), (438, 60), (455, 72), (466, 88), (470, 106), (466, 124), (450, 118), (425, 108), (395, 106), (372, 114), (352, 146), (330, 146)]
        top = (404, 62); flow = [([(404, 60), (372, 66), (346, 88), (326, 122)], [(400, 72), (376, 82), (358, 104), (346, 140)]), ([(406, 64), (392, 78), (378, 96), (366, 118)], [(414, 62), (408, 78), (402, 92), (398, 108)]), ([(410, 60), (424, 72), (430, 90), (432, 108)], [(416, 58), (446, 68), (460, 88), (466, 116)]), ([(396, 58), (372, 56), (352, 70), (336, 84)], [(404, 56), (388, 50), (370, 56), (356, 60)]), ([(412, 56), (430, 54), (446, 62), (460, 70)], [(414, 60), (440, 66), (458, 80), (474, 96)])]
        hair(dome, flow, 420, 7.5, DARK, 470, 2.6)
    else:
        dome = [(345, 141), (336, 130), (333, 112), (337, 94), (347, 78), (363, 66), (384, 59), (406, 58), (426, 62), (441, 72), (451, 86), (456, 102), (456, 116), (446, 106), (428, 96), (408, 98), (384, 107), (364, 120), (352, 141), (345, 141)]
        flow = [([(430, 94), (404, 74), (368, 78), (336, 118)], [(404, 100), (384, 98), (362, 108), (342, 134)]), ([(446, 100), (420, 64), (376, 62), (334, 108)], [(430, 94), (404, 74), (368, 78), (336, 118)]), ([(424, 88), (438, 86), (448, 96), (456, 114)], [(428, 72), (444, 76), (454, 92), (458, 112)])]
        hair(dome, flow, 330, 6.0, DARK, 458, 1.6)
    free = poly(curve(dome), 0); free = np.maximum(free, old * (cv2.dilate(free, np.ones((41, 41))) > 0))
elif who in ('slime', 'slimeg'):
    if who == 'slime':
        old = poly([(190, 20), (560, 20), (560, 190), (522, 184), (512, 177.5), (503, 169), (494, 161), (482, 149), (470, 142), (455, 137.5), (438, 136), (420, 140), (411, 145), (398, 154), (384, 165), (360, 173), (336, 179), (318, 189), (297, 204), (280, 216), (267, 227.5), (253, 239), (247, 249), (238.5, 263), (234, 266), (190, 266)])
        edge = curve([(227, 284), (236, 262), (251, 230), (261, 198), (274, 166), (294, 136), (322, 110), (356, 90), (394, 78), (430, 74), (460, 78), (482, 92), (497, 114), (506, 146), (515, 177), (526, 200), (541, 230)])
    else:
        old = poly([(190, 10), (580, 10), (580, 190), (530, 184), (520, 178), (508, 160), (496, 148), (482, 139), (462, 131), (447, 128), (430, 135), (412, 145), (394, 154), (376, 163), (352, 172), (336, 178), (318, 182), (306, 180), (301, 163), (290, 154), (268, 153), (240, 152), (190, 150)])
        edge = curve([(262, 214), (258, 196), (262, 176), (276, 150), (300, 125), (330, 104), (364, 88), (400, 79), (434, 77), (464, 82), (484, 95), (497, 113), (508, 138), (519, 166), (527, 190), (541, 218)])
    dark = (orig[..., 0] > orig[..., 1] * .84) & (orig[..., :3].sum(2) < 330) & (cv2.dilate((old > .5).astype('uint8'), np.ones((61, 61))) > 0) & (Z > .5)   # what is left of the shadow under the old cap
    old = np.maximum(old, cv2.GaussianBlur(cv2.dilate(dark.astype('uint8'), np.ones((13, 13))).astype(float), (0, 0), 2) * (Z > .5))
    m = np.asarray(Image.fromarray((poly(edge + [(541, 320), (262, 320)]) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.3)), float) / 255; old = old * Z1; keep = al * (1 - old)
    hole = ((m > .3) & (keep < .98)).astype('uint8'); src = np.where(keep[..., None] > .98, rgb, 0); wt = (keep > .98).astype(float); s1 = cv2.GaussianBlur(src * wt[..., None], (0, 0), 60); s0 = cv2.GaussianBlur(wt, (0, 0), 60)[..., None]; fill = s1 / np.maximum(s0, 1e-4)
    fill = fill * .45 + np.array([98, 176, 120]) * .55; yy, xx = np.mgrid[0:1024, 0:1024]; X, Y = xx / f + x0, yy / f + y0; q = np.clip((X - 410) / 110, 0, 1)[..., None]; fill = fill * (1 - .35 * q) + np.array([132, 140, 190]) * .35 * q
    e_ = np.clip((X - 375) / 85, 0, 1)[..., None]; e_ = e_ * e_ * (3 - 2 * e_); inside = cv2.distanceTransform((m > .5).astype('uint8'), cv2.DIST_L2, 5) / f; g = np.exp(-(inside / 3) ** 2)[..., None] * .85 + np.exp(-(inside / 13) ** 2)[..., None] * .30; fill = fill * (1 - g) + (np.array([255, 226, 118]) * (1 - e_) + np.array([188, 142, 245]) * e_) * g
    gp, gb, _ = region('slime'); gel = np.asarray(up(portrait(gp), gb), float)   # real gel of this folk, with folds of light and bubbles, turned to follow the round forehead
    for sx, sy, w_, h_, cx, cy, ang, sc, st in (((372, 905, 330, 210, 455, 700, -14, 1.15, .95), (372, 905, 330, 210, 640, 625, 12, .9, .55)) if who == 'slime' else ((372, 905, 330, 210, 500, 690, -8, 1.1, .9), (372, 905, 330, 210, 690, 640, 14, .9, .55))):
        g_ = cv2.getRotationMatrix2D((sx, sy), ang, sc); g_[:, 2] += (cx - sx, cy - sy); mv = cv2.warpAffine(gel[..., :3].astype('float32'), g_, (1024, 1024), flags=cv2.INTER_CUBIC); full = (gel[..., 3] > 250).astype('uint8'); full[-2:] = 0; full[:, :2] = 0; full = cv2.erode(full, np.ones((3, 3)), iterations=34)
        ok = cv2.warpAffine(cv2.GaussianBlur(full.astype('float32'), (0, 0), 16), g_, (1024, 1024)); el = np.clip(1.25 - np.hypot((xx - cx) / (w_ * .62), (yy - cy) / (h_ * .62)), 0, 1) * ok; el = cv2.GaussianBlur(el.astype('float32'), (0, 0), 14)[..., None] * st; fill = fill * (1 - el) + mv.clip(0, 255) * el
    im = Image.new('RGBA', (1024, 1024)); d = ImageDraw.Draw(im)
    for a, b, c, wd in (((300, 150), (345, 112), (410, 96), 7), ((330, 168), (372, 134), (430, 116), 4), ((292, 182), (312, 160), (340, 146), 5)): d.line(P(curve([a, b, c])), fill=(236, 250, 150, 170), width=int(wd * f), joint='curve')
    for x, y, r in ((372, 120, 7), (392, 106, 4), (440, 104, 5), (352, 140, 3.5), (466, 118, 3)): d.ellipse(((x - r - x0) * f, (y - r - y0) * f, (x + r - x0) * f, (y + r - y0) * f), outline=(238, 252, 200, 220), width=int(1.1 * f)); d.ellipse(((x - r * .5 - x0) * f, (y - r * .6 - y0) * f, (x - x0) * f, (y - r * .1 - y0) * f), fill=(255, 255, 235, 230))
    L = np.asarray(im, float); L[..., :3] *= L[..., 3:] / 255; L = cv2.GaussianBlur(L, (0, 0), 3); fill = fill * (1 - L[..., 3:] / 255) + L[..., :3]
    k = cv2.GaussianBlur(cv2.erode((keep > .98).astype('uint8'), np.ones((9, 9))).astype(float), (0, 0), 3); rgb = np.where(Z1[..., None], rgb * k[..., None] + fill * (1 - k[..., None]), rgb); al = np.where(Z1, np.maximum(keep, m), al); al = al * np.where(Z1, np.maximum(m, keep * (Y > 150)), 1); free = np.clip(1 - k, 0, 1) * (cv2.dilate(m, np.ones((31, 31))) > .5)
elif who in ('robot', 'robotg'):
    if who == 'robot':
        top, ant = poly([(318, 40), (446, 40), (446, 96.5), (418, 98), (398, 100), (372, 101.5), (350, 104), (336, 107), (321, 112), (317, 100)]), poly([(292, 60), (319, 60), (319, 92), (321, 128), (300, 128), (300, 92), (292, 90)]); al = al * (1 - top * (1 - ant) * Z1)
        dx, dy = round(-30 * f), round(2.2 * f); src = np.roll(orig, (-dy, -dx), (0, 1)); lay(np.dstack([src[..., :3], poly([(392, 90), (419, 90), (419, 110), (398, 111.5), (392, 111.5)], 3) * src[..., 3]])); al = al * (1 - top * (1 - ant) * Z1)   # the hole of the cable, covered with the same frame a little further left
    else:
        top, ant = poly([(313, 40), (474, 40), (474, 97), (452, 97.5), (400, 97.5), (383, 98.5), (364, 101), (345, 104.5), (333, 109), (326, 113), (320.5, 112.5), (316.5, 78)]), poly([(292, 50), (318, 50), (316, 73), (319.5, 113), (308, 116), (300, 80)]); al = al * (1 - top * (1 - ant) * Z1)
    save().save(f'b_{who}.png'); sys.exit()
else: save().save(f'b_{who}.png'); sys.exit()   # raccoonfolk never wore anything on the head
if len(sys.argv) < 3:
    pic = save(); over(pic).save(f'b_{who}.in.png'); Image.fromarray((np.asarray(Image.fromarray((free * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)), float) * np.clip(Z, 0, 1)).clip(0, 255).astype('uint8')).save(f'b_{who}.mask.png'); sys.exit()
q = np.asarray(Image.open(sys.argv[2]).convert('RGB'), float); bg = np.median(q[:100].reshape(-1, 3), axis=0); d = cv2.GaussianBlur(np.sqrt((((q - bg) * np.array([1, 1.15, 1])) ** 2).sum(axis=2)), (0, 0), 1.0); soft = np.clip((d - 7) / 13, 0, 1)
if who in ('slime', 'slimeg'):   # the new gel takes over the color of the old gel where they meet, and slowly returns to its own
    G = lambda v, r: cv2.GaussianBlur(v.astype('float32'), (0, 0), r); tone = orig[..., :3].sum(2); ring = (cv2.dilate((free > .5).astype('uint8'), np.ones((45, 45))) > 0) & (Z < .05) & (orig[..., 3] > 250) & (orig[..., 1] > orig[..., 0] * .95) & (tone > 210) & (tone < 560)
    inn = (free > .9) & (soft > .95) & (cv2.dilate(ring.astype('uint8'), np.ones((61, 61))) > 0); far = cv2.distanceTransform((~ring).astype('uint8'), cv2.DIST_L2, 5); wide = lambda v, m: G(v * m[..., None], 34) / np.maximum(G(m, 34), 1e-6)[..., None]
    dif = wide(orig[..., :3], ring) - wide(q, inn); ok = np.clip(np.minimum(G(ring, 34), G(inn, 34)) * 60, 0, 1); dif = G(dif * ok[..., None], 14); q = q + dif * (np.exp(-(far / 70) ** 2) * np.clip(free, 0, 1) * soft)[..., None]
body = cv2.morphologyEx((soft > .5).astype('uint8'), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))); n, lab, st, _ = cv2.connectedComponentsWithStats(1 - body, connectivity=4); outer = set(lab[0]) | set(lab[:, 0]) | set(lab[:, -1])
for i in range(1, n):
    if i not in outer and st[i][4] < 6000: body[lab == i] = 1
soft = np.maximum(soft, cv2.erode(body, np.ones((7, 7)))); n, lab, st, _ = cv2.connectedComponentsWithStats((soft > .15).astype('uint8')); soft = soft * cv2.dilate(np.isin(lab, [i for i in range(1, n) if st[i][4] > 5000]).astype('uint8'), np.ones((3, 3)))
near = (cv2.dilate((free > .3).astype('uint8'), np.ones((15, 15))) > 0) & Z1; a = np.where(near, soft, orig[..., 3] / 255 * np.where(Z1, 1 - old, 1)); A = a[..., None]; c = np.where(near[..., None], np.where(A > .04, (q - (1 - A) * bg) / np.maximum(A, .04), 0), orig[..., :3]).clip(0, 255); zz = np.clip(Z, 0, 1)[..., None]
o4 = np.dstack([orig[..., :3] * orig[..., 3:] / 255, orig[..., 3:]]); n4 = np.dstack([c * A, A * 255]); r4 = n4 * zz + o4 * (1 - zz); out = np.dstack([np.where(r4[..., 3:] > 0, r4[..., :3] * 255 / np.maximum(r4[..., 3:], 1e-3), 0), r4[..., 3]]); Image.fromarray(out.clip(0, 255).round().astype('uint8')).save(f'b_{who}.png')
