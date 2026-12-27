"""Natural skin tones for the two human characters, from the one approved painting. Prototype, not part of the game.
  python skin.py mask <out folder>        the two skin masks, as pictures
  python skin.py tones <out folder>       12 portraits: 2 characters x 6 tones ('tan' is the original, byte for byte the same pixels)
  python skin.py files <out folder>       the same as the game would load them, with the headwear-ready bodies and small versions

How it works, for every skin pixel:
  1. mask: how much of the pixel is skin (0 to 1). Color decides, hand-drawn limits keep eyes, teeth, hair, cloth and leather out.
  2. the orange and violet rim light and the white glints are taken off. They belong to the light, not to the skin.
  3. what is left says how brightly this spot is lit. That brightness is looked up on the ramp of the new tone (shadow, middle, light). Freckles, blush and lips keep their difference to the skin around them.
  4. the light is put back on top.
Nothing outside the mask changes, not by one step of one color. Transparency never changes.

Equipment needs no painting per tone, because an equipment picture must not contain skin:
  hat_layer()   everything a painted hat changes on the headwear-ready head. The hat's shadow on the forehead is kept as transparent black, so it darkens every tone alike.
  cape_back()   the cape continues a few pixels behind the body, so neither the old skin color nor a gap shows along the arms.
  worn()        cape behind + body in the chosen tone + cape in front + hat. This is the order the game uses (src/lib/art/stage/compose.ts).
  python skin.py equipment <out folder>  makes these layers for the painted human equipment and measures them"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from PIL import Image, ImageDraw
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); ART = os.path.join(ROOT, 'public/art/crawl')
TONES = ('fair', 'light', 'medium', 'tan', 'deep', 'dark'); LABEL = dict(zip(TONES, ('Fair', 'Light', 'Medium', 'Tan', 'Deep', 'Dark'))); OWN = 'tan'   # the tone the characters were painted in
KEYS = (0, 60, 90, 120, 150, 180, 210, 240, 255)   # red of the original, from deep shadow to full light
RAMP = {   # measured on the arms and the cheek of the original; the other five are painted by hand as ramps
 'tan':    ((0, 0, 0), (60, 8, 1), (90, 17, 3), (120, 40, 11), (150, 62, 27), (180, 82, 41), (210, 105, 53), (240, 134, 74), (255, 148, 85)),
 'fair':   ((0, 0, 0), (92, 40, 32), (138, 68, 53), (176, 99, 78), (202, 127, 102), (222, 154, 126), (241, 184, 153), (253, 209, 178), (255, 224, 199)),
 'light':  ((0, 0, 0), (80, 31, 21), (122, 54, 37), (160, 83, 57), (186, 106, 76), (209, 131, 97), (231, 159, 120), (248, 188, 146), (255, 204, 164)),
 'medium': ((0, 0, 0), (69, 22, 12), (103, 37, 18), (135, 58, 30), (161, 78, 44), (188, 101, 61), (214, 127, 79), (238, 155, 101), (251, 173, 118)),
 'deep':   ((0, 0, 0), (32, 10, 6), (50, 18, 9), (70, 28, 14), (90, 40, 21), (113, 54, 30), (138, 71, 42), (167, 93, 58), (190, 113, 75)),
 'dark':   ((0, 0, 0), (20, 8, 7), (31, 12, 9), (43, 19, 13), (56, 26, 18), (71, 35, 24), (90, 47, 33), (116, 65, 47), (138, 83, 62))}
VIOLET, GOLDEN, HAIR = np.array((.52, .20, .62)), np.array((1, .62, .03)), np.array((46, 29, 21))   # colors of the rim light (linear light); dark brown of hair and brows
# portrait pixels. 'in': where skin can be; 'eyes': eyes and teeth, only clearly orange pixels count as skin there; 'iris': never skin (x, y, radius);
# 'strand': warm brown hair in front of skin, only bright pixels count as skin there
AREA = {
 'race-human-boy': dict(
  inside=[[(349.5, 141), (351, 135.5), (355, 132.5), (362, 131.5), (368, 135), (374, 128), (380, 112), (392, 100), (412, 97), (434, 108), (440.5, 119), (440.6, 135), (440.8, 152), (438.5, 161), (433, 169), (427, 176), (421.5, 182.5), (415, 185.5), (410, 185.5), (409.5, 190), (408, 197), (407, 206), (412, 216), (417, 226), (405, 226), (392, 203), (383, 195.5), (370.5, 189.5), (371, 180), (371, 170), (371.5, 163), (365, 163), (358, 160.5), (352, 154), (349.8, 147)],
          [(286.2, 336), (290, 331), (311, 334), (320, 341), (315, 352), (309, 372), (306, 387), (316, 397), (324, 411), (325.3, 421), (324.6, 430), (322, 437), (316, 436), (312, 430), (311, 440), (321, 446), (321, 456), (300, 454), (287, 444), (276, 428), (276, 410), (280, 390), (283, 365), (285, 345)],
          [(447, 346), (462, 338), (474, 333), (484, 360), (495, 395), (505, 424), (498, 446), (484, 460), (470, 456), (465, 452), (466.5, 443), (472, 438), (469, 428), (468, 415), (466, 404), (469, 393), (463, 380), (453, 362), (448.4, 353)]],
  iris=[(399.5, 131.3, 6.2), (431.3, 134, 5.4)], eyes=[[(389.5, 130), (393, 126.5), (399, 123.8), (405, 125.5), (409.5, 130), (411, 137.3), (400, 138.3), (393, 135.8)], [(424, 134), (428, 128.5), (433, 127), (437.5, 129.5), (439.5, 135), (437.5, 140.3), (431, 141), (426.5, 139)], [(404, 156), (414, 159), (426, 160.2), (428, 160.5), (426, 163.5), (419, 164.2), (412, 162.6)]]),
 'race-human-girl': dict(
  inside=[[(354, 141), (355.5, 134), (359.5, 130.5), (365, 131), (371, 136), (381, 126), (384, 118), (392, 108), (404, 98), (416, 90), (432, 90), (441, 104), (445, 118), (445.2, 132), (446, 144), (445, 152), (441.5, 160), (435, 168), (428, 175.5), (423, 180.8), (414, 182.5), (409.5, 182), (408, 190), (406.5, 197), (409, 207), (414, 214), (420, 226), (408, 226), (399, 205), (393, 199), (385, 194), (374.5, 190), (376, 180), (381, 178), (376, 173), (378, 163), (371, 160), (366, 158.5), (360, 154), (356, 148)],
          [(294.8, 336), (298, 329.5), (312, 331), (326, 339), (323, 350), (315, 366), (311, 387), (319, 399), (322.5, 412), (323.5, 422), (322, 439), (314, 439), (309.5, 432), (312, 439), (320, 448), (313, 458), (300, 452), (288, 444), (278, 426), (280, 414), (285, 393), (288, 378), (292, 355)],
          [(450.8, 347), (464, 339), (476.5, 334), (486, 356), (495, 380), (505, 415), (507, 424), (501, 446), (485, 459), (474, 454), (472.5, 445), (476, 438), (474.6, 425), (473.5, 408), (476, 396), (470, 382), (460, 366), (451.6, 353)]],
  strand=[[(377, 112), (388, 116), (386, 135), (390, 150), (386, 160), (378, 169), (364, 160), (362.5, 148), (368, 136)]], iris=[(403, 127.3, 6.4), (435.8, 130.8, 5.6)], eyes=[[(390.5, 126), (394, 122), (401, 119.6), (408, 121), (413, 126), (415.5, 133.8), (406, 133.6), (397, 131.5)], [(429.5, 131), (433, 125.5), (438, 123.8), (442, 126.5), (443, 132), (440.8, 137), (434.5, 137.8), (431, 135.5)], [(408.5, 153.5), (416, 156), (428, 156.8), (432.5, 156), (431, 159.5), (424, 161.2), (415.5, 159.3)]])}
def poly(ps, shape, k=8):
    m = np.zeros(shape, 'float32')
    for p in ps:
        x0, y0 = (int(min(q[i] for q in p)) - 2 for i in (0, 1)); x1, y1 = (int(max(q[i] for q in p)) + 3 for i in (0, 1)); im = Image.new('L', ((x1 - x0) * k, (y1 - y0) * k)); ImageDraw.Draw(im).polygon([((x - x0) * k, (y - y0) * k) for x, y in p], fill=255)
        m[y0:y1, x0:x1] = np.maximum(m[y0:y1, x0:x1], np.asarray(im.resize((x1 - x0, y1 - y0), Image.BOX), 'float32') / 255)
    return m
step = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def mask(a, who):
    """a: portrait as float RGBA (0-255). Share of skin in every pixel."""
    r, g, b, al = (a[..., i] for i in range(4)); hi = np.maximum(a[..., :3].max(2), 1); sat = (hi - a[..., :3].min(2)) / hi; s = AREA[who]; inside, eyes = poly(s['inside'], r.shape), poly(s['eyes'], r.shape); yy, xx = np.mgrid[:r.shape[0], :r.shape[1]]
    iris = 1 - np.minimum.reduce([np.clip(np.hypot(xx + .5 - x, yy + .5 - y) - q, 0, 1) for x, y, q in s['iris']])
    warm = step(sat, .50, .64) * step(r, 46, 92) * (g < r * .84)   # skin in any light: a strongly saturated orange. Hair and cloth are grayer
    lock = poly(s.get('strand', ()), r.shape); warm = warm * (1 - lock) + warm * lock * step(r, 118, 160) * step(sat, .56, .68)
    pale = step(r, 118, 160) * (r >= b * .90) * (r >= g * 1.12) * step(sat, .18, .30) * (1 - eyes)   # skin in the violet rim light, and glints
    m = np.maximum(warm, pale) * inside * (1 - iris); m = np.where(al > 0, m, 0).astype('float32')
    n, lab, st, _ = cv2.connectedComponentsWithStats((m > .3).astype('uint8'), connectivity=8)   # specks in the hair are not skin
    for i in range(1, n):
        if st[i][4] < 9: m[lab == i] = 0
    # where skin meets hair, brows or lashes, one pixel is a mixture of both: it belongs to the skin as well
    beside = cv2.dilate((m > .75).astype('uint8'), np.ones((3, 3))); m = np.maximum(m, beside * step(sat, .36, .48) * step(r, 24, 44) * (1 - lock * step(76 - r, 0, 24)) * (g < r * .9) * inside * (1 - iris)).astype('float32')
    soft = (al > 0) & (al < 250); m = np.where(soft & (inside > .5) & (eyes == 0), np.maximum(m, cv2.dilate(np.where(al >= 250, m, 0).astype('float32'), np.ones((5, 5)))), m)   # the soft outline belongs to the skin beside it
    hole = cv2.morphologyEx((m > .5).astype('uint8'), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))); return np.where((hole > 0) & (m < .5) & (r > 110) & (eyes == 0) & (inside > .99), np.maximum(m, .9), m)   # glints and freckles inside the skin
def ramp(tone, r):
    t = np.array(RAMP[tone], float); return np.stack([np.interp(r, KEYS, t[:, i]) for i in range(3)], -1)
def recolor(a, m, tone):
    """a: float RGBA, m: mask. Returns a new RGBA array; alpha and everything with m = 0 stay as they are."""
    if tone == OWN: return a.copy()
    ys, xs = np.where(m > 0); box = np.s_[max(0, ys.min() - 12):ys.max() + 13, max(0, xs.min() - 12):xs.max() + 13]; full, a, m = a, a[box], m[box]
    p = lin(a[..., :3] / 255); own = lambda d: lin(ramp(OWN, srgb(np.clip(d, 0, 1)) * 255) / 255)
    v = w = np.zeros(p.shape[:2]); wa = a[..., 3:] / 255 * (m[..., None] + .02); fine = p; wb = np.maximum(cv2.GaussianBlur(np.repeat(wa, 3, 2).astype('float32'), (0, 0), .9), 1e-6); p = cv2.GaussianBlur((p * wa).astype('float32'), (0, 0), .9) / wb; d = p.copy(); lit = step(srgb(p[..., 0]) * 255, 165, 215)   # the light is read from a slightly smoothed picture: noise is not light
    red = srgb(p[..., 0]) * 255; hairy = cv2.dilate(((m < .5) & (a[..., 3] > 250)).astype('uint8'), np.ones((5, 5))) > 0; rim = np.where(hairy, step(red, 150, 200), step(red, 80, 130))   # beside brows and hair a dark pixel is a mixture, not violet light
    for _ in range(12):   # take off violet light (too much blue for this red) and golden light (too much green)
        e = own(d[..., 0]); v = np.clip((p[..., 2] - w * GOLDEN[2] - e[..., 2] * 1.35) / VIOLET[2], 0, 1.2) * rim; w = np.clip((p[..., 1] - v * VIOLET[1] - e[..., 1] * 1.12) / GOLDEN[1], 0, 1.2) * lit; d = d * .5 + .5 * np.clip(p - v[..., None] * VIOLET - w[..., None] * GOLDEN, 0, 1)
    v, w = (np.where(q > c, q - c * np.exp(-(q - c) / .06), 0) for q, c in ((v, .035), (w, .07))); d = np.clip(fine - v[..., None] * VIOLET - w[..., None] * GOLDEN, 0, 1)
    k = srgb(np.clip(d[..., 0], 0, 1)) * 255; glow = np.clip(v * .9 + w * 1.1, 0, 1)
    # where the rim light covers the skin, the skin under it is as bright as the skin beside it
    wt = m * (1 - glow) ** 3 + 1e-4; near = cv2.GaussianBlur((k * wt).astype('float32'), (0, 0), 3.2) / cv2.GaussianBlur(wt.astype('float32'), (0, 0), 3.2); kk = k + np.clip(near * .92 - k, 0, None) * step(glow, .05, .45)
    e = own(d[..., 0]); q = np.clip((d + .012) / (e + .012), .45, 1.10); q[..., 0] = 1; q = q ** {'dark': .55, 'deep': .75}.get(tone, .9)   # freckles, blush, lips
    new = lin(ramp(tone, kk) / 255) * q; gv, gw, gold = {'deep': (.82, .66, .43), 'dark': (.70, .50, .38)}.get(tone, (1, 1, .62)); light = np.clip(v[..., None] * VIOLET * gv + w[..., None] * np.array((1, gold, .06)) * gw, 0, 1)   # golden light on dark skin looks more orange
    out = 1 - (1 - np.clip(new, 0, 1)) * (1 - light); out = srgb(np.clip(out, 0, 1)) * 255; out = np.where(hairy[..., None], np.maximum(out, np.minimum(a[..., :3], HAIR)), out)   # never darker than the hair beside it: brows would get an outline
    mm = m[..., None]; res = full.copy(); res[box][..., :3] = np.where(mm > 0, a[..., :3] * (1 - mm) + out * mm, a[..., :3]); return res
def load(who): return np.asarray(Image.open(os.path.join(ART, who + '.webp')).convert('RGBA'), float)
def picture(a): return Image.fromarray(a.round().clip(0, 255).astype('uint8'))
PILOT = os.path.join(ROOT, 'art-production/pilots/headwear-ready'); SPOT = np.s_[224:992, 128:896]   # where a 768 px portrait sits on the 1024 px canvas of the equipment pictures
rgba = lambda path: np.asarray(Image.open(path).convert('RGBA'), float); pre = lambda x: x[..., :3] * x[..., 3:] / 255
def canvas(a): c = np.zeros((1024, 1024) + a.shape[2:], a.dtype); c[SPOT] = a; return c
def over(top, below):
    a, b = top[..., 3:] / 255, below[..., 3:] / 255; o = a + b * (1 - a); return np.concatenate([np.where(o > 0, (top[..., :3] * a + below[..., :3] * b * (1 - a)) / np.maximum(o, 1e-6), 0), o * 255], -1)
def body(who, tone, ready):
    """The character on the canvas in one tone: with the own cap, or headwear-ready (used under a painted hat)."""
    a = rgba(os.path.join(PILOT, 'reference', who + '__headwear-ready.png')) if ready else canvas(load(who)); m = canvas(mask(a[SPOT], who)); return recolor(a, m, tone), m
def hat_layer(d, b, m):
    """d: painted picture with the hat, b: headwear-ready body it was painted on (own tone), m: skin of b."""
    ch = (np.abs(pre(d) - pre(b)).max(2) + np.abs(d[..., 3] - b[..., 3]) > 7).astype('uint8'); n, lab, st, _ = cv2.connectedComponentsWithStats(ch, connectivity=8); ch = np.isin(lab, [i for i in range(1, n) if st[i][4] >= 40]).astype('uint8'); ch = cv2.morphologyEx(ch, cv2.MORPH_CLOSE, np.ones((3, 3)))
    front = d.copy(); front[..., 3] *= ch; r = (d[..., :3] + 4) / (b[..., :3] + 4); q = np.median(r, 2); even = np.abs(r - q[..., None]).max(2) / np.maximum(q, .05)
    shade = (m > .3) & (ch > 0) & (b[..., 3] > 200) & (d[..., 3] > 200) & (q < 1.12) & (even < .38); front[shade] = 0; front[shade, 3] = np.clip(1 - q[shade], 0, 1) * 255; return front, shade
def cape_back(back, b, reach=4):
    """back: the part of a cape behind the body b. Pixels under the outline of the body get the color of the nearest free piece of cape."""
    pure = (back[..., 3] > 200) & (b[..., 3] < 6); lab = cv2.distanceTransformWithLabels((~pure).astype('uint8'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); dist, near = lab; ys, xs = np.where(pure); at = np.zeros(near.max() + 1, int); at[near[ys, xs]] = np.arange(len(ys)); src = at[near]
    fill = (dist > 0) & (dist <= reach) & (b[..., 3] >= 6); res = back.copy(); res[(b[..., 3] >= 6) & ~fill] = 0; res[fill] = back[ys[src[fill]], xs[src[fill]]]; return res
def worn(b, back=None, front=None, hat=None):
    c = back if back is not None else np.zeros_like(b)
    for x in (b, front, hat):
        if x is not None: c = over(x, c)
    return c
if __name__ == '__main__':
    what, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    if what == 'equipment':
        import equipment_layers; equipment_layers.main(out); sys.exit()
    if what == 'files':   # the files the game would load: portrait and headwear-ready body in every tone, 768 px, and 384 px in t/
        os.makedirs(os.path.join(out, 't'), exist_ok=True); size = {}
        for who in AREA:
            for t in TONES:
                for name, a in ((f'{who}-{t}', body(who, t, False)[0]), (f'{who}-{t}__body', body(who, t, True)[0])):
                    im = picture(a[SPOT]); f = os.path.join(out, name + '.webp'); im.save(f, 'WEBP', quality=88, method=6, alpha_quality=95); g = os.path.join(out, 't', name + '.webp'); im.resize((384, 384), Image.LANCZOS).save(g, 'WEBP', quality=88, method=6, alpha_quality=95); size[name] = [os.path.getsize(f), os.path.getsize(g)]
        for name, (x, y) in size.items(): print(f'{name}: {x / 1024:.1f} KB, small {y / 1024:.1f} KB')
        print(f'{len(size) * 2} files, {sum(x + y for x, y in size.values()) / 1024:.0f} KB'); sys.exit()
    for who in AREA:
        a = load(who); m = mask(a, who)
        if what == 'mask': Image.fromarray((m * 255).round().astype('uint8')).save(os.path.join(out, who + '__skin-mask.png')); print(who, 'skin', f'{(m > .5).sum()} pixels,', f'{(m > .5).sum() / (a[..., 3] > 128).sum():.1%} of the character')
        else:
            for t in TONES:
                b = recolor(a, m, t); q = picture(b); d = np.abs(np.asarray(q, float) - a); assert d[..., 3].max() == 0 and d[m == 0].max() == 0; q.save(os.path.join(out, f'{who}-{t}.png'))
