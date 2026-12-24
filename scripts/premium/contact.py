"""One picture per group with every painted file and its name: docs/premium-collections/screenshots/art-<group>.jpg."""
import os, re
from PIL import Image, ImageDraw, ImageFont
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); D = os.path.join(root, 'docs/premium-collections')
rows = [[c.strip(' `') for c in l.split('|')[1:-1]] for l in open(D + '/ARTWORK_MANIFEST.md') if l.startswith('| `')]
G = {'headwear': 'hats', 'accessory': 'accessories', 'tool': 'tools', 'artifact': 'artifacts', 'Companions': 'companions', 'frames': 'frames', 'ackgrounds': 'backgrounds', 'chests': 'chests', 'Auras': 'auras-platforms', 'Platforms': 'auras-platforms', 'Planned': 'seasonal-not-active', 'Worn': 'hats'}
groups = {}
for r in rows: groups.setdefault(next(v for k, v in G.items() if k in r[2]), []).append(r)
font = ImageFont.truetype(os.path.join(root, 'node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf'), 13) if os.path.exists(os.path.join(root, 'node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf')) else ImageFont.load_default(13)
W, H, N = 220, 250, 7
for g, l in groups.items():
    im = Image.new('RGB', (W * min(N, len(l)), H * -(-len(l) // N)), '#241d33'); d = ImageDraw.Draw(im)
    for i, r in enumerate(l):
        x, y = i % N * W, i // N * H; p = Image.open(os.path.join(root, 'public/art/crawl', r[0] + '.webp')).convert('RGBA'); p.thumbnail((200, 200)); im.paste(p, (x + (W - p.width) // 2, y + 8 + (200 - p.height) // 2), p)
        name = r[1] if len(r[1]) < 30 else r[1][:28] + '…'; d.text((x + W / 2, y + 222), name, font=font, fill='#e8e3f5', anchor='mm')
    im.save(f'{D}/screenshots/art-{g}.jpg', quality=80, optimize=True); print(g, len(l), os.path.getsize(f'{D}/screenshots/art-{g}.jpg') // 1024, 'KB')
