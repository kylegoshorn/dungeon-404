"""The headwear-ready heads: internal references for fitting hats. No cap, no goggles, and hair that follows the skull instead of standing off it.
The game never shows them. Face, pose, clothes and everything below the repaint line are the portrait, pixel for pixel.
python ready.py under humanready            -> y_<head>.png (transparent), y_<head>_flat.png and y_<head>_mask.png for the paint-over
python ready.py done  humanready <painted>  -> b_<head>.png (1024 px, the square of heads.py) and reference/<portrait>__headwear-ready.png (the whole character)"""
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import cv2
HEADS = {
 'humanready': dict(
    # what the portrait's cap and goggles cover
    cap=[(318, 30), (486, 30), (486, 124), (466, 124.5), (456, 116), (447, 108), (440, 104), (430, 101), (418, 98), (405, 99.5), (388, 104), (376, 110), (365, 120), (357, 130), (350, 141), (344, 145), (338, 143), (336, 128), (333, 100)],
    # the outline of flat hair on the skull: from the nape over the top to the far temple
    skull=[(339, 150), (336.5, 134), (337.5, 118), (340.5, 103), (345, 90), (352.5, 79.5), (364, 71.5), (379, 66.5), (396, 65), (412, 67), (426, 72), (437, 80), (444.5, 90), (449, 100), (452.5, 107.5), (456.5, 113), (456, 117.5), (460.5, 122), (460, 129)],
    # how the hair lies: from the whorl at the back of the top, back down to the nape and forward into the fringe
    flow=[[(378, 62), (361, 71), (349, 84), (343, 98), (341, 116), (342, 140)], [(378, 64), (365, 77), (356, 91), (350, 107), (348, 124), (347, 142)], [(379, 66), (373, 81), (367, 95), (361, 108), (356, 122), (352, 136)], [(380, 66), (382, 83), (379, 96), (374, 107), (368, 119)], [(382, 65), (392, 80), (394, 93), (391, 104), (386, 114)], [(384, 64), (403, 76), (411, 89), (411, 100), (406, 112)], [(386, 62), (413, 71), (426, 84), (430, 96), (430, 110)], [(386, 60), (417, 66), (435, 78), (444, 92), (451, 107), (459, 123)]],
    # the curls at the back: how far they stand off the head at the height of a hat, and where they are free again
    back=dict(edge=340, near=.62, top=112, free=140, cut=(114, .30))),
 'humangready': dict(
    cap=[(322, 30), (492, 30), (492, 122), (462, 121), (455, 112), (448, 103), (430, 91), (420, 92), (400, 101), (378, 109), (366, 118), (357, 128), (351, 141), (344, 141), (338, 131), (333, 122), (333, 100)],
    skull=[(341, 150), (338, 138), (336, 122), (337, 106), (341.5, 92), (349.5, 80), (361.5, 71), (377, 65), (395, 62.5), (413, 64), (428, 69), (440, 77.5), (447, 88), (451.5, 99), (455, 109), (458, 119), (459, 136)],
    combed='humang', middle=(396, 112), back=None)}
def smooth(pts, n=24):
    q = [pts[0]] + list(pts) + [pts[-1]]; o = []
    for i in range(1, len(q) - 2):
        for k in range(n): t = k / n; o.append([.5 * (2 * q[i][c] + (q[i + 1][c] - q[i - 1][c]) * t + (2 * q[i - 1][c] - 5 * q[i][c] + 4 * q[i + 1][c] - q[i + 2][c]) * t * t + (3 * q[i][c] - q[i - 1][c] - 3 * q[i + 1][c] + q[i + 2][c]) * t ** 3) for c in (0, 1)])
    return np.array(o + [list(q[-1])])
def setup(who):
    p, box, f = region(who); x0, y0, _ = W[who][1]; px = lambda pts: (np.array(pts, float) - (x0, y0)) * f; yy, xx = np.mgrid[0:1024, 0:1024].astype('float32')
    def shape(pts, n=12, soft=0): m = Image.new('L', (4096, 4096)); ImageDraw.Draw(m).polygon([tuple(v * 4) for v in px(smooth(pts, n))], fill=255); m = np.asarray(m.resize((1024, 1024), Image.LANCZOS), float) / 255; return cv2.GaussianBlur(m, (0, 0), soft) if soft else m
    z = np.clip(np.asarray(Image.fromarray((zone(p) * 255).astype('uint8')).crop(box).resize((1024, 1024), Image.BICUBIC), float) / 255, 0, 1)
    return p, box, f, px, xx / f + x0, yy / f + y0, shape, z, np.asarray(up(portrait(p), box), float)
def locks(H, f, px, X, Y, seed=4):
    """Broad flat locks, laid like shingles from the hairline up to the crown of the head. Each one is a tapered ribbon with a wave and a few finer strands, like his fringe."""
    rnd = random.Random(seed); S = 2; F = [smooth(g, 10) for g in H['flow']]; n = 80
    F = [np.array([[np.interp(k / (n - 1), np.linspace(0, 1, len(g)), g[:, c]) for c in (0, 1)] for k in range(n)]) for g in F]; im = np.zeros((1024 * S, 1024 * S, 3), 'float32') + np.array([32, 20, 21], 'float32'); L = []
    for row, many in ((.62, 15), (.48, 14), (.34, 13), (.20, 11), (.07, 9), (0, 8)):
        order = list(np.linspace(0, len(F) - 1, many)); rnd.shuffle(order)
        for g in order: L.append((max(0, row + rnd.uniform(-.07, .07)), min(len(F) - 1.001, max(0, g + rnd.uniform(-.3, .3)))))
    def ribbon(q, m, w, col, k=0): P = np.vstack([q + m * (w * .5 + k)[:, None], (q - m * (w * .5 - k)[:, None])[::-1]]); cv2.fillPoly(im, [np.round(px(P) * S).astype('int32')], tuple(float(v) for v in col), cv2.LINE_AA)
    for s0, g in L:
        i = int(g); t = g - i; C = F[i] * (1 - t) + F[i + 1] * t; a, b = int(s0 * (n - 1)), int(min(1, s0 + rnd.uniform(.42, .62)) * (n - 1)); q = C[a:b + 1]
        if len(q) < 10: continue
        d = np.gradient(q, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]; m = np.stack([-d[:, 1], d[:, 0]], 1); u = np.linspace(0, 1, len(q)); turn, ph = rnd.uniform(1.1, 1.8), rnd.uniform(0, 6)
        q = q + m * (rnd.uniform(1.6, 3.8) * np.sin(u * math.pi * turn + ph) * u)[:, None]; w = rnd.uniform(9, 14) * np.sin(np.clip(u * .86 + .13, 0, 1) * math.pi) ** .55; tone = rnd.uniform(.84, 1.14); col = lambda *c: np.array(c) * tone
        ribbon(q, m, w, col(27, 17, 19)); ribbon(q, m, w * .86, col(48, 31, 28)); ribbon(q, m, w * .58, col(62, 40, 33), -w * .06); ribbon(q, m, w * .26, col(80, 52, 40), -w * .12)
        for _ in range(4): c = rnd.uniform(-.40, .40); e = np.sin(u * math.pi) * .8 + .1; ribbon(q, m, e * rnd.uniform(.5, 1.0), col(*(rnd.choice(((30, 19, 20), (92, 60, 45), (72, 47, 37))))), w * c)
    im = cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_AREA).astype(float); return cv2.GaussianBlur(im, (0, 0), 1.6)
def combed(H, f, px, X, Y, xx, yy):
    """The girl's combed hair from bare.py, drawn in to the skull in every direction."""
    puffy = np.asarray(Image.open(f"b_{H['combed']}.png").convert('RGBA'), float).copy(); r, g, b = puffy[..., 0], puffy[..., 1], puffy[..., 2]; bead = cv2.GaussianBlur(cv2.dilate(((g + b > r * 2.05) & (X < 356) & (Y > 104)).astype('uint8'), np.ones((9, 9))).astype(float), (0, 0), 2)[..., None]; puffy[..., :3] = puffy[..., :3] * (1 - bead) + np.array([44, 28, 24.]) * bead   # no beads: the painter had invented them
    mx, my = px([H['middle']])[0]; T = np.linspace(-np.pi, np.pi, 1441); solid = cv2.morphologyEx((puffy[..., 3] > 128).astype('uint8'), cv2.MORPH_OPEN, np.ones((31, 31))); reach = lambda t: max([r for r in range(40, 520, 2) if 0 <= my + r * np.sin(t) < 1024 and 0 <= mx + r * np.cos(t) < 1024 and solid[int(my + r * np.sin(t)), int(mx + r * np.cos(t))]] or [200])
    before = np.array([reach(t) for t in T], 'float32'); before = cv2.GaussianBlur(np.r_[before, before, before].reshape(-1, 1), (1, 41), 0).ravel()[1441:2882]; s = px(smooth(H['skull'])) - (mx, my); a = np.arctan2(s[:, 1], s[:, 0]); a = np.where(a > np.pi / 2, a - 2 * np.pi, a); o = np.argsort(a); after = np.interp(np.where(T > np.pi / 2, T - 2 * np.pi, T), a[o], np.hypot(*s.T)[o])
    ang, rad = np.arctan2(yy - my, xx - mx), np.hypot(xx - mx, yy - my); ratio = before / after; own_ = cv2.GaussianBlur(((T > 2.0) | (T < -2.92)).astype('float32').reshape(-1, 1), (1, 81), 0).ravel(); ratio = ratio * (1 - own_) + own_; q = np.interp(ang, T, ratio); q = 1 + (q - 1) * np.clip(rad / np.interp(ang, T, after) / .6, 0, 1); prem = np.dstack([puffy[..., :3] * puffy[..., 3:] / 255, puffy[..., 3]]).astype('float32')
    m = cv2.remap(prem, (mx + (xx - mx) * q).astype('float32'), (my + (yy - my) * q).astype('float32'), cv2.INTER_AREA); al = np.clip(m[..., 3:] / 255, 0, 1); return m[..., :3] + np.array([34, 22, 22.]) * (1 - al)
def under(who):
    H = HEADS[who]; p, box, f, px, X, Y, shape, z, orig = setup(who); yy, xx = np.mgrid[0:1024, 0:1024].astype('float32'); head = shape(H['skull'] + [(440, 150), (360, 150)], 12)
    rgb = combed(H, f, px, X, Y, xx, yy) if 'combed' in H else locks(H, f, px, X, Y)
    # round form: light from the upper left, darker toward the far side and under the crown of the head
    cx, cy = 394, 112; nx, ny = np.clip((X - cx) / 60, -1, 1), np.clip((Y - cy) / 54, -1, 1); nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1)); lit = np.clip(-.48 * nx - .52 * ny + .70 * nz, 0, 1.2); rgb = rgb * (.50 + .74 * lit)[..., None]
    deep = cv2.distanceTransform((head > .5).astype('uint8'), cv2.DIST_L2, 5) / f; edge = np.exp(-(deep / 1.5) ** 2) * (head > 0); warm, cool = edge * np.clip((392 - X) / 30, 0, 1), edge * np.clip((X - 424) / 18, 0, 1)
    rgb = rgb * (1 - .62 * warm - .62 * cool)[..., None] + np.array([206, 124, 46.]) * .62 * warm[..., None] + np.array([128, 70, 196.]) * .62 * cool[..., None]
    side = np.clip((X - 440) / 16, 0, 1)[..., None] * .45; rgb = rgb * (1 - side) + rgb.mean(2, keepdims=True) * np.array([.95, .68, 1.5]) * side
    cap = shape(H['cap'], 8, 1.6) * np.clip(z * 1.02, 0, 1); al0 = orig[..., 3] / 255; own = np.dstack([orig[..., :3] * al0[..., None], al0]); own[..., :] *= (1 - cap)[..., None]
    new = cap.copy()
    if H['back']:   # his curls come closer to the head at the height of a hat; further down they are as free as before
        B = H['back']; t = np.clip((Y - B['top']) / (B['free'] - B['top']), 0, 1); t = t * t * (3 - 2 * t); k = B['near'] + (1 - B['near']) * t; left = X < B['edge'] + 2; mx_ = np.where(left, (B['edge'] - (B['edge'] - X) / k - (X - xx / f)) * f, xx)   # source column
        moved = cv2.remap(own.astype('float32'), mx_.astype('float32'), yy, cv2.INTER_CUBIC); w = (left * z)[..., None]; moved = moved * np.clip((Y - B['cut'][0] - B['cut'][1] * (B['edge'] - X) - 1.6 * np.sin(X * .9)) / 5 + .5, 0, 1)[..., None]; own = own * (1 - w) + np.clip(moved, 0, None) * w; new = np.maximum(new, cv2.GaussianBlur(((X < B['edge'] + 4) & (X > 296) & (Y > 88)).astype('float32'), (0, 0), 3) * z)
    a = np.clip(own[..., 3], 0, 1); reach = cv2.GaussianBlur(cv2.dilate((cap > .5).astype('uint8'), np.ones((23, 23))).astype('float32'), (0, 0), 3); hair = head * np.maximum(reach, (X < 345)) * z; hair = np.where(z < .02, 0, hair); out = a + hair * (1 - a); col = np.where(out[..., None] > 1e-4, (own[..., :3] + rgb * (hair * (1 - a))[..., None]) / np.maximum(out, 1e-4)[..., None], 0)
    im = Image.fromarray(np.dstack([col, out * 255]).clip(0, 255).round().astype('uint8')); im.save(f'y_{who}.png'); over(im).save(f'y_{who}_flat.png'); m = np.clip(np.maximum(new, reach * (Y < 125)) * z, 0, 1) * (cv2.dilate((out > .05).astype('uint8'), np.ones((19, 19))) > 0)
    Image.fromarray((cv2.GaussianBlur(m, (0, 0), 3) * 255 * z).clip(0, 255).astype('uint8')).save(f'y_{who}_mask.png'); print('underpainting ready:', who)
def done(who, painted, ref):
    """The painted head as a clean cut-out: brushwork inside the repaint area, the portrait everywhere else."""
    p, box, f, px, X, Y, shape, z, orig = setup(who); u = np.asarray(Image.open(f'y_{who}.png'), float); m = np.asarray(Image.open(f'y_{who}_mask.png'), float) / 255; paint = np.asarray(Image.open(painted).convert('RGB'), float)
    bg = cv2.GaussianBlur(np.where((cv2.dilate((u[..., 3] > 8).astype('uint8'), np.ones((41, 41))) == 0)[..., None], np.dstack([paint, np.ones((1024, 1024))]), 0).astype('float64'), (0, 0), 30); bg = bg[..., :3] / np.maximum(bg[..., 3:], 1e-7)   # the background as painted: not quite even
    d = cv2.GaussianBlur(np.sqrt((((paint - bg) * np.array([1, 1.15, 1])) ** 2).sum(2)), (0, 0), .9); al = np.clip((d - 15) / 17, 0, 1); raw = al.copy(); al = np.maximum(al, cv2.erode((u[..., 3] > 200).astype('uint8'), np.ones((121, 121))) * 1.0)
    hull = cv2.copyMakeBorder((np.where(m > .04, al, u[..., 3] / 255) > .5).astype('uint8'), 80, 80, 80, 80, cv2.BORDER_CONSTANT); hull = cv2.erode(cv2.morphologyEx(hull, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (71, 71))), np.ones((5, 5)))[80:-80, 80:-80] * (Y < 106) * (X > 348); al = np.maximum(al, cv2.GaussianBlur(hull.astype(float), (0, 0), 1) * (hull > 0))   # the top of a head has no dents: dark hair there is not background
    depth = cv2.distanceTransform((u[..., 3] > 128).astype('uint8'), cv2.DIST_L2, 5)
    n, lab, st, _ = cv2.connectedComponentsWithStats((np.where(m > .04, al, u[..., 3] / 255) < .5).astype('uint8'), connectivity=4)
    for i in range(1, n):
        if st[i][4] < 260 or (st[i][4] < 9000 and depth[lab == i].mean() > 8): al[lab == i] = 1   # pinholes in dark hair
    shut = cv2.morphologyEx(al.astype('float32'), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))); al = np.where(cv2.erode((np.where(m > .04, al, u[..., 3] / 255) > .1).astype('uint8'), np.ones((9, 9))) + (depth > 14) > 0, np.maximum(al, shut), al)   # deep inside, dark hair is closed
    n, lab, st, _ = cv2.connectedComponentsWithStats((np.where(m > .04, al, u[..., 3] / 255) > .15).astype('uint8')); al = al * cv2.dilate(np.isin(lab, [i for i in range(1, n) if st[i][4] > 1500]).astype('uint8'), np.ones((3, 3)))
    temple = cv2.erode((u[..., 3] / 255).astype('float32'), np.ones((3, 3))) * np.clip((X - 436) / 6, 0, 1) * np.clip((118 - Y) / 4, 0, 1); al = np.maximum(al, temple); fill = np.clip(al - raw, 0, 1)[..., None] * (m > .02)[..., None]; paint = paint * (1 - fill) + u[..., :3] * fill   # filled places get the color of the underpainting, not of the background
    A = al[..., None]; rgb = np.where(A > .04, (paint - (1 - A) * bg) / np.maximum(A, .04), 0).clip(0, 255); solid = np.dstack([rgb * (al > .9)[..., None], (al > .9) * 1.0]); solid = cv2.GaussianBlur(solid, (0, 0), 2.5); t = np.clip((.85 - al) / .5, 0, 1)[..., None] * (solid[..., 3:] > .02); rgb = rgb * (1 - t) + solid[..., :3] / np.maximum(solid[..., 3:], 1e-3) * t   # no dark fringe
    rgb = calm(rgb, who)
    k = np.clip((m - .04) / .22, 0, 1)[..., None]; pre = lambda c, a_: np.dstack([c * a_[..., None], a_ * 255]); new = pre(rgb, al) * k + pre(u[..., :3], u[..., 3] / 255) * (1 - k); differs = np.maximum(k[..., 0], (np.abs(pre(u[..., :3], u[..., 3] / 255) - pre(orig[..., :3], orig[..., 3] / 255)).max(2) > 2) * 1.0); out = new[..., 3] / 255
    Image.fromarray(np.dstack([np.where(out[..., None] > 1e-3, new[..., :3] / np.maximum(out, 1e-3)[..., None], 0), new[..., 3]]).clip(0, 255).round().astype('uint8')).save(f'b_{who}.png'); Image.fromarray((np.maximum(m, 0) * 255).astype('uint8')).save(f'c_{who}.png')
    w = box[2] - box[0]; small = cv2.resize(new.astype('float32'), (w, w), interpolation=cv2.INTER_AREA); ks = cv2.resize((cv2.dilate(differs, np.ones((5, 5))) * z).astype('float32'), (w, w), interpolation=cv2.INTER_AREA)[..., None]; full = np.asarray(portrait(p), float); prem = np.dstack([full[..., :3] * full[..., 3:] / 255, full[..., 3]]); zz = zone(p)[..., None]
    K = np.zeros((1024, 1024, 1)); K[box[1]:box[3], box[0]:box[2]] = ks; K = np.where((zz > 0) & (K > .02), 1, 0); N = prem.copy(); N[box[1]:box[3], box[0]:box[2]] = small; q = N * zz + prem * (1 - zz); res = np.where(K > 0, np.dstack([q[..., :3] * 255 / np.maximum(q[..., 3:], 1e-3) * (q[..., 3:] > .5), q[..., 3]]), full).clip(0, 255).round().astype('uint8')
    res = no_specks(res, zone(p)); face = zone(p) == 0; same = (K[..., 0] == 0) & face; assert (res[same] == np.asarray(portrait(p))[same]).all(); os.makedirs(ref, exist_ok=True); Image.fromarray(res).save(f'{ref}/{p}__headwear-ready.png'); face = zone(p) == 0; print(p, 'headwear-ready; changed pixels where nothing may change:', int((res[face] != np.asarray(portrait(p))[face]).any(-1).sum()))
if __name__ == '__main__':
    if sys.argv[1] == 'under': under(sys.argv[2])
    else: done(sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else 'reference')
