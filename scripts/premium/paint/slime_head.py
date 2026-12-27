"""The part of the slime boy's head that his old cap covered, rebuilt from his own gel (no new painting): color and streaks continue across the old cap's edge, the edge light comes from his own outline further down.
python slime_head.py <b_slime.png from bare.py> <out.png>   (region picture, 1024 x 1024, transparent)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint_common import *
import cv2
from scipy.interpolate import splprep, splev
from scipy.spatial import cKDTree
def line(pts, n=900): t, _ = splprep(np.array(pts, float).T, s=0); return np.array(splev(np.linspace(0, 1, n), t)).T
def blur(a, s): return cv2.GaussianBlur(a.astype('float32'), (0, 0), s)
# where the cap ended on the gel, in canvas pixels; how far below it the gel is free of brows (the reach of the reflection)
EDGE = [(363.3, 488), (370, 475.5), (377.8, 463.3), (384.4, 456.7), (393.3, 448.9), (402, 441), (411, 433.3), (423, 426.7), (434.4, 420), (450, 410), (462, 401.5), (480, 397.8), (490, 395.6), (500, 392.8), (510, 388.3), (520, 383.3), (530, 377.8), (540, 371.7), (550, 365.6), (557.8, 360), (565, 356.6), (576.7, 356.1), (586.7, 358.3), (596.7, 361.7), (605.6, 365.6), (613.3, 371), (621, 378.3), (630, 388.3), (640, 399.4)]
REACH = ([363, 400, 440, 470, 495, 510, 525, 545, 565, 585, 600, 640], [22, 30, 26, 20, 9, 4, 2, 1.5, 7, 9, 3, 3]); SKIP = ([363, 400, 455, 480, 550, 562, 572, 640], [1.5, 3, 4, 4.5, 4.5, 3, 1, 1])   # SKIP: the cap's own shadow line stays out
def main(src, out):
    p, box, f = region('slime'); full = np.asarray(portrait(p), float); prem = np.dstack([full[..., :3] * full[..., 3:] / 255, full[..., 3]]).astype('float32'); old = np.asarray(Image.open(src).convert('RGBA'), float)
    yy, xx = np.mgrid[0:1024, 0:1024]; X, Y = (xx + .5) / f + box[0] - .5, (yy + .5) / f + box[1] - .5; get = lambda sx, sy: cv2.remap(prem, sx.astype('float32'), sy.astype('float32'), cv2.INTER_CUBIC)
    L = line(EDGE, 4000)
    T = np.gradient(L, axis=0); N = np.stack([-T[:, 1], T[:, 0]], 1); N /= np.linalg.norm(N, axis=1, keepdims=True); N = np.stack([blur(N[:, i:i + 1], 130)[:, 0] for i in (0, 1)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True)
    L = L + N * np.interp(L[:, 0], *SKIP)[:, None]; ly = np.interp(X, L[:, 0], L[:, 1], left=492, right=406); above = Y < ly; d, k = cKDTree(L).query(np.stack([X.ravel(), Y.ravel()], 1)); d, k = d.reshape(X.shape), k.reshape(X.shape)
    lim = np.interp(L[k, 0], *REACH); s = .5 + lim * np.tanh(d * .85 / lim); sx, sy = (blur(L[k, i] + N[k, i] * s, 2.5) for i in (0, 1)); gel = get(sx, sy); gel = gel[..., :3] * 255 / np.maximum(gel[..., 3:], 60)
    far = np.clip((d - lim * .5) / (lim * 1.2), 0, 1)[..., None]; soft = np.stack([blur(gel[..., i], 11) for i in range(3)], 2); gel = gel * (1 - far * .7) + soft * far * .7   # deeper inside the hat only color, no repeated drawing
    al = np.clip((blur(old[..., 3], 1.4) - 70) / 115, 0, 1); own = get(X, Y); al = np.where(above, al, own[..., 3] / 255); own = own[..., :3] * 255 / np.maximum(own[..., 3:], 8)
    # edge light: the same depth inside the outline, on his own flank (left) and cheek (right)
    depth = cv2.distanceTransform((al > .5).astype('uint8'), cv2.DIST_L2, 5) / f; A = prem[..., 3]
    def flank(side):
        e = np.array([np.interp(128, *((A[y, 280:420], np.arange(280, 420)) if side < 0 else (A[y, 719:600:-1], np.arange(719, 600, -1)))) for y in range(400, 700)], 'float32'); return blur(e.reshape(-1, 1), 2)[:, 0]
    mid = 505
    for side, start, step in ((-1, 490, .95), (1, 404, .8)):
        e = flank(side); sy = np.clip(start + (start - Y) * step, start - 6, 640); sx = np.interp(sy, np.arange(400, 700), e) - side * (depth + .8); g = get(sx, sy); g = g[..., :3] * 255 / np.maximum(g[..., 3:], 60)
        w = np.exp(-(depth / (9 if side < 0 else 7)) ** 2) * ((X < mid) if side < 0 else (X >= mid)) * np.clip((start + 4 - Y) / 14, 0, 1); gel = gel * (1 - w[..., None]) + g * w[..., None]
    # two of his own bubbles
    for (bx, by, r), (tx, ty, s) in (((449.5, 461.5, 14), (418, 411, .7)), ((587.5, 371.5, 10), (604, 343, .9))):
        q = np.hypot(X - tx, Y - ty) / s; b = get(bx + (X - tx) / s, by + (Y - ty) / s)[..., :3]; ref = np.stack([blur(b[..., i], 9 * f * s) for i in range(3)], 2); gel = gel + (b - ref) * np.clip((r - q) / 2.5, 0, 1)[..., None]
    t = np.clip((ly + np.interp(X, [555, 575], [0, 1.3]) - Y) / np.interp(X, [555, 575], [2.5, 1.5]), 0, 1)[..., None]; rgb = gel * t + own * (1 - t)
    Image.fromarray(np.dstack([rgb, al * 255]).clip(0, 255).round().astype('uint8')).save(out); print(out)
if __name__ == '__main__': main(*sys.argv[1:3])
