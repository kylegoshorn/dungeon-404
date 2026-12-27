"""One review board for each season: the small approved design beside the large final painting, from the imported files.
Usage: python scripts/premium/season-review.py <season> [<season> …]   (forgotten-infrastructure, neon-awakening, frozen-firewall, rise-of-the-forge, beyond-the-dungeon)
Writes docs/art-marathon/seasons/<season>.jpg. Reads only; it switches no season on."""
import importlib.util, json, os, sys
import cv2, numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('bb', os.path.join(HERE, 'batch-board.py')); B = importlib.util.module_from_spec(sp); sp.loader.exec_module(B); W = B.W
def near(new):
    """The square with the most drawing in it: that is where a better painting shows."""
    g = cv2.cvtColor(np.asarray(B.on(new, B.DARK)), cv2.COLOR_RGB2GRAY).astype('float32'); al = np.asarray(new)[..., 3]; e = np.abs(cv2.Laplacian(cv2.GaussianBlur(g, (0, 0), 2), cv2.CV_32F)) * (cv2.erode(al, np.ones((25, 25), 'uint8')) > 200)
    m = cv2.boxFilter(e, -1, (340, 340)); y, x = np.unravel_index(m[170:854, 170:854].argmax(), (684, 684)); return (int(x), int(y), int(x) + 340, int(y) + 340)
def main():
    jobs = json.load(open(os.path.join(W, 'queue.json')))['jobs']; st = json.load(open(os.path.join(W, 'status.json'))); C, H = 430, 500
    for season in sys.argv[1:]:
        L = [j for j in jobs if j.get('season') == season and j['type'] != 'equipped' and not j['name'].endswith('-wide')]; assert L, season; rows = -(-len(L) // 2)
        S = Image.new('RGB', (2 * (C * 4 + 30) + 20, 96 + rows * H), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((24, 18), ' '.join(w if w in ('of', 'the') else w.capitalize() for w in season.split('-')) + ': preview, not switched on', font=B.font(30, True), fill=B.INK)
        d.text((24, 58), 'Small design (384 to 448 pixels)  ·  Large painting  ·  Design, close  ·  Painting, close', font=B.font(18), fill=B.SOFT)
        for n, j in enumerate(L):
            i, e = j['name'], st.get(j['name']); x0, y0 = 20 + (n % 2) * (C * 4 + 30), 96 + (n // 2) * H; old = Image.open(os.path.join(B.ROOT, f'public/art/crawl/{i}.webp')).convert('RGBA'); f = os.path.join(W, 'staging', i, 'art/crawl', i + '.webp'); pics = [old]
            if e and os.path.exists(f):
                new = Image.open(f).convert('RGBA'); big = [q.resize((1024, 1024), Image.LANCZOS) for q in (old, new)]; box = near(big[1]); pics = [*big, big[0].crop(box), big[1].crop(box)]
            for k, q in enumerate(pics): S.paste(B.on(q.resize((C - 10, C - 10), Image.LANCZOS), B.DARK), (x0 + k * C, y0))
            state = {'approved': 'approved by Kyle', 'validated': 'waiting for Kyle', 'rejected': 'rejected'}.get((e or {}).get('status'), 'large painting not finished yet')
            d.text((x0, y0 + C - 2), j['itemName'], font=B.font(19, True), fill=B.INK); d.text((x0, y0 + C + 24), f"{j['rarity']}  ·  " + (f"Importer: passed  ·  {os.path.getsize(f) / 1024:.0f} KB  ·  " if len(pics) > 1 else '') + state, font=B.font(16), fill=B.SOFT)
        out = os.path.join(B.ROOT, 'docs/art-marathon/seasons', season + '.jpg'); os.makedirs(os.path.dirname(out), exist_ok=True); S.save(out, quality=86, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
if __name__ == '__main__': main()
