"""Before and after for one batch of fitted paintings, from the imported files (what the game would load), not from the painter's originals.
Usage: python scripts/premium/batch-board.py "<title>" <out.jpg> <job name> …"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); W = os.path.join(ROOT, 'art-production'); INK, SOFT, DARK, LIGHT = '#f4efff', '#c9bfe6', (43, 37, 64), (233, 228, 218)
def font(n, bold=False):
    for f in (f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if bold else ''}.ttf", os.path.join(ROOT, f"node_modules/dejavu-fonts-ttf/ttf/DejaVuSans{'-Bold' if bold else ''}.ttf")):
        if os.path.exists(f): return ImageFont.truetype(f, n)
    return ImageFont.load_default(n)
def dressed(job):
    a = os.path.join(W, 'staging', job['name'], 'art/equipped', job['portrait']); p = lambda n: os.path.join(a, n + '.webp'); im = Image.new('RGBA', (1024, 1024)); body = p('body') if os.path.exists(p('body')) else os.path.join(ROOT, f"public/art/crawl/{job['portrait']}.webp")
    for f, at in ((p(job['item'] + '-back'), (0, 0)), (body, (128, 224)), (p(job['item']), (0, 0))):
        if os.path.exists(f): im.alpha_composite(Image.open(f).convert('RGBA'), at)
    return im
def on(im, c): b = Image.new('RGBA', im.size, (*c, 255)); b.alpha_composite(im); return b.convert('RGB')
def main():
    title, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]; jobs = {j['name']: j for j in json.load(open(os.path.join(W, 'queue.json')))['jobs']}; st = json.load(open(os.path.join(W, 'status.json'))); C, H = 430, 500; per = 2 if len(names) > 1 else 1; rows = -(-len(names) // per)
    S = Image.new('RGB', (per * (C * 4 + 30) + 20, 96 + rows * H), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((24, 18), title, font=font(30, True), fill=INK); d.text((24, 58), 'Today  ·  Painted  ·  On a light page  ·  Close', font=font(18), fill=SOFT)
    for n, name in enumerate(names):
        j, e = jobs[name], st.get(name, {}); x0, y0 = 20 + (n % per) * (C * 4 + 30), 96 + (n // per) * H; new = dressed(j); old = Image.new('RGBA', (1024, 1024)); old.alpha_composite(Image.open(os.path.join(ROOT, f"public/art/crawl/{j['portrait']}.webp")).convert('RGBA'), (128, 224))
        diff = np.abs(np.asarray(on(new, DARK), int) - np.asarray(on(old, DARK), int)).max(2) > 24; diff = np.asarray(Image.fromarray((diff * 255).astype('uint8')).resize((128, 128), Image.BOX).resize((1024, 1024), Image.NEAREST)) > 130; ys, xs = np.where(diff); half = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 + 30; cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2; half = min(half, 512); cx, cy = min(max(cx, half), 1024 - half), min(max(cy, half), 1024 - half)
        ay = [i for i in np.where((np.asarray(new)[..., 3] > 20).any(1) | (np.asarray(old)[..., 3] > 20).any(1))[0]]; ax = np.where((np.asarray(new)[..., 3] > 20).any(0) | (np.asarray(old)[..., 3] > 20).any(0))[0]; w = max(ay[-1] - ay[0], ax[-1] - ax[0]) / 2 + 14; mx, my = (ax[0] + ax[-1]) / 2, (ay[0] + ay[-1]) / 2; full = tuple(int(v) for v in (mx - w, my - w, mx + w, my + w)); near = tuple(int(v) for v in (cx - half, cy - half, cx + half, cy + half))
        for k, (im, c, box) in enumerate(((old, DARK, full), (new, DARK, full), (new, LIGHT, full), (new, DARK, near))):
            t = Image.new('RGBA', (box[2] - box[0], box[3] - box[1])); t.paste(im.crop(box)); S.paste(on(t, c).resize((C - 10, C - 10), Image.LANCZOS), (x0 + k * C, y0))
        a = os.path.join(W, 'staging', name, 'art'); size = ', '.join(f"{os.path.basename(f)[:-5].replace(j['item'], 'item')} {os.path.getsize(os.path.join(a, f)) / 1024:.0f} KB" for f in e.get('files', []) if '/t/' not in f and f"/{j['portrait']}/" in f); state = {'approved': 'approved by Kyle', 'validated': 'waiting for Kyle'}.get(e.get('status'), e.get('status', 'not imported'))
        d.text((x0, y0 + C - 2), f"{j['itemName']}, {j['portrait'].replace('race-', '').replace('-', ' ')}", font=font(19, True), fill=INK); d.text((x0, y0 + C + 24), f"Importer: {'passed' if e else 'not run'}{', ' + str(len(e['warnings'])) + ' warning(s)' if e.get('warnings') else ''}  ·  {state}  ·  {size}", font=font(15), fill=SOFT)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); S.save(out, quality=86, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
if __name__ == '__main__': main()
