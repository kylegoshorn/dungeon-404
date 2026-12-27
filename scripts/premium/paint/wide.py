"""Wide scenes from the approved square backgrounds. Run it in a folder with wide/ and delivered/.
wide.py start <picture>…   wide/<picture>.in.png: the square design in the middle of 1280 x 832, both sides filled with its mirrored, softened edges
paint.py wide.json         wide/<picture>.out.png
wide.py finish <picture>…  delivered/<picture>-wide.png: exactly 3 : 2, 1536 x 1024"""
import os, sys, numpy as np, cv2; from PIL import Image, ImageFilter
W, H = 1280, 832; HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(HERE, '..', '..', '..', 'public', 'art', 'crawl', '')
def start(n):
    im = Image.open(R + n + '.webp').convert('RGB').resize((H, H), Image.LANCZOS); a = np.asarray(im).astype(np.float32); s = (W - H) // 2
    b = cv2.copyMakeBorder(a, 0, 0, s, s, cv2.BORDER_REFLECT_101); x = np.abs(np.arange(W) - W / 2) - H / 2; t = np.clip(x / 120, 0, 1)[None, :, None]
    soft = cv2.GaussianBlur(b, (0, 0), 2); noise = cv2.GaussianBlur(np.random.default_rng(5).normal(0, 1, (H, W, 3)), (0, 0), 3) * 30
    dark = 1 - .28 * np.clip(x / s, 0, 1)[None, :, None]; b = (b * (1 - t) + (soft + noise) * t) * dark
    Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save(f'wide/{n}.in.png')
    q = np.clip((np.abs(np.arange(W) - W / 2) - 330) / 110, 0, 1); q = q * q * (3 - 2 * q); Image.fromarray(np.repeat(((.36 + .64 * q) * 255).astype(np.uint8)[None], H, 0)).save('wide/mask.png')   # how much may change: little in the middle, a lot at the sides
def finish(n, src=None):
    """wide/<name>.out.png -> delivered/<name>-wide.png: cut to exactly 3 : 2, enlarged to 1536 x 1024, lightly sharpened"""
    im = Image.open(src or f'wide/{n}.out.png').convert('RGB').crop(((W - 1248) // 2, 0, (W + 1248) // 2, H)).resize((1536, 1024), Image.LANCZOS); im.filter(ImageFilter.UnsharpMask(1.6, 55, 2)).save(f'delivered/{n}-wide.png')
if __name__ == '__main__': [{'start': start, 'finish': finish}[sys.argv[1]](n) for n in sys.argv[2:]]
