"""From a repaint of one object to a transparent picture. The old picture says roughly where the object is; the new one decides the edge.

    python object.py <repaint .out.png> <design in the game .webp> <out.png or .webp> [finished size]

Soft light around a lamp or a crystal stays soft light: wherever the design is half see-through, brightness becomes transparency.
"""
import sys; import numpy as np, cv2
from PIL import Image, ImageFilter
k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * n + 1,) * 2)
def cut(paint, old, reach=30):
    """paint: 1024 px RGB on an even background. old: transparency of the design on the same canvas (0-1)."""
    p = np.asarray(paint, 'float32'); bg = np.median(np.concatenate([p[:14].reshape(-1, 3), p[-14:].reshape(-1, 3), p[:, :14].reshape(-1, 3), p[:, -14:].reshape(-1, 3)]), axis=0)
    o = (old > .85).astype('uint8'); o = cv2.morphologyEx(o, cv2.MORPH_OPEN, k(2)); sure = cv2.erode(o, k(14)); may = cv2.dilate(o, k(reach)); light = ((old > .015) & (cv2.dilate(o, k(6)) == 0)).astype('uint8')
    d = cv2.GaussianBlur(np.sqrt((((p - bg) * np.array([1, 1.15, 1])) ** 2).sum(axis=2)), (0, 0), 1); m = np.where(sure > 0, cv2.GC_FGD, np.where(may == 0, cv2.GC_BGD, np.where((o > 0) & (d > 9), cv2.GC_PR_FGD, np.where((d > 34) & (light == 0), cv2.GC_PR_FGD, cv2.GC_PR_BGD)))).astype('uint8')
    cv2.grabCut(cv2.cvtColor(p.clip(0, 255).astype('uint8'), cv2.COLOR_RGB2BGR), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK); fg = np.isin(m, (1, 3)).astype('uint8')
    fg = cv2.morphologyEx(cv2.morphologyEx(fg, cv2.MORPH_CLOSE, k(3)), cv2.MORPH_OPEN, k(3)); fg = (cv2.GaussianBlur(fg.astype('float32'), (0, 0), 4.5) > .52).astype('uint8')  # an even line without small teeth
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg); fg = np.isin(lab, [i for i in range(1, n) if st[i][4] > 500]).astype('float32')
    plain = cv2.morphologyEx(((d < 13) & (fg > 0)).astype('uint8'), cv2.MORPH_OPEN, k(2)); n, lab = cv2.connectedComponents(plain); rim = cv2.dilate((fg == 0).astype('uint8'), k(5))
    gap = np.isin(lab, [i for i in np.unique(lab[rim > 0]) if i]).astype('uint8'); fg = (cv2.GaussianBlur(np.where(cv2.dilate(gap, k(2)) > 0, 0, fg).astype('float32'), (0, 0), 1.5) > .5).astype('float32')  # background showing between folds and tassels
    a = np.clip((cv2.GaussianBlur(fg, (0, 0), 2) - .6) / .36, 0, 1)  # a hair inside the edge, so no dark line of the background is left
    A = a[..., None]; rgb = np.where(A > .05, (p - (1 - A) * bg) / np.maximum(A, .05), 0).clip(0, 255); solid = (a > .96).astype('float32'); near = cv2.GaussianBlur(np.dstack([rgb * solid[..., None], solid]), (0, 0), 3); t = np.clip((.9 - a) / .5, 0, 1)[..., None] * (near[..., 3:] > .02)
    rgb = rgb * (1 - t) + near[..., :3] / np.maximum(near[..., 3:], 1e-3) * t
    if light.mean() > .01:  # light: only what is brighter than the background, as see-through color
        up = np.maximum(p - bg, 0); z = cv2.GaussianBlur(cv2.dilate(light, k(10)).astype('float32'), (0, 0), 14); g = np.clip((up.max(axis=2) - 7) / 200, 0, 1) * z; tone = up / np.maximum(up.max(axis=2, keepdims=True), 1) * 255; w = (g * (1 - a))[..., None]; al = a[..., None] + w; rgb = np.where(al > 1e-3, (rgb * a[..., None] + tone * w) / np.maximum(al, 1e-3), 0); a = al[..., 0]
    return np.dstack([rgb, a * 255])
def place(design, init):
    """The design's transparency where the design stands in the input picture (centered, size found by trying)."""
    q = np.asarray(init, 'float32'); best = None
    for s in range(600, 1025, 4):
        im = Image.new('RGBA', (1024, 1024)); im.paste(design.resize((s, s), Image.BILINEAR), ((1024 - s) // 2,) * 2); x = np.asarray(im.resize((128, 128), Image.BOX), 'float32'); b = x[..., :3] * x[..., 3:] / 255 + q[4, 4] * (1 - x[..., 3:] / 255); e = np.abs(b - np.asarray(init.resize((128, 128), Image.BOX), 'float32')).mean()
        if best is None or e < best[0]: best = (e, s)
    s = best[1]; im = Image.new('L', (1024, 1024)); im.paste(design.getchannel('A').resize((s, s), Image.LANCZOS), ((1024 - s) // 2,) * 2); return np.asarray(im, 'float32') / 255, best
def frame(a, size, fill=.93):
    """Centered, with the same small margin everywhere, made smaller with the transparency taken into account."""
    ys, xs = np.where(a[..., 3] > 10); c = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; h, w = c.shape[:2]; f = size * fill / max(h, w); P = np.dstack([c[..., :3] * c[..., 3:] / 255, c[..., 3]]).astype('float32'); P = cv2.resize(P, (max(1, round(w * f)), max(1, round(h * f))), interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC).clip(0, 255)
    out = np.zeros((size, size, 4), 'float32'); y, x = (size - P.shape[0]) // 2, (size - P.shape[1]) // 2; out[y:y + P.shape[0], x:x + P.shape[1]] = P; al = out[..., 3:]; return Image.fromarray(np.dstack([np.where(al > 0, out[..., :3] * 255 / np.maximum(al, 1e-3), 0), al[..., 0]]).clip(0, 255).round().astype('uint8'))
if __name__ == '__main__':
    src, design, out = sys.argv[1:4]; size = int(sys.argv[4]) if len(sys.argv) > 4 else 512; old, fit = place(Image.open(design).convert('RGBA'), Image.open(src.replace('.out.png', '.in.png')).convert('RGB'))
    r = frame(cut(Image.open(src).convert('RGB'), old), size); r.save(out, **({'quality': 88, 'method': 6} if out.endswith('.webp') else {})); print(out, r.size, 'design found at', fit[1], 'px, difference', round(float(fit[0]), 1))
