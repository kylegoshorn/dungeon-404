"""A cape on one character, before and after the paint-over. The picture is the whole 1024 canvas.
python drape.py under <gold|violet> <head>             c_*_back.png + c_*_front.png (cape.py) -> k_*.png, k_*_flat.png, km_*.png
python drape.py done  <gold|violet> <head> <painted>   -> delivered/<portrait>__<item id>.png"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import cv2
ID = dict(gold='item-cape-of-the-overachiever', violet='item-cape-of-unnecessary-flourish'); PID = dict(human='race-human-boy', humang='race-human-girl', robot='race-robot-boy', raccoon='race-raccoonfolk-boy', slime='race-slime-boy')
# where the sheet lies over the backpack (portrait pixels); the arm in front of it stays in front
OVER = {'human': [(240, 178), (352, 182), (350, 204), (334, 215), (321, 229), (312, 251), (304, 271), (296, 288), (286, 306), (280, 319), (278, 346), (240, 346)], 'humang': [(250, 191), (356, 193), (354, 200), (346, 206), (337, 212.5), (331, 222), (326, 236), (321, 249), (315, 259), (315, 268), (309, 276), (302, 284), (300, 292), (304, 298), (295, 303), (293, 310), (291, 321), (289, 350), (250, 350)], 'raccoon': [(228, 230), (286, 231), (303, 237), (306, 243), (312, 240), (324, 236), (331, 245), (338, 243), (334, 279), (306, 297), (291, 314), (279, 335), (263, 319), (262, 303), (236, 300)]}
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def poly(pts, s=1.0): m = Image.new('L', (1024 * 3,) * 2); ImageDraw.Draw(m).polygon([((x + AT[0]) * 3, (y + AT[1]) * 3) for x, y in pts], fill=255); return blur(np.asarray(m.resize((1024, 1024), Image.LANCZOS), float) / 255, s)
def big(f): return np.asarray(Image.open(f).convert('RGBA').resize((1024, 1024), Image.LANCZOS), float)
def lay(top, base): a, b = top[..., 3:] / 255, base[..., 3:] / 255; o = a + b * (1 - a); return np.dstack([np.where(o > 1e-4, (top[..., :3] * a + base[..., :3] * b * (1 - a)) / np.maximum(o, 1e-4), 0), o * 255])
def shade(p, k): q = p.copy(); q[..., :3] = q[..., :3] * (1 - k[..., None]) * (1 - k[..., None] * np.array([0, .10, .04])); return q
def tones():
    """the tones of the approved Cape of the Overachiever, from its darkest to its brightest place"""
    a = np.asarray(Image.open(os.path.join(ROOT, 'art-production/proposals/item-cape-of-the-overachiever.webp')).convert('RGBA'), float).reshape(-1, 4); r, g, b, al = a.T; a = a[(al > 245) & (r > g) & (g > b)][:, :3]
    l = a @ [.3, .59, .11]; a = a[np.argsort(l)]; q = np.array([c.mean(0) for c in np.array_split(a, 64)]); m = q.mean(1, keepdims=True); return ((m + (q - m) * 1.18) * [1.03, .965, .92]).clip(0, 255)
def golden(p, lo, hi, trim, smooth=.6):
    """the model's light and folds, in the gold of the approved cape and with its dark gold border; the amethyst stays violet. lo..hi: which part of the approved tones is used"""
    T = tones(); q = p.copy(); r, g, b, a = [q[..., i] for i in range(4)]; w = np.where(a > 40, 1., 0.); l = blur((r * .3 + g * .59 + b * .11) * w, smooth) / np.maximum(blur(w, smooth), .05); stone = blur(np.clip((b - g * 1.05) / 30, 0, 1) * np.clip((b - r * .62) / 20, 0, 1) * (a > 60), 1)
    if smooth > 1: near = blur(cv2.dilate((stone > .3).astype('uint8'), np.ones((21, 21))).astype(float), 2); l = l * (1 - near) + blur(r * .3 + g * .59 + b * .11, .6) * near   # the setting of the gem stays sharp
    k = np.sort(l[(a > 235) & (stone < .1)]); rank = np.interp(l, k[::max(1, len(k) // 400)], np.linspace(0, 1, len(k[::max(1, len(k) // 400)]))); lin = np.clip((l - k[len(k) // 50]) / (k[-len(k) // 50] - k[len(k) // 50]), 0, 1); t = lo + (hi - lo) * (rank * .65 + lin * .35)
    c = np.dstack([np.interp(t * 63, range(64), T[:, i]) for i in range(3)])
    n = len(a); d = cv2.distanceTransform((blur(cv2.resize(a, (n * 3, n * 3), interpolation=cv2.INTER_CUBIC), 2.5) > 128).astype('uint8'), cv2.DIST_L2, 5) / 3; f = blur(cv2.resize(d, (n, n), interpolation=cv2.INTER_AREA), .6) / trim; lit = (.72 + .5 * t)[..., None]
    band = lambda x0, x1, s=.18: (np.clip((f - x0) / s, 0, 1) * np.clip((x1 - f) / s, 0, 1))[..., None]
    for x0, x1, col, w in ((-9, .30, (88, 58, 16), .85), (.30, .95, (226, 172, 58), .80), (.95, 1.35, (92, 56, 18), .50)): m = band(x0, x1) * w; c = c * (1 - m) + np.array(col) * (lit if col[0] > 200 else 1) * m
    q[..., :3] = np.clip(c, 0, 255) * (1 - stone[..., None]) + p[..., :3] * [.74, .58, .90] * stone[..., None]; return q   # a deep violet amethyst

def compose(kind, who):
    p = PID[who]; body = np.asarray(portrait(p), float); ba = body[..., 3] / 255; z = repaint(p, 'back'); inside = area(SPEC[p]['back'], 1); bk, fr = big(f'c_{kind}_{who}_back.png'), big(f'c_{kind}_{who}_front.png'); fr[..., 3] *= np.clip(inside * 1.6 - .3, 0, 1)
    if (kind, who) == ('violet', 'raccoon'): bk[:444, :440, 3] = 0   # the left collar point only peeked out behind the cheek fur as a speck
    if kind == 'gold': bk, fr = golden(bk, .04, 1, 5.5), golden(fr, .10, .90, 4.5) if who != 'slime' else golden(fr, .34, .98, 4.5, 2.2)   # the narrow band on the slime would look like carved wood
    if (kind, who) == ('gold', 'raccoon'): bk = lay(bk, np.dstack([np.full((1024, 1024), v, float) for v in (84, 46, 18)] + [poly([(297, 230), (320, 233), (344, 238), (346, 254), (328, 252), (299, 242)], .7) * 255]))   # the lining seen between the tips of the cheek fur
    over = np.minimum(poly(OVER[who]), np.clip(inside * 1.6 - .3, 0, 1)) if who in OVER else np.zeros((1024, 1024)); ov = bk.copy(); ov[..., 3] *= over; fa, oa = fr[..., 3] / 255, ov[..., 3] / 255
    keep = np.clip(ba - oa, 0, 1); r = lambda a, x, y: np.roll(a, (y, x), (0, 1))
    under = shade(bk, np.clip(blur(r(keep, 5, 7), 7) * .55 + blur(r(keep, 2, 3), 2.5) * .25, 0, .72)); ov = shade(ov, np.clip(blur(r(np.clip(keep - over, 0, 1), -4, 4), 4) * .6 + blur(r(fa, 0, 5), 4) * .45, 0, .65)); lit = shade(body, np.clip(blur(r(fa, 0, 4), 2.5) * .45 + blur(r(fa, 1, 9), 6) * .35, 0, .6) * np.clip(z, 0, 1) * (ba > .3))
    out = lay(fr, lay(ov, lay(lit, under))); cape = np.clip(np.maximum(fa, np.maximum(oa, bk[..., 3] / 255 * (1 - keep))), 0, 1); return p, body, z, out, cape, inside, fa
def paint_area(cape, z): return np.clip(cv2.dilate((cape > .5).astype('uint8'), np.ones((5, 5))).astype(float), 0, 1) * np.clip(z, 0, 1)
if __name__ == '__main__':
    mode, kind, who = sys.argv[1:4]; k = f'{kind}_{who}'; p, body, z, out, cape, inside, fa = compose(kind, who); im = Image.fromarray(out.clip(0, 255).round().astype('uint8')); flat = over(im)
    if mode == 'under': im.save(f'k_{k}.png'); flat.save(f'k_{k}_flat.png'); Image.fromarray((blur(paint_area(cape, z), 2) * 230).clip(0, 255).astype('uint8')).save(f'km_{k}.png'); print(k, 'ready')
    else:
        mix = float(sys.argv[5]) if len(sys.argv) > 5 else .35; q = np.asarray(Image.open(sys.argv[4]).convert('RGB'), float); a = out[..., 3:] / 255; m = (blur(cape, .8) * np.clip(z, 0, 1))[..., None]; m = np.clip(m, 0, 1)
        col = np.where(a > .04, (q - (1 - a) * np.array(BG)) / np.maximum(a, .04), out[..., :3]).clip(0, 255); solid = np.clip((a - .80) / .18, 0, 1); col = col * solid + out[..., :3] * (1 - solid); o3 = out[..., :3]; gem = ((fa > .5) & (o3[..., 2] > 135) & (o3[..., 2] > o3[..., 1] * 1.45) & (o3[..., 0] > 105)).astype('uint8') if kind == 'gold' else np.zeros(fa.shape, 'uint8'); gem = blur(cv2.dilate(cv2.morphologyEx(gem, cv2.MORPH_OPEN, np.ones((3, 3))), np.ones((9, 9))).astype(float), 1); mix = np.clip(np.maximum(mix + .30 * blur(fa, 1.5), gem), 0, 1); mix = np.maximum(mix, .92 * blur(fa, 1.5)) if k == 'gold_slime' else mix; mix = mix[..., None]; rgb = (col * (1 - mix) + out[..., :3] * mix) * m   # the mantle with its clasp is small: more of the model stays, so the stone keeps its shape
        rgb = rgb + out[..., :3] * (1 - m)
        res = np.dstack([rgb, out[..., 3]]); lock = (z <= 0) & (body[..., 3] > 250); res = np.where(lock[..., None], body, res).clip(0, 255).round().astype('uint8'); os.makedirs('delivered', exist_ok=True); im = Image.fromarray(res); im.save(f'delivered/{p}__{ID[kind]}.png'); s = Image.new('RGB', (2020, 1000))
        for i, c in enumerate(((43, 37, 64), (225, 220, 210))): s.paste(globals()['over'](im, c).resize((1000, 1000), Image.LANCZOS), (i * 1020, 0))
        s.save(f'fk_{k}.png'); print(p, ID[kind], 'finished; body pixels outside the area unchanged:', int(lock.sum()))
