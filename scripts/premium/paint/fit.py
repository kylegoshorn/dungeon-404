"""One hat on one character, before and after the paint-over.
python fit.py under <item> <head>            hat render + bare head (bare.py) -> u_*.png (transparent), u_*_flat.png, m_*.png
python fit.py done  <item> <head> <painted>  painted picture -> delivered/<portrait>__<item id>.png, original pixels everywhere outside the repaint area"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
from heads import POSE, LIFT, pose
import cv2, math
ID = dict(crown='item-crown-of-temporary-royalty', wizard='item-wizard-hat-of-questionable-origin', pirate='item-pirate-hat-of-legal-sailing', tophat='item-top-hat-of-corporate-formality', propeller='item-propeller-crown-of-ascension', viking='item-viking-helmet-of-indoor-voice', cap='item-the-thinking-cap')
LIFT = {('wizard', 'slime'): 15}   # canvas pixels: his wide brim must not reach the protected face
OPEN = ('crown', 'propeller')   # the top of the head shows through these
# ears that stand in front of the hat (portrait pixels); everything else of the head goes under it
EARS = {'raccoon': [[(262, 78), (300, 78), (322, 100), (330, 128), (322, 150), (262, 160)], [(455, 88), (462, 60), (486, 36), (512, 60), (512, 124), (486, 128), (470, 104)]],
        'raccoong': [[(290, 88), (322, 90), (348, 106), (352, 126), (330, 152), (290, 170)], [(441, 84), (456, 60), (478, 40), (512, 60), (512, 124), (490, 126), (468, 110), (452, 100)]]}
EARS['pirate', 'robot'] = [[(293, 62), (321, 62), (322, 90), (327, 119), (306, 119), (296, 92)]]   # his antenna: mounted on the outside of the head, so it stands in front of the turned-up brim
from heads import READY, cap_size
SKULL = ('humanfit',) + READY   # hair-aware fit: the hat lies on the skull (pressed.py: hair under the hat pressed flat; ready.py: a whole head with flat hair)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def square(item, who):
    if item != 'viking' or who in SKULL: return pose(item, who)['crop']
    import re; return tuple(map(int, re.search(rf"'{who}':\s*dict\(.*?crop=\(([^)]*)\)", open(os.path.join(HERE, 'helmet.py')).read())[1].split(',')))
def setup(item, who, render):
    p, box, f = region(who); C = pose(item, who); x0, y0, w0 = W[who][1]; cx, cy, cw = square(item, who)
    n = 3; layer = Image.new('RGBA', (1024 * n, 1024 * n)); layer.paste(Image.open(render).convert('RGBA').resize((cw * n, cw * n), Image.LANCZOS), ((cx + AT[0]) * n, (cy + AT[1] - LIFT.get((item, who), 0)) * n))
    hat = np.asarray(layer.crop(tuple(v * n for v in box)).resize((1024, 1024), Image.LANCZOS), float)
    yy, xx = np.mgrid[0:1024, 0:1024]; X, Y = xx / f + x0, yy / f + y0; r = math.radians(C['roll']); dx, dy = X - C['cx'], Y - C['cy']; u, v = (dx * math.cos(r) + dy * math.sin(r)) / C['rx'], (-dx * math.sin(r) + dy * math.cos(r)) / C['rx']   # along the rim, and below it
    Z = np.clip(np.asarray(Image.fromarray((zone(p) * 255).astype('uint8')).crop(box).resize((1024, 1024), Image.BICUBIC), float) / 255, 0, 1)
    ears = np.zeros((1024, 1024))
    for e in EARS.get((item, who), EARS.get(who, [])): m = Image.new('L', (1024, 1024)); ImageDraw.Draw(m).polygon([((x - x0) * f, (y - y0) * f) for x, y in e], fill=255); ears = np.maximum(ears, np.asarray(m, float) / 255)
    return p, box, f, C, hat, u, v, Z, ears
def compose(item, who, render):
    p, box, f, C, hat, u, v, Z, ears = setup(item, who, render); head = np.asarray(Image.open(f'b_{who}.png'), float); rgb, al = head[..., :3], head[..., 3] / 255; ha = hat[..., 3] / 255
    ear = blur(ears, 1.5) * al if ears.any() else ears
    if item == 'wizard': hat[..., :3] *= (1 - .62 * np.exp(-((v + .02) / .17) ** 2) * np.clip((1.25 - np.abs(u)) / .3, 0, 1))[..., None]   # the underside is dark where the head goes in
    # the part of the head that is inside the hat: gone, unless the hat is open
    line = -.06 - (LIFT.get((item, who), 0) / C['rx'] if item == 'cap' else 0); inside = np.clip((line - v) / .05, 0, 1)
    if who in READY: line = math.sin(math.radians(C['pitch'])) * np.sqrt(np.clip(1 - u ** 2, 0, 1)) - .14; inside = np.clip((line - v) / .05, 0, 1)   # the rim is an arc over the forehead
    if item in OPEN and who in READY: inside = inside * np.clip((np.abs(u) - .94) / .05, 0, 1)   # the flat hair is as high as it is: nothing to press down
    elif item in OPEN: inside = np.maximum(inside * np.clip((np.abs(u) - .90) / .06, 0, 1), np.clip((-v - C['top'] * np.sqrt(np.clip(1 - (u / .95) ** 2, 0, 1))) / .04, 0, 1) * (v < -.04))   # pressed down to the height that headwear.py expects
    if who in SKULL: inside = inside * np.clip((1.06 - np.abs(u)) / .05, 0, 1)   # curls beside the head do not lie under the hat: they stay
    if who.startswith('robot'):   # the antenna stays; the box is flat, so nothing of it is above the rim
        inside = inside * (np.abs(u) < 1.02)
    al = al * (1 - inside * (1 - ear) * (Z > .02))
    if (item, who) in EARS:   # what stands in front throws a soft shadow on the hat: tight beside it, wider to the lower right
        cast = np.clip(blur(np.roll(ear, (round(1.2 * f), round(1.6 * f)), (0, 1)), 1.1 * f) * .62 + blur(np.roll(ear, (round(3 * f), round(4 * f)), (0, 1)), 3 * f) * .4, 0, .72); hat[..., :3] *= (1 - cast * (1 - ear))[..., None]
    if who in READY and item in ('cap', 'wizard', 'tophat', 'pirate'):   # seen a little from below: the underside of the brim lies in the shadow of the head
        hole = ((ha < .5) & (u ** 2 + ((v - math.sin(math.radians(C['pitch'])) * .1) / .9) ** 2 < 1.1) & (v > -.35)).astype('uint8'); d_ = cv2.distanceTransform(1 - hole, cv2.DIST_L2, 5) / f; low_ = np.clip((v - (math.sin(math.radians(C['pitch'])) * 1.3)) / .10 + .8, 0, 1); hat[..., :3] *= (1 - .66 * np.exp(-(d_ / 9) ** 1.5) * low_)[..., None]
    # contact: a narrow dark line under the rim, a wider soft shadow further down
    sh = np.clip(blur(np.roll(ha, round(4 * f / 3.2), 0), 2.2 * f / 3.2) * .55 + blur(np.roll(ha, round(12 * f / 3.2), 0), 8 * f / 3.2) * .50, 0, .74) * (1 - ear * (.6 if item in ('viking', 'crown') else 1)) * np.clip(cv2.distanceTransform((Z > .5).astype('uint8'), cv2.DIST_L2, 5) / (7 * f), 0, 1)   # fades out before the area ends, so no line is left there; an ear in front of a wide brim gets no shadow from it
    if who in SKULL:   # the hat touches the head: a tight dark seam right under the rim, then a soft shadow that falls to the lower right, away from the light
        room = np.clip(cv2.distanceTransform((Z > .5).astype('uint8'), cv2.DIST_L2, 5) / (3 * f), 0, 1); drop = lambda x, y, s_: blur(np.roll(ha, (round(y * f), round(x * f)), (0, 1)), s_ * f)
        sh = np.clip(drop(.3, 1.2, .55) * .62 + drop(1.6, 4.2, 1.8) * .42 + drop(2.6, 8, 4) * .26, 0, .86) * (1 - ear) * room
    shade = (1 - sh)[..., None]; tint = np.array([1.0, .90, .96]); rgb = rgb * shade * (1 - sh[..., None] * (1 - tint)); hat_a = ha * (1 - ear); a = hat_a * Z
    out = a + al * (1 - a); col = np.where(out[..., None] > 1e-4, (hat[..., :3] * a[..., None] + rgb * (al * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], 0)
    if who in READY:   # no light between rim and hair: a crack there is filled with hair in shadow
        crack = cv2.morphologyEx(cv2.copyMakeBorder(out.astype('float32'), 60, 60, 60, 60, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))[60:-60, 60:-60]; crack = np.clip(crack - out, 0, 1) * np.clip((.97 - np.abs(u)) / .04, 0, 1) * (v > -.22) * (v < .16) * Z; q = out + crack; col = np.where(q[..., None] > 1e-4, (col * out[..., None] + np.array([27, 17, 22.]) * crack[..., None]) / np.maximum(q, 1e-4)[..., None], 0); out = q
    lost = float((ha * (1 - Z)).sum() / max(1, ha.sum())); free = np.maximum(cv2.dilate((hat_a > .3).astype('uint8'), np.ones((13, 13))).astype(float) * .9, np.clip(sh * 1.4, 0, .8) * (al > .02)); free = free * (1 - ear)
    if who in SKULL: free = np.maximum(cv2.dilate((hat_a > .3).astype('uint8'), np.ones((9, 9))).astype(float) * .9, np.asarray(Image.open(f'c_{who}.png'), float) / 255 * (blur(ha, 14) > .02) * (inside < .5) * .95)   # the curls and the fringe of the portrait keep every brush stroke; only the hair where the old cap was is painted
    if who in READY: d_ = cv2.distanceTransform((hat_a < .3).astype('uint8'), cv2.DIST_L2, 5) / f; free = np.maximum(cv2.dilate((hat_a > .3).astype('uint8'), np.ones((9, 9))).astype(float) * .9, np.exp(-(d_ / 6) ** 2) * .85 * (np.asarray(Image.open(f'c_{who}.png'), float) / 255 > .5) * (al > .02))   # the hair is painted already: only a strip of it along the rim is worked over once more
    return p, box, f, col, out, hat_a, free * Z, lost, inside, ear, sh
def ear_roots(new, prem):
    """An open crown shows the roots of both ears: her or his own fur comes back underneath, where the head was taken away up to the crown."""
    m = Image.new('L', (4096, 4096)); d = ImageDraw.Draw(m); [d.polygon([(x * 4, y * 4) for x, y in q], fill=255) for q in ([(449, 319), (470, 323), (470, 346), (452, 346)], [(574, 307), (590, 301), (590, 320), (574, 320)])]
    k = blur(np.asarray(m.resize((1024, 1024), Image.LANCZOS), float) / 255, .6)[..., None]; return new + prem * k * (1 - new[..., 3:] / 255)
def slime_girl_brow(new, prem, ha, box, w):
    """The visor of the old cap hid the far side of her head. The gel roll that showed under it stays as painted; behind it a rounded head goes up into the hat, with gel and edge light from her own cheek."""
    from scipy.interpolate import splprep, splev
    def line(pts, n=400): t, _ = splprep(np.array(pts, float).T, s=0); return np.array(splev(np.linspace(0, 1, n), t)).T
    def fill(poly, soft): m = np.zeros((4096, 4096), 'uint8'); cv2.fillPoly(m, [np.round(np.array(poly) * 4 + 1.5).astype('int32')], 255); return blur(cv2.resize(m, (1024, 1024), interpolation=cv2.INTER_AREA).astype('float32') / 255, soft)
    edge = line([(618, 318), (629, 333), (636.5, 346), (641, 360), (643.5, 375), (645, 390), (648, 405)]); roll = line([(571, 353.4), (590, 352.4), (599.5, 353.4), (609, 356.2), (618.6, 361.8), (625.4, 367.6), (632.4, 376.2), (636.6, 383.8), (640.2, 392.4), (641.6, 399)])
    back = fill(np.vstack([edge, [(642, 404)], roll[::-1], [(560, 330), (600, 300)]]), .5); front = fill(np.vstack([roll, [(600, 420), (560, 400)]]), .6); hat = np.zeros((1024, 1024), 'float32'); hat[box[1]:box[3], box[0]:box[2]] = cv2.resize(ha.astype('float32'), (w, w), interpolation=cv2.INTER_AREA)
    # every point behind the roll takes the color that lies equally deep inside her cheek, a little further down
    ys, xs = np.mgrid[315:412, 555:660]; d2 = ((xs[..., None] - edge[None, None, :, 0]) ** 2 + (ys[..., None] - edge[None, None, :, 1]) ** 2); k = d2.argmin(-1); d = np.sqrt(d2.min(-1)); sy = 448 + (edge[k, 1] - 318) * .85; al = prem[..., 3]
    side = np.array([np.interp(128, al[y, 700:640:-1], np.arange(700, 640, -1)) if al[y, 640] > 128 else 0 for y in range(1024)]); side = cv2.GaussianBlur(side.astype('float32').reshape(-1, 1), (1, 9), 0).ravel(); sx = np.interp(sy, np.arange(1024), side) - d * .85 - 1
    gel = cv2.remap(prem[..., :3].astype('float32'), sx.astype('float32'), sy.astype('float32'), cv2.INTER_CUBIC); near = np.exp(-cv2.distanceTransform((hat[315:412, 555:660] < .5).astype('uint8'), cv2.DIST_L2, 5) / 9.); under = np.exp(-cv2.distanceTransform((front[315:412, 555:660] < .5).astype('uint8'), cv2.DIST_L2, 5) / 5.)
    gel = gel * (1 - .74 * near - .30 * under * (1 - near))[..., None] * np.array([.94, .97, .95]); G = np.zeros((1024, 1024, 4)); G[315:412, 555:660] = np.dstack([gel, np.full(gel.shape[:2], 255.)])
    # what the old cap covered on the near side: nothing above the bow, and under the hat's rim the hair and forehead right below it, mirrored upward in the shadow of the rim
    low = line([(431, 415.5), (438, 409.5), (448, 404.5), (477, 403.5), (495, 399.5), (513, 391.5), (531, 380), (549, 368), (565, 357), (580, 351)], 500); ys, xs = np.mgrid[330:420, 420:582]; d2 = (xs[..., None] - low[None, None, :, 0]) ** 2 + (ys[..., None] - low[None, None, :, 1]) ** 2; k = d2.argmin(-1); cx, cy = low[k, 0], low[k, 1]
    gel2 = cv2.remap(prem.astype('float32'), (cx + (cx - xs) * .8 + .5).astype('float32'), (cy + (cy - ys) * .8 + 2.2).astype('float32'), cv2.INTER_CUBIC); near2 = np.exp(-cv2.distanceTransform((hat[330:420, 420:582] < .5).astype('uint8'), cv2.DIST_L2, 5) / 7.); gel2[..., :3] *= (.86 - .52 * near2)[..., None]; new = new.copy()
    strip = fill(np.vstack([low, [(580, 300), (420, 300), (420, 400)]]), .4)[..., None] * (1 - hat[..., None]); S = np.zeros((1024, 1024, 4)); S[330:420, 420:582] = np.maximum(gel2, 0); inside = np.zeros((1024, 1024, 1)); inside[330:420, 424:578] = 1; strip = strip * inside; new = new * hat[..., None] * (strip > 0) + S * strip + new * (strip == 0)
    gone = fill([(340, 340), (425, 340), (425, 392), (411, 400), (389, 397), (389, 390), (377, 386), (340, 386)], .4)[..., None]; new = new * (1 - gone) + np.dstack([new[..., :3] * hat[..., None], hat * 255]) * gone
    here = fill([(566, 300), (690, 300), (690, 425), (566, 425)], 2.5) * (1 - hat); here[:, :566] = 0; g = np.clip(back, 0, 1)[..., None]; f = np.clip(front, 0, 1)[..., None]; made = G * g; made = prem * f + made * (1 - f); h = here[..., None]; hatpart = new * hat[..., None]
    return np.where(hat[..., None] > .98, new, hatpart + made * (1 - hat[..., None])) * (h > 0) * np.minimum(1, h / np.maximum(1 - hat[..., None], 1e-3)) + new * (1 - (h > 0) * np.minimum(1, h / np.maximum(1 - hat[..., None], 1e-3)))
def no_old_cap(z, prem, box, w):
    """The slime boy's portrait wears a cap. Inside the soft edge of the free area its rim would be mixed in again as a brown speck: there the gel counts fully. Where nothing may change (z = 0), nothing changes."""
    b = np.asarray(Image.open('b_slime.png').convert('RGBA'), float); b = cv2.resize(np.dstack([b[..., :3] * b[..., 3:] / 255, b[..., 3]]).astype('float32'), (w, w), interpolation=cv2.INTER_AREA); d = np.zeros(z.shape[:2])
    d[box[1]:box[3], box[0]:box[2]] = np.abs(b - prem[box[1]:box[3], box[0]:box[2]])[..., :3].max(axis=2); cap = np.clip((d - 10) / 20, 0, 1); return np.where(z > 0, np.maximum(z, blur(cv2.dilate(cap, np.ones((3, 3))), .6)[..., None]), 0)
CLEAN = {('pirate', 'human'): ((690, 668, 120, 42), (802, 622, 34, 46)), ('viking', 'humanready'): ((665, 664, 34, 34), (570, 660, 40, 30)), ('viking', 'humanfit'): ((492, 546, 58, 44), (318, 716, 26, 34), (655, 632, 14, 30))}   # marks that the painter invented and that read like letters: the model's plain surface (region pixels: center, radii)
CLOSE = {('cap', 'robot'): (565, 662, 95, 60)}   # a gap in the model that would show the page behind the character: closed with the material around it (region pixels: x, y, width, height)
def light_edge(res, z):
    """Half-transparent edge pixels that are much darker than the bright trim beside them would show as a thin dark line on a light page: they take the color of the trim."""
    a = np.asarray(res, float); al = a[..., 3]; solid = al >= 250; lum = a[..., :3].mean(2); _, near = cv2.distanceTransformWithLabels((~solid).astype('uint8'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.where(solid); at = np.zeros(near.max() + 1, int); at[near[ys, xs]] = np.arange(len(ys)); src = at[near]; c = a[ys[src], xs[src], :3]
    bad = (al > 0) & (al < 250) & (z > .5) & (c.mean(2) - lum > 45) & (cv2.dilate(solid.astype('uint8'), np.ones((5, 5))) > 0); out = a.copy(); out[bad, :3] = c[bad]; return out.round().astype('uint8')
COVER = {('cap', 'humanready'): ((230, 700, 96, 36),), ('cap', 'humangready'): ((237, 697, 89, 23), (234, 713, 52, 19))}   # gold trim of the model that pokes through the curled brim: covered with the cloth around it (region pixels: x, y, width, height)
def finish(item, who, painted, mix=.35):
    p, box, f, col, out, ha, free, lost, inside, ear, sh = compose(item, who, f'h_{item}_{who}.png'); C = pose(item, who); x0, y0, w0 = W[who][1]; w = box[2] - box[0]; human = who.startswith('human')
    paint = np.asarray(Image.open(painted).convert('RGB'), float); bg = np.median(paint[:100].reshape(-1, 3), axis=0); flat = np.asarray(over(Image.fromarray(np.dstack([col, out * 255]).clip(0, 255).round().astype('uint8'))), float)
    if (item, who) in CLOSE:
        cx_, cy_, cw_, ch_ = CLOSE[item, who]; gap = np.zeros((1024, 1024), 'uint8'); gap[cy_:cy_ + ch_, cx_:cx_ + cw_] = ha[cy_:cy_ + ch_, cx_:cx_ + cw_] < .97; gap = cv2.dilate(gap, np.ones((5, 5)))
        paint, flat, col = (cv2.inpaint(q.clip(0, 255).round().astype('uint8'), gap, 5, cv2.INPAINT_TELEA).astype(float) for q in (paint, flat, col)); ha, out = np.where(gap > 0, 1.0, ha), np.where(gap > 0, 1.0, out)
    if (item, who) in COVER:
        k_ = cap_size()[0]; ox_, oy_ = (C['cx'] - x0) * f, (C['cy'] - y0) * f; m_ = np.zeros((1024, 1024), 'uint8')
        for cx_, cy_, cw_, ch_ in COVER[item, who]: cx_, cy_, cw_, ch_ = (round(q) for q in (ox_ + (cx_ - ox_) * k_, oy_ + (cy_ - oy_) * k_, cw_ * k_, ch_ * k_)); own = np.s_[cy_:cy_ + ch_, cx_:cx_ + cw_]; m_[own] = (flat[own][..., 0] > flat[own][..., 2] + 4) | (paint[own][..., 0] > paint[own][..., 2] + 4)
        m_ = cv2.dilate(m_, np.ones((9, 9)))
        paint, flat, col = (cv2.inpaint(q.clip(0, 255).round().astype('uint8'), m_, 7, cv2.INPAINT_TELEA).astype(float) for q in (paint, flat, col))
    yy, xx = np.mgrid[0:1024, 0:1024]; r = math.radians(C['roll']); v = (-(xx / f + x0 - C['cx']) * math.sin(r) + (yy / f + y0 - C['cy']) * math.cos(r)) / C['rx']
    # the hat: brushwork of the paint-over, with the crisp light and edges of the 3D render
    hm = blur(ha, 1.2) * mix
    if item in ('wizard', 'pirate', 'cap'): hm = np.maximum(hm, ha * blur(np.clip((flat[..., 0] - flat[..., 2] - 12) / 40, 0, 1), .8) * .72)   # the embroidery is finer than the brush: its shape stays
    if item == 'pirate':   # the feather is gray, as on the inventory picture; the painter likes to make it blue. Brushwork from the paint-over, color from the model
        lab_ = cv2.cvtColor((paint / 255).astype('float32'), cv2.COLOR_RGB2LAB); own_ = cv2.cvtColor((flat / 255).astype('float32'), cv2.COLOR_RGB2LAB)
        t = np.clip((blur(own_[..., 0], 2.5) - 40) / 26, 0, 1); hot = t * t * (3 - 2 * t) * np.clip((5 - blur(own_[..., 2], 1)) / 10, 0, 1) * np.clip((blur(own_[..., 1], 1) - 5) / 8, 0, 1) * ha   # leather that catches too much rim light: violet leather with a soft transition, not white
        plume = ha * (own_[..., 0] > 26) * (np.hypot(own_[..., 1], own_[..., 2]) < 26) * (own_[..., 2] < 14); n, lb, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx((plume > .5).astype('uint8'), cv2.MORPH_OPEN, np.ones((5, 5)))); top = min(range(1, n), key=lambda i: st[i][1] if st[i][4] > 1500 else 9999) if n > 1 else 0
        plume = cv2.morphologyEx(cv2.copyMakeBorder((lb == top).astype('uint8'), 60, 60, 60, 60, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (71, 71)))[60:-60, 60:-60]; plume = blur(cv2.dilate(plume, np.ones((9, 9))) * (top > 0) * (own_[..., 2] < 16), 1.5) * ha * (1 - hot); print('feather', int((lb == top).sum()), st[top][:4]); gray = blur(own_[..., 1], 5) * .35, blur(own_[..., 2], 5) * .35
        
        for q in (lab_, own_): l_ = q[..., 0]; q[..., 0] = l_ * (1 - hot) + (38 + (l_ - 40).clip(-40) * np.where(l_ > 40, .28, 1)) * hot; q[..., 1] = q[..., 1] * (1 - hot) + 26 * hot; q[..., 2] = q[..., 2] * (1 - hot) - 36 * hot
        lab_[..., 1], lab_[..., 2] = (lab_[..., i + 1] * (1 - plume) + gray[i] * plume for i in (0, 1)); lab_[..., 0] = lab_[..., 0] + 6 * plume; paint = cv2.cvtColor(lab_, cv2.COLOR_LAB2RGB).clip(0, 1) * 255.0; own_[..., 1] = own_[..., 1] * (1 - plume * .6); own_[..., 2] = own_[..., 2] * (1 - plume * .6); flat = cv2.cvtColor(own_, cv2.COLOR_LAB2RGB).clip(0, 1) * 255.0
    for cx_, cy_, rx_, ry_ in CLEAN.get((item, who), ()): hm = np.maximum(hm, blur(ha, 1.2) * np.clip((1.25 - np.hypot((xx - cx_) / rx_, (yy - cy_) / ry_)) / .4, 0, 1))
    if item == 'pirate' and who in READY:   # the leather on the far side gets the violet edge light of the version approved before; without it, it was as brown as the old cap that sat there
        ox_ = (C['cx'] - x0) * f; far = np.clip((xx - ox_ - 40) / 160, 0, 1); far = far * far * (3 - 2 * far); lift = (blur(far * ha * np.clip((14 - (flat[..., 0] - flat[..., 2])) / 14, 0, 1), 2) * ha * (1 - plume))[..., None] * np.array([12., 9., 28.]); paint, flat = (q + lift * np.clip((110 - q.mean(2, keepdims=True)) / 60, 0, 1) for q in (paint, flat))
    hm = hm[..., None]; rgb = paint * (1 - hm) + flat * hm; al = out.copy(); near = (cv2.dilate((free > .3).astype('uint8'), np.ones((9, 9))) > 0) & (ear < .5); h1 = np.clip(ha * 1.02, 0, 1)
    if human:   # hair pressed out under the rim comes from the paint-over; the gaps between the curls stay open
        d = blur(np.sqrt((((paint - bg) * np.array([1, 1.15, 1])) ** 2).sum(axis=2)), 1.0); soft = np.clip((d - 9) / 12, 0, 1); low = near & (v > -.13) & (h1 < .5); n, lab, st, _ = cv2.connectedComponentsWithStats((soft < .9).astype('uint8'), connectivity=4)
        for i in range(1, n):
            if st[i][4] < 160: soft[lab == i] = 1
        if who in SKULL: full_ = cv2.erode(out.astype('float32'), np.ones((5, 5))); gap = np.clip(full_ - soft, 0, 1) * (h1 < .5); rgb = rgb * (1 - gap[..., None]) + col * gap[..., None]; soft = np.maximum(soft, full_)   # dark hair looks like the dark background: inside its outline it stays closed
        al = np.where(low, np.maximum(soft, h1), al); mine = near
    else: mine = near & (h1 > .02)   # fur, metal and slime keep their own surface, with the shadow of the rim
    k = np.where(mine, 1.0, 0.0); k = np.where(h1 > .02, np.maximum(k * h1, 0) if not human else k, k)[..., None]
    if item in OPEN and human: k = np.where((v < -.13) & (h1 < .5), 0, k[..., 0])[..., None]   # the hair inside the crown: from the bare head
    A = al[..., None]; clean = np.where(A > .04, (rgb - (1 - A) * bg) / np.maximum(A, .04), 0).clip(0, 255); rgb = clean * k + np.where(A > 0, col, 0) * (1 - k)
    if who in SKULL: rgb = rgb * (1 - .34 * sh * (1 - h1))[..., None]   # the painter lightens the shadow under the rim: some of it comes back
    if who in READY: c_ = calm(rgb, who); rgb = rgb + (c_ - rgb) * (1 - h1)[..., None]
    pre = np.dstack([rgb * (al > .9)[..., None], (al > .9).astype(float)]); pre = blur(pre, 2.5); t = np.clip((.85 - al) / .5, 0, 1)[..., None] * (pre[..., 3:] > .02) * near[..., None]; rgb = rgb * (1 - t) + pre[..., :3] / np.maximum(pre[..., 3:], 1e-3) * t   # no dark fringe
    n, lab, st, _ = cv2.connectedComponentsWithStats((al > .15).astype('uint8')); al = al * cv2.dilate(np.isin(lab, [i for i in range(1, n) if st[i][4] > 1500]).astype('uint8'), np.ones((3, 3)))
    small = cv2.resize(np.dstack([rgb * al[..., None], al * 255]).astype('float32'), (w, w), interpolation=cv2.INTER_AREA); full = np.asarray(portrait(p), float); prem = np.dstack([full[..., :3] * full[..., 3:] / 255, full[..., 3]]); new = prem.copy(); new[box[1]:box[3], box[0]:box[2]] = small; new = slime_girl_brow(new, prem, ha, box, w) if who == 'slimeg' else new; new = ear_roots(new, prem) if who == 'raccoon' and item in OPEN else new; z = zone(p)[..., None]; z = no_old_cap(z, prem, box, w) if who == 'slime' else z; m = new * z + prem * (1 - z)
    res = np.dstack([np.where(m[..., 3:] > 0, m[..., :3] * 255 / np.maximum(m[..., 3:], 1e-3), 0), m[..., 3]]); res = np.where(z > 0, res, full).clip(0, 255).round().astype('uint8'); assert (res[z[..., 0] == 0] == np.asarray(portrait(p))[z[..., 0] == 0]).all()
    if who in READY: res = no_specks(res, z[..., 0])
    if who in ('slimeg', 'raccoong') or (who == 'raccoon' and item != 'viking'):   # fine half-transparent lines inside the body (where her bow sat; between ear and hat) become as opaque as what is around them; outlines stay soft. The raccoonfolk boy's helmet is approved and stays as it is
        al_ = res[..., 3]; shut = cv2.morphologyEx(al_, cv2.MORPH_CLOSE, np.ones((13, 13), 'uint8')); res[..., 3] = np.where((z[..., 0] > 0) & (full[..., 3] > 250) & (cv2.erode(al_, np.ones((7, 7), 'uint8')) > 90), np.maximum(al_, shut), al_)
    if item == 'cap' and who in READY: res = light_edge(res, z[..., 0])
    if who in READY and item in ('wizard', 'tophat', 'pirate', 'propeller'):   # a pinhole where brim and curls meet lets a light page through: closed, outlines stay soft. The hats approved before this keep every pixel
        al_ = res[..., 3]; shut = cv2.morphologyEx(al_, cv2.MORPH_CLOSE, np.ones((7, 7), 'uint8')); res[..., 3] = np.where((z[..., 0] > 0) & (cv2.erode(al_, np.ones((5, 5), 'uint8')) > 90), np.maximum(al_, shut), al_)
    to = 'delivered-ready' if who in READY else 'delivered-fit' if who in SKULL else 'delivered'; os.makedirs(to, exist_ok=True); im = Image.fromarray(res); im.save(f'{to}/{p}__{ID[item]}.png'); return im, p, box
if __name__ == '__main__':
    mode, item, who = sys.argv[1:4]; k = f'{item}_{who}'
    if mode == 'under':
        p, box, f, col, out, ha, free, lost, *_ = compose(item, who, f'h_{k}.png'); im = Image.fromarray(np.dstack([col, out * 255]).clip(0, 255).round().astype('uint8')); im.save(f'u_{k}.png'); over(im).save(f'u_{k}_flat.png'); Image.fromarray((blur(free, 4) * 255).clip(0, 255).astype('uint8')).save(f'm_{k}.png'); print(k, f'hat outside the repaint area: {lost:.1%}')
    else:
        im, p, box = finish(item, who, sys.argv[4], float(sys.argv[5]) if len(sys.argv) > 5 else .35); s = Image.new('RGB', (2020, 1000))
        for i, c in enumerate(((43, 37, 64), (225, 220, 210))): s.paste(over(im, c).crop(box).resize((1000, 1000), Image.LANCZOS), (i * 1020, 0))
        s.save(f'f_{k}.png'); print(p, ID[item], 'finished, original pixels outside the area unchanged')
