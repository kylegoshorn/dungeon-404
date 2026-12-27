"""A cape on one character, before and after the paint-over. The picture is the whole 1024 canvas.
python drape.py under <gold|violet> <head>             c_*_back.png + c_*_front.png (cape.py) -> k_*.png, k_*_flat.png, km_*.png
python drape.py done  <gold|violet> <head> <painted>   -> delivered/<portrait>__<item id>.png"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import cv2
ID = dict(gold='item-cape-of-the-overachiever', violet='item-cape-of-unnecessary-flourish'); PID = dict(human='race-human-boy', robot='race-robot-boy', raccoon='race-raccoonfolk-boy', slime='race-slime-boy')
# where the sheet lies over the backpack (portrait pixels); the arm in front of it stays in front
OVER = {'human': [(240, 178), (352, 182), (350, 204), (334, 215), (321, 229), (312, 251), (304, 271), (296, 288), (286, 306), (280, 319), (278, 346), (240, 346)], 'raccoon': [(228, 230), (286, 231), (303, 237), (306, 243), (312, 240), (324, 236), (331, 245), (338, 243), (334, 279), (306, 297), (291, 314), (279, 335), (263, 319), (262, 303), (236, 300)]}
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def poly(pts, s=1.0): m = Image.new('L', (1024 * 3,) * 2); ImageDraw.Draw(m).polygon([((x + AT[0]) * 3, (y + AT[1]) * 3) for x, y in pts], fill=255); return blur(np.asarray(m.resize((1024, 1024), Image.LANCZOS), float) / 255, s)
def big(f): return np.asarray(Image.open(f).convert('RGBA').resize((1024, 1024), Image.LANCZOS), float)
def lay(top, base): a, b = top[..., 3:] / 255, base[..., 3:] / 255; o = a + b * (1 - a); return np.dstack([np.where(o > 1e-4, (top[..., :3] * a + base[..., :3] * b * (1 - a)) / np.maximum(o, 1e-4), 0), o * 255])
def shade(p, k): q = p.copy(); q[..., :3] = q[..., :3] * (1 - k[..., None]) * (1 - k[..., None] * np.array([0, .10, .04])); return q
RAMP = [(0, (26, 10, 5)), (38, (70, 34, 13)), (66, (108, 60, 22)), (90, (138, 84, 33)), (112, (166, 110, 42)), (135, (198, 138, 46)), (165, (228, 174, 62)), (205, (249, 212, 106)), (255, (255, 242, 184))]   # tones of the approved Cape of the Overachiever
def golden(p, top, pct, hem=0.):
    """same light and folds, in the gold of the approved cape; the amethyst stays violet; the hem is lighter, as on the approved picture"""
    q = p.copy(); r, g, b = q[..., 0], q[..., 1], q[..., 2]; l = r * .3 + g * .59 + b * .11; gain = top / np.percentile(l[(p[..., 3] > 235) & (b < g * 1.05)], pct)   # every character's cape ends up equally bright
    ys = np.where(p[..., 3].max(1) > 40)[0]; f = np.clip((np.arange(len(p)) - ys[0]) / max(1, ys[-1] - ys[0]), 0, 1)[:, None]
    l = l * gain * (1 + hem * (f - .35)); l = (l - 105) * 1.22 + 100; l = np.clip(np.where(l > 178, 178 + (l - 178) * .38, l), 0, 255);   # no burnt-out corners
    c = np.dstack([np.interp(l, [k for k, _ in RAMP], [v[i] for _, v in RAMP]) for i in range(3)]); stone = blur(np.clip((b - g * 1.05) / 30, 0, 1) * np.clip((b - r * .62) / 20, 0, 1) * (p[..., 3] > 60), 1)[..., None]
    q[..., :3] = (c * .86 + np.clip(p[..., :3] * gain, 0, 255) * .14) * (1 - stone) + p[..., :3] * stone; return q

def compose(kind, who):
    p = PID[who]; body = np.asarray(portrait(p), float); ba = body[..., 3] / 255; z = repaint(p, 'back'); inside = area(SPEC[p]['back'], 1); bk, fr = big(f'c_{kind}_{who}_back.png'), big(f'c_{kind}_{who}_front.png'); fr[..., 3] *= np.clip(inside * 1.6 - .3, 0, 1)
    if (kind, who) == ('violet', 'raccoon'): bk[:444, :440, 3] = 0   # the left collar point only peeked out behind the cheek fur as a speck
    if kind == 'gold': bk, fr = golden(bk, 158, 90, .40), golden(fr, 134, 55)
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
        col = np.where(a > .04, (q - (1 - a) * np.array(BG)) / np.maximum(a, .04), out[..., :3]).clip(0, 255); solid = np.clip((a - .80) / .18, 0, 1); col = col * solid + out[..., :3] * (1 - solid); mix = (mix + .30 * blur(fa, 1.5))[..., None]; rgb = (col * (1 - mix) + out[..., :3] * mix) * m   # the mantle with its clasp is small: more of the model stays, so the stone keeps its shape
        rgb = rgb + out[..., :3] * (1 - m)
        res = np.dstack([rgb, out[..., 3]]); lock = (z <= 0) & (body[..., 3] > 250); res = np.where(lock[..., None], body, res).clip(0, 255).round().astype('uint8'); os.makedirs('delivered', exist_ok=True); im = Image.fromarray(res); im.save(f'delivered/{p}__{ID[kind]}.png'); s = Image.new('RGB', (2020, 1000))
        for i, c in enumerate(((43, 37, 64), (225, 220, 210))): s.paste(globals()['over'](im, c).resize((1000, 1000), Image.LANCZOS), (i * 1020, 0))
        s.save(f'fk_{k}.png'); print(p, ID[kind], 'finished; body pixels outside the area unchanged:', int(lock.sum()))
