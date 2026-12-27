"""The head for the hair-aware fit: the hair that would lie under a hat is pressed flat onto the skull. Everything that already fell out from under the
character's own cap (fringe, curls at the ear, at the back and on the far side) stays exactly as it was painted in the portrait.
python pressed.py humanfit   needs b_human.png (bare.py) -> b_humanfit.png (transparent, 1024 px, the square of heads.py) and c_humanfit.png (where the old cap was: only there may hair be painted)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import cv2
HEADS = {'humanfit': dict(hair='human', middle=(394, 118),
    # the old cap in the portrait: everything inside this line is taken away
    cap=[(318, 30), (486, 30), (486, 124), (466, 124.5), (456, 116), (447, 108), (440, 104), (430, 101), (418, 98), (405, 99.5), (388, 104), (376, 110), (365, 120), (357, 130), (350, 141), (344, 145), (338, 143), (336, 128), (333, 100)],
    # the outline of the pressed hair, from the back over the crown of the head to the far side, where it springs out again below the rim
    skull=[(328, 150), (329, 134), (330, 116), (333, 100), (339, 91), (350, 83), (363, 76), (380, 71), (398, 70), (416, 72), (432, 78), (444, 87), (454, 97), (462, 108), (467, 121), (466, 136)],
    # the far side between the rim and his own curls: the outline of new curls with pointed tips
    far=[(430, 104), (436, 90), (446, 88), (453, 90.5), (458, 95.5), (461.5, 101), (466.5, 105.5), (461.8, 105.8), (463.2, 111), (467, 115.5), (471.5, 118), (465.5, 119), (464.5, 124), (459, 129), (450, 128), (438, 116)],
    # their strokes come from his own curls further down: middle there, middle here, turned by, size, half width and height
    curls=[((455, 141), (452, 106), -24, .92, (15, 20)), ((457, 134), (459, 116), 8, .85, (11, 14)), ((452, 146), (445, 100), -46, .8, (13, 17))])}
def smooth(pts, n=24):
    q = [pts[0]] + list(pts) + [pts[-1]]; o = []
    for i in range(1, len(q) - 2):
        for k in range(n): t = k / n; o.append([.5 * (2 * q[i][c] + (q[i + 1][c] - q[i - 1][c]) * t + (2 * q[i - 1][c] - 5 * q[i][c] + 4 * q[i + 1][c] - q[i + 2][c]) * t * t + (3 * q[i][c] - q[i - 1][c] - 3 * q[i + 1][c] + q[i + 2][c]) * t ** 3) for c in (0, 1)])
    return np.array(o + [list(q[-1])])
def pressed(who):
    H = HEADS[who]; p, box, f = region(who); x0, y0, _ = W[who][1]; px = lambda pts: (np.array(pts, float) - (x0, y0)) * f; yy, xx = np.mgrid[0:1024, 0:1024].astype('float32')
    orig = np.asarray(up(portrait(p), box), float); puffy = np.asarray(Image.open(f"b_{H['hair']}.png").convert('RGBA'), float); mx, my = px([H['middle']])[0]
    ang, rad = np.arctan2(yy - my, xx - mx), np.hypot(xx - mx, yy - my); T = np.linspace(-np.pi, np.pi, 1441)
    # how far the hair reaches in every direction: before (the painted head) and after (the skull)
    solid = cv2.morphologyEx((puffy[..., 3] > 128).astype('uint8'), cv2.MORPH_OPEN, np.ones((31, 31))); before = np.array([max([r for r in range(40, 520, 2) if 0 <= my + r * np.sin(t) < 1024 and 0 <= mx + r * np.cos(t) < 1024 and solid[int(my + r * np.sin(t)), int(mx + r * np.cos(t))]] or [200]) for t in T])
    before = cv2.GaussianBlur(np.r_[before, before, before].astype('float32').reshape(-1, 1), (1, 61), 0).ravel()[1441:2882]
    s = px(smooth(H['skull'])) - (mx, my); a = np.arctan2(s[:, 1], s[:, 0]); a = np.where(a > np.pi / 2, a - 2 * np.pi, a); o = np.argsort(a); after = np.interp(np.where(T > np.pi / 2, T - 2 * np.pi, T), a[o], np.hypot(*s.T)[o])
    B, A = np.interp(ang, T, before), np.interp(ang, T, after); k = np.clip(rad / A, 0, 4); q = np.where(k < .35, 1, 1 + (B / A - 1) * np.clip((k - .35) / .65, 0, 1) ** .8)   # the strands move closer together toward the outside
    prem = np.dstack([puffy[..., :3] * puffy[..., 3:] / 255, puffy[..., 3]]).astype('float32'); flat = cv2.remap(prem, (mx + (xx - mx) * q).astype('float32'), (my + (yy - my) * q).astype('float32'), cv2.INTER_AREA)
    edge = np.clip((A - rad) / 2.2 + .5, 0, 1); al = np.maximum(flat[..., 3] / 255, .97) * edge; rgb = flat[..., :3] / np.maximum(flat[..., 3:] / 255, .25); dark = np.clip((A - rad) / 26, 0, 1)[..., None]; rgb = rgb * (.62 + .38 * dark)
    cool = np.clip((rgb[..., 2] - rgb[..., 0] * .82), 0, 255) * np.clip((446 - (xx / f + x0)) / 10, 0, 1); rgb = rgb - np.dstack([cool * .15, cool * 0, cool])   # the violet light stays on the far side; on top of the head the hair is brown
    base = np.array([34, 22, 24.]); t = np.clip(flat[..., 3:] / 255, 0, 1); rgb = rgb * t + base * (1 - t)
    def shape(pts, n): m = Image.new('L', (4096, 4096)); ImageDraw.Draw(m).polygon([tuple(v * 4) for v in px(smooth(pts, n))], fill=255); return np.asarray(m.resize((1024, 1024), Image.LANCZOS), float) / 255
    far = shape(H['far'], 8); body = np.clip((xx / f + x0 - 436) / 6, 0, 1)[..., None]; rgb = rgb * (1 - body) + np.array([38, 23, 34.]) * body
    for a_, b_, turn, size, (hw, hh) in H['curls']:
        (sx, sy), (tx, ty) = px([a_, b_]); M = cv2.getRotationMatrix2D((sx, sy), turn, size); M[:, 2] += (tx - sx, ty - sy); src = np.dstack([orig[..., :3] * orig[..., 3:] / 255, orig[..., 3]])
        hairy = np.clip((150 - orig[..., 0]) / 30, 0, 1) * np.clip((xx / f + x0 - 440 - 2.5 * np.sin(yy / 40)) / 2, 0, 1); src = src * (hairy * np.clip((1.1 - np.hypot((xx - sx) / (hw * f), (yy - sy) / (hh * f))) / .35, 0, 1))[..., None]   # hair only, no cheek
        c = cv2.warpAffine(src.astype('float32'), M, (1024, 1024), flags=cv2.INTER_CUBIC); ca = np.clip(c[..., 3:] / 255, 0, 1); rgb = np.where(ca > .02, c[..., :3] + rgb * (1 - ca), rgb)
    deep = cv2.distanceTransform((far > .5).astype('uint8'), cv2.DIST_L2, 5) / f; edge_ = np.exp(-(deep / 1.0) ** 2) * np.clip((xx / f + x0 - 450) / 10, 0, 1) * (far > 0); rgb = rgb * (1 - .55 * edge_[..., None]) + np.array([126, 66, 190.]) * .55 * edge_[..., None]   # violet light on the edge, as on his own curls
    al = np.maximum(al * np.clip(1 - (xx / f + x0 - 444) / 5, 0, 1), far)
    m = Image.new('L', (4096, 4096)); ImageDraw.Draw(m).polygon([tuple(v * 4) for v in px(smooth(H['cap'], 8))], fill=255); cap = cv2.GaussianBlur(np.asarray(m.resize((1024, 1024), Image.LANCZOS), float) / 255, (0, 0), 1.6)
    reach = cv2.GaussianBlur(cv2.dilate((cap > .5).astype('uint8'), np.ones((23, 23))).astype('float32'), (0, 0), 3); al = al * reach   # new hair only where the old cap was
    z = np.asarray(Image.fromarray((zone(p) * 255).astype('uint8')).crop(box).resize((1024, 1024), Image.BICUBIC), float) / 255; cap = cap * np.clip(z * 1.02, 0, 1)
    top = orig[..., 3] / 255 * (1 - cap); out = top + al * (1 - top); col = np.where(out[..., None] > 1e-4, (orig[..., :3] * top[..., None] + rgb * (al * (1 - top))[..., None]) / np.maximum(out, 1e-4)[..., None], 0)
    return Image.fromarray(np.dstack([col, out * 255]).clip(0, 255).round().astype('uint8')), Image.fromarray((reach * z * 255).clip(0, 255).round().astype('uint8'))
if __name__ == '__main__': head, new = pressed(sys.argv[1]); head.save(f'b_{sys.argv[1]}.png'); new.save(f'c_{sys.argv[1]}.png'); print('hair pressed:', sys.argv[1])
