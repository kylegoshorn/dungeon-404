"""Underpaintings: the portrait without its old headwear, new hair/slime where it was, a contact shadow, and the rendered helmet."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import re, cv2, random, math
who = sys.argv[1]; rnd = random.Random(7); p, box, f = region(who); x0, y0, w0 = W[who][1]
src = open(os.path.join(HERE, 'helmet.py')).read(); crop = tuple(map(int, re.search(rf"'{who}':\s+dict\(.*?crop=\(([^)]*)\)", src)[1].split(',')))
P = lambda pts: [((x - x0) * f, (y - y0) * f) for x, y in pts]
def poly(pts, soft=0):
    m = Image.new('L', (1024, 1024), 0); ImageDraw.Draw(m).polygon(P(pts), fill=255); return np.asarray(m.filter(ImageFilter.GaussianBlur(soft)) if soft else m, float) / 255
orig = np.asarray(up(portrait(p), box), float); orig[..., :3] = np.where(orig[..., 3:] > 4, orig[..., :3], 0)
Z = np.asarray(Image.fromarray((zone(p) * 255).astype('uint8')).crop(box).resize((1024, 1024), Image.BICUBIC), float) / 255
hr = Image.open(f'r_{who}.png').convert('RGBA'); cx, cy, cw = crop; layer = Image.new('RGBA', (3072, 3072)); layer.paste(hr.resize((cw * 3, cw * 3), Image.LANCZOS), ((cx + AT[0]) * 3, (cy + AT[1]) * 3)); helm = np.asarray(layer.crop(tuple(v * 3 for v in box)).resize((1024, 1024), Image.LANCZOS), float)
rgb, al = orig[..., :3].copy(), orig[..., 3] / 255
def erase(m):
    global al; al = al * (1 - m * (Z > .02))
def paint(layer):  # RGBA float layer over the body
    global rgb, al; a = layer[..., 3] / 255 * np.clip(Z * 1.0, 0, 1); out = a + al * (1 - a); rgb = np.where(out[..., None] > 1e-4, (layer[..., :3] * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], 0); al = out
def strands(guides, n, width, cols, jitter=6, S=2):
    """Clumps of tapered hair strands. guides: lists of control points in portrait pixels."""
    im = Image.new('RGBA', (1024 * S, 1024 * S)); d = ImageDraw.Draw(im); items = [(g, k) for k in range(n) for g in guides]; rnd.shuffle(items)
    for g, k in items:
        j = [(rnd.gauss(0, jitter * .35), rnd.gauss(0, jitter * .35)) for _ in g]; q = [((x + a - x0) * f * S, (y + b - y0) * f * S) for (x, y), (a, b) in zip(g, j)]; pts = []
        for i in range(41):
            t = i / 40; a = [v for v in q]
            while len(a) > 1: a = [(a[i][0] * (1 - t) + a[i + 1][0] * t, a[i][1] * (1 - t) + a[i + 1][1] * t) for i in range(len(a) - 1)]
            pts.append(a[0])
        c0 = cols[min(len(cols) - 1, int(rnd.random() ** 1.7 * len(cols)))]; e = rnd.uniform(.85, 1.15); ww = width * rnd.uniform(.5, 1.2) * S
        for i in range(40):
            t = i / 40; r = ww * (1 - t ** 1.6) * .5 + .4; c = tuple(int(min(255, v * e * (.82 + .5 * math.sin(math.pi * t) ** 2))) for v in c0); d.ellipse((pts[i][0] - r, pts[i][1] - r, pts[i][0] + r, pts[i][1] + r), fill=c + (255,)); d.line((pts[i], pts[i + 1]), fill=c + (255,), width=max(1, int(2 * r)))
    return np.asarray(im.resize((1024, 1024), Image.LANCZOS), float)
free = np.zeros((1024, 1024))   # how much the paint-over may change
if who == 'human':
    cap = poly([(330, 40), (482, 40), (484, 122), (462, 124), (452, 112), (444, 105), (430, 101), (405, 101), (388, 104), (374, 111), (364, 121), (356, 132), (349, 142), (338, 142), (335, 126), (334, 100)])
    R, G, B = (orig[..., i] for i in range(3)); erase(cap)
    paint(np.dstack([np.zeros((1024, 1024, 3)) + (38, 24, 22), poly([(341, 84), (470, 92), (463, 118), (440, 110), (400, 108), (372, 113), (357, 130), (351, 144), (338, 145), (335, 112)], 5) * 255]))
    dark = [(36, 24, 22), (48, 31, 27), (62, 40, 31), (84, 54, 35), (132, 84, 40)]; cool = [(38, 24, 30), (50, 33, 42), (70, 46, 64), (104, 68, 112)]
    paint(strands([[(350, 86), (334, 100), (338, 112), (322, 126), (330, 136)], [(356, 90), (340, 108), (348, 122), (332, 134), (338, 146)], [(362, 94), (350, 112), (356, 124), (343, 136), (350, 147)], [(370, 97), (364, 108), (360, 120), (354, 128), (357, 138)], [(347, 84), (336, 94), (334, 106), (326, 114)]], 9, 17, dark, 11))
    paint(strands([[(376, 98), (370, 107), (374, 114), (362, 126)], [(388, 100), (382, 107), (379, 114)], [(420, 102), (430, 107), (434, 114)], [(402, 101), (398, 107), (392, 112)]], 5, 13, dark[:4], 7))
    paint(strands([[(458, 98), (466, 107), (459, 116), (468, 126)], [(450, 100), (458, 109), (455, 119), (463, 132)], [(463, 98), (471, 106), (465, 113), (474, 120)], [(443, 101), (451, 109), (453, 121)]], 6, 14, cool, 7))
    free = np.maximum(free, np.asarray(Image.fromarray((np.maximum(cap, poly([(318, 90), (478, 96), (476, 134), (456, 116), (400, 112), (374, 116), (358, 136), (344, 150), (318, 140)])) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)), float) / 255 * .92); shadow = (6, 11, .66)
elif who == 'robot':
    # cables: gone. The box keeps its metal; what the cables covered on the top edge is repainted.
    top = poly([(318, 40), (446, 40), (446, 96.5), (418, 98), (398, 100), (372, 101.5), (350, 104), (336, 107), (321, 112), (317, 100)]); ant = poly([(292, 60), (319, 60), (319, 92), (321, 128), (300, 128), (300, 92), (292, 90)]); erase(top * (1 - ant))
    cab = poly([(394, 94), (415, 94), (415, 111), (400, 111)], 3); fill = cv2.inpaint(orig[..., :3].astype('uint8'), (poly([(398, 97), (413, 97), (413, 110.5), (400, 110.5)], 0) * 255).astype('uint8'), 9, cv2.INPAINT_TELEA).astype(float); paint(np.dstack([fill, cab * 255]))
    free = np.maximum(free, cab * .85); shadow = (4, 7, .62)
elif who == 'raccoon':
    tuft = poly([(336, 40), (452, 40), (447, 80), (440, 92), (430, 104), (380, 118), (352, 118), (342, 104), (334, 92)]); erase(tuft)
    grey = [(70, 62, 70), (92, 82, 88), (116, 104, 106), (150, 136, 130), (196, 178, 160)]
    paint(np.dstack([np.zeros((1024, 1024, 3)) + (84, 74, 80), poly([(342, 100), (440, 80), (446, 104), (400, 124), (360, 134), (344, 124)], 5) * 255]))
    paint(strands([[(350, 118), (352, 128), (348, 140), (340, 150)], [(364, 120), (366, 130), (366, 142)], [(378, 118), (382, 128), (386, 138)], [(394, 114), (398, 122), (404, 132)], [(410, 110), (414, 118), (422, 126)], [(426, 104), (431, 112), (440, 118)], [(440, 98), (446, 106), (455, 112)]], 15, 7, grey, 8))
    free = np.maximum(free, np.asarray(Image.fromarray((poly([(332, 98), (452, 78), (460, 112), (440, 120), (395, 134), (345, 152), (330, 140)]) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(6)), float) / 255 * .85); shadow = (5, 9, .55)
elif who == 'slime':
    cap = poly([(190, 20), (560, 20), (560, 190), (522, 184), (512, 177.5), (503, 169), (494, 161), (482, 149), (470, 142), (455, 137.5), (438, 136), (420, 140), (411, 145), (398, 154), (384, 165), (360, 173), (336, 179), (318, 189), (297, 204), (280, 216), (267, 227.5), (253, 239), (247, 249), (238.5, 263), (234, 266), (190, 266)]); erase(cap)
    # the body under the cap: its real outline continued upward, and its own texture carried over by reflection at the old cap edge
    def smooth(q, n=24):
        q = [q[0]] + q + [q[-1]]; o = []
        for i in range(1, len(q) - 2):
            for k in range(n):
                t = k / n; o.append(tuple(.5 * (2 * q[i][c] + (q[i + 1][c] - q[i - 1][c]) * t + (2 * q[i - 1][c] - 5 * q[i][c] + 4 * q[i + 1][c] - q[i + 2][c]) * t * t + (3 * q[i][c] - q[i - 1][c] - 3 * q[i + 1][c] + q[i + 2][c]) * t ** 3) for c in (0, 1)))
        return o
    left = smooth([(222, 298), (227, 284), (232, 272), (236, 262), (244, 246), (251, 230), (257, 214), (261.5, 198), (266, 183), (278, 160)]); right = smooth([(484, 84), (490, 100), (497, 116), (502, 131), (506.5, 147), (511, 162), (515, 177), (519, 188), (526, 200), (534, 216), (541, 230)])
    m = np.asarray(Image.fromarray((poly(left + [(330, 110), (420, 80)] + right + [(548, 300), (222, 300)]) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.3)), float) / 255
    yy, xx = np.mgrid[0:1024, 0:1024]; X = xx / f + x0; Y = yy / f + y0
    def mirror(ax, ay, bx, by, grow=1.0):
        L = math.hypot(bx - ax, by - ay); dx, dy = (bx - ax) / L, (by - ay) / L; nx, ny = -dy, dx; e = (X - ax) * nx + (Y - ay) * ny; sx, sy = X - (1 + grow) * e * nx, Y - (1 + grow) * e * ny
        return cv2.remap(clean, ((sx - x0) * f).astype('float32'), ((sy - y0) * f).astype('float32'), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    big = np.asarray(portrait(p).crop((box[0], box[1], box[2], box[3] + 200)).resize((1024, round(1024 * (box[3] - box[1] + 200) / w0)), Image.LANCZOS), float)
    solid = big[..., 3] > 250; clean = big[..., :3].astype('float32')
    A = mirror(250, 243, 388, 164, .8); B = mirror(388, 164, 470, 146, .5); q = np.clip((X - 478 - (Y - 120) * .28) / 26, 0, 1)[..., None]; C_ = np.array([92, 172, 122]) * (1 - q) + np.array([134, 142, 176]) * q
    wB = np.clip((X - 372) / 40, 0, 1)[..., None]; wC = np.clip((X - 440) / 24, 0, 1)[..., None]; tex = A * (1 - wB) + B * wB; tex = tex * (1 - wC) + C_ * wC
    tex = np.where((X > 372)[..., None], cv2.GaussianBlur(tex, (0, 0), 9), tex)
    # light on the edge of the body, as below: gold on the left, purple on the right
    inside = cv2.distanceTransform((m > .5).astype('uint8'), cv2.DIST_L2, 5) / f; g = np.exp(-(inside / 2.6) ** 2)[..., None] * .85 + np.exp(-(inside / 9) ** 2)[..., None] * .28
    tex = tex * (1 - g) + np.where((X < 400)[..., None], np.array([255, 224, 120]), np.array([190, 140, 245])) * g
    seam = np.clip(al, 0, 1); paint_l = np.dstack([tex.clip(0, 255), m * 255]); al0, rgb0 = al.copy(), rgb.copy(); soft_al = cv2.GaussianBlur(cv2.erode(al0, np.ones((7, 7))), (0, 0), 4)
    k = (m * Z)[..., None]; low = (Z < .02) | (al0 < .001); rgb = rgb0 * soft_al[..., None] + tex * (1 - soft_al[..., None]); rgb = np.where((Z > .02)[..., None], rgb, rgb0); al = np.where(Z > .02, np.maximum(al0 * (al0 > .5), m), al0)
    # the roll of slime that bulges out below the rim
    rim = smooth([(258, 187), (292, 189), (330, 180), (372, 165), (412, 149), (450, 131), (480, 112), (500, 97)]); im = Image.new('RGBA', (1024, 1024)); d = ImageDraw.Draw(im)
    for off, wd, c in ((13, 7, (34, 108, 62, 120)), (4.5, 13, (104, 198, 122, 200)), (2.2, 5, (196, 246, 170, 210)), (1.2, 1.8, (246, 255, 226, 230))): d.line(P([(x + off * .32, y + off) for x, y in rim]), fill=c, width=int(wd * f), joint='curve')
    r_ = np.asarray(im.filter(ImageFilter.GaussianBlur(4)), float); ra = r_[..., 3] / 255 * m * np.clip(Z, 0, 1); rgb = rgb * (1 - ra[..., None]) + r_[..., :3] * ra[..., None]
    free = np.maximum(free, np.asarray(Image.fromarray((((m > .02) & (Z > .5) & (cv2.erode(al0, np.ones((9, 9))) < .99)) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(6)), float) / 255 * .90); shadow = (6, 11, .42)
# contact shadow of the helmet on the body, only on the body and only inside the repaint area
ha = helm[..., 3] / 255; dy, bl, st = shadow; sh = Image.fromarray((ha * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(bl)); sh = np.asarray(ImageChops.offset(sh, int(dy * .3 * f), int(dy * f)), float) / 255 * st * np.clip(Z, 0, 1)
rgb = rgb * (1 - sh[..., None] * np.array([.80, .88, .86]))
if who.startswith('human'):  # a second, narrow and dark shadow right under the rim: the helmet presses on the hair
    t = Image.fromarray((ha * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(4)); t = np.asarray(ImageChops.offset(t, int(.8 * f), int(2.4 * f)), float) / 255 * .72 * np.clip(Z, 0, 1); rgb = rgb * (1 - t[..., None] * np.array([.84, .92, .90]))
if who == 'robot':  # the antenna stays in front
    ha = ha * (1 - np.clip(ant * (orig[..., 3] / 255), 0, 1))
a = ha * (Z > .02); body = rgb.copy(), al.copy(); out = a + al * (1 - a); rgb = np.where(out[..., None] > 1e-4, (helm[..., :3] * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], 0); al = out
pic = Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).round().astype('uint8')); pic.save(f'u_{who}.png'); over(pic).save(f'u_{who}_flat.png')
hm = np.asarray(Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)), float) / 255; free = np.maximum(free * (1 - hm), hm * float(sys.argv[2]) if len(sys.argv) > 2 else hm * .42) * (Z > .3)
Image.fromarray((free * 255).astype('uint8')).save(f'm_{who}.png')
