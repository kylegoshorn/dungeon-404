import sys, os, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from equip_common import *
BG = (43, 37, 64)
from heads import REGION as W
def region(who): p, (x, y, w) = W[who]; return p, (x + AT[0], y + AT[1], x + AT[0] + w, y + AT[1] + w), 1024 / w
def up(im, box): return im.crop(box).resize((1024, 1024), Image.LANCZOS)
def over(im, bg=BG): b = Image.new('RGBA', im.size, bg + (255,)); b.alpha_composite(im); return b.convert('RGB')

CALM = {'humanready': ((358, 117.5, 9, 15), (335.5, 136, 4, 4))}   # a bright strand that the painter put above his ear and that reads like a wire: portrait center and radii
def calm(rgb, who, k=1):
    """Thin bright lines at the places in CALM take the color of the hair around them. Dark strokes stay."""
    import cv2; x0, y0, w = W[who][1]; f = 1024 / w; yy, xx = np.mgrid[0:1024, 0:1024]; X, Y = xx / f + x0, yy / f + y0
    for cx, cy, rx, ry in CALM.get(who, ()):
        t = np.clip((1.15 - np.hypot((X - cx) / rx, (Y - cy) / ry)) / .35, 0, 1)[..., None] * k; soft = cv2.medianBlur(rgb.clip(0, 255).astype('uint8'), 39).astype(float); soft = cv2.GaussianBlur(soft, (0, 0), 3); line = np.clip((rgb.sum(2) - soft.sum(2) - 6) / 30, 0, 1)[..., None]; rgb = rgb * (1 - t * line) + soft * t * line
    return rgb
def no_specks(res, z, size=80):
    """What is left of a moved curl at the soft edge of the repaint area: tiny faint islands disappear. Only where painting is allowed."""
    import cv2; n, lab, st, _ = cv2.connectedComponentsWithStats((res[..., 3] > 3).astype('uint8'), connectivity=8); res = res.copy()
    for i in range(1, n):
        if st[i][4] < size and (z[lab == i] > 0).all(): res[lab == i] = 0
    return res
