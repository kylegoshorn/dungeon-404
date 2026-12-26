"""From a repaint of one object to a transparent picture. The old picture says roughly where the object is; the new one decides the edge.

    python object.py <repaint.png> <old picture.webp> <out.webp> [finished size] [glow]
"""
import sys; import numpy as np, cv2
from PIL import Image, ImageFilter
def cut(paint, old, glow=False, reach=34):
    """paint: 1024 px RGB on an even background. old: alpha of the design on the same canvas (0-1)."""
    p = np.asarray(paint, 'float32'); bg = np.median(np.concatenate([p[:14].reshape(-1, 3), p[-14:].reshape(-1, 3), p[:, :14].reshape(-1, 3), p[:, -14:].reshape(-1, 3)]), axis=0)
    k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * n + 1,) * 2); o = (old > .6).astype('uint8'); sure = cv2.erode(o, k(16)); may = cv2.dilate((old > .3).astype('uint8'), k(reach))
    d = cv2.GaussianBlur(np.sqrt((((p - bg) * np.array([1, 1.15, 1])) ** 2).sum(axis=2)), (0, 0), 1); m = np.where(sure > 0, cv2.GC_FGD, np.where(may == 0, cv2.GC_BGD, np.where((o > 0) & (d > 9), cv2.GC_PR_FGD, np.where(d > 26, cv2.GC_PR_FGD, cv2.GC_PR_BGD)))).astype('uint8')
    cv2.grabCut(cv2.cvtColor(p.clip(0, 255).astype('uint8'), cv2.COLOR_RGB2BGR), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK); fg = np.isin(m, (1, 3)).astype('uint8')
    fg = cv2.morphologyEx(cv2.morphologyEx(fg, cv2.MORPH_CLOSE, k(3)), cv2.MORPH_OPEN, k(2)); n, lab, st, _ = cv2.connectedComponentsWithStats(fg); fg = np.isin(lab, [i for i in range(1, n) if st[i][4] > 500]).astype('float32')
    a = np.clip((cv2.GaussianBlur(fg, (0, 0), 2) - .6) / .36, 0, 1)  # a hair inside the edge, so no dark line of the background is left
    if glow: a = np.maximum(a, np.clip((d - 10) / 90, 0, 1) * cv2.GaussianBlur(may.astype('float32'), (0, 0), 10))
    A = a[..., None]; rgb = np.where(A > .05, (p - (1 - A) * bg) / np.maximum(A, .05), 0).clip(0, 255); solid = (a > .96).astype('float32'); near = cv2.GaussianBlur(np.dstack([rgb * solid[..., None], solid]), (0, 0), 3); t = np.clip((.9 - a) / .5, 0, 1)[..., None] * (near[..., 3:] > .02) * (0 if glow else 1)
    rgb = rgb * (1 - t) + near[..., :3] / np.maximum(near[..., 3:], 1e-3) * t; return np.dstack([rgb, a * 255])
def frame(a, size, fill=.93):
    """Centered, with the same small margin everywhere, made smaller with the transparency taken into account."""
    ys, xs = np.where(a[..., 3] > 10); c = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; h, w = c.shape[:2]; f = size * fill / max(h, w); P = np.dstack([c[..., :3] * c[..., 3:] / 255, c[..., 3]]).astype('float32'); P = cv2.resize(P, (max(1, round(w * f)), max(1, round(h * f))), interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC).clip(0, 255)
    out = np.zeros((size, size, 4), 'float32'); y, x = (size - P.shape[0]) // 2, (size - P.shape[1]) // 2; out[y:y + P.shape[0], x:x + P.shape[1]] = P; al = out[..., 3:]; return Image.fromarray(np.dstack([np.where(al > 0, out[..., :3] * 255 / np.maximum(al, 1e-3), 0), al[..., 0]]).clip(0, 255).round().astype('uint8'))
if __name__ == '__main__':
    src, design, out = sys.argv[1:4]; size = int(sys.argv[4]) if len(sys.argv) > 4 else 512; im = Image.open(src).convert('RGB'); init = Image.open(src.replace('.out.png', '.in.png')).convert('RGB'); q = np.asarray(init, 'float32'); old = np.clip((cv2.GaussianBlur(np.sqrt(((q - q[4, 4]) ** 2).sum(axis=2)), (0, 0), 1) - 5) / 12, 0, 1)
    old = cv2.morphologyEx((old > .5).astype('uint8'), cv2.MORPH_CLOSE, np.ones((9, 9))).astype('float32'); r = frame(cut(im, old, 'glow' in sys.argv), size); r.save(out, **({'quality': 88, 'method': 6} if out.endswith('.webp') else {})); print(out, r.size)
