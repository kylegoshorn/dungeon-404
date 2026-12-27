"""Wide blueprint: takes out the border lines of the square design, which stood in the middle of the wide picture. wide/bg-blueprint.out.png -> delivered/bg-blueprint-wide.png"""
import numpy as np, scipy.ndimage as nd; from PIL import Image, ImageFilter
a = np.asarray(Image.open('wide/bg-blueprint.out.png')).astype(float); rng = np.random.default_rng(2); x0, x1 = 217, 231
L, R = np.median(a[:, x0 - 4:x0], 1), np.median(a[:, x1 + 1:x1 + 5], 1); t = np.linspace(0, 1, x1 - x0 + 1)[None, :, None]; a[:, x0:x1 + 1] = L[:, None] * (1 - t) + R[:, None] * t + rng.normal(0, 1.2, (a.shape[0], x1 - x0 + 1, 1))
c = np.median(a, 0); d = np.clip(c - nd.median_filter(c, (31, 1)), 0, None); a[:, 1048:1062] -= .62 * d[1048:1062][None]   # the faint line on the right: only its extra light goes
yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]; w = np.clip((9 - np.hypot(xx - 978, yy - 207)) / 4, 0, 1)[..., None]; a = a * (1 - w) + np.median(a[186:194, 966:974], (0, 1)) * w   # one brown speck
im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).crop((30, 9, 1250, 822)).resize((1536, 1024), Image.LANCZOS); im.filter(ImageFilter.UnsharpMask(1.6, 55, 2)).save('delivered/bg-blueprint-wide.png')
