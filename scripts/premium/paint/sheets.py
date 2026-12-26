"""Large before-and-after sheets of the painted helmets, from the files the importer prepared (exactly what the game would show).

    python3 scripts/premium/paint/sheets.py docs/art-marathon/helmets
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from equip_common import *
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); ITEM = 'item-viking-helmet-of-indoor-voice'; NAMES = {'race-human-boy': 'Standard-Issue Human', 'race-robot-boy': 'Robot', 'race-raccoonfolk-boy': 'Raccoonfolk', 'race-slime-boy': 'Slime'}
F = lambda s, b=True: ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if b else ''}.ttf", s)
BG, INK, SOFT = (24, 18, 40), (245, 240, 255), (190, 180, 214)
def layers(p):
    d = os.path.join(ROOT, 'art-production/staging', f'{p}__{ITEM}', 'art/equipped', p); body = Image.open(os.path.join(d, 'body.webp')).convert('RGBA'); c = Image.new('RGBA', (1024, 1024)); c.alpha_composite(body, AT); c.alpha_composite(Image.open(os.path.join(d, ITEM + '.webp')).convert('RGBA')); return c
def on(im, bg): b = Image.new('RGBA', im.size, bg + (255,)); b.alpha_composite(im); return b.convert('RGB')
def sheet(p):
    before, after = portrait(p).convert('RGBA'), layers(p); x, y, w = SPEC[p]['crop']; cx = x + AT[0] + w // 2; head = (cx - 210, y + AT[1] - 130, cx + 210, y + AT[1] + 290); full = (112, 60, 912, 1010)
    W = 2000; s = Image.new('RGB', (W, 2340), BG); d = ImageDraw.Draw(s); d.text((50, 34), f'{NAMES[p]}, boy: Viking Helmet of Indoor Voice', font=F(44), fill=INK)
    for i, (im, t) in enumerate(((before, 'Today'), (after, 'Painted and worn'))):
        ox = 50 + i * 960; d.text((ox, 104), t, font=F(32), fill=SOFT)
        s.paste(on(im, (43, 37, 64)).crop(full).resize((940, 1116), Image.LANCZOS), (ox, 156))
        s.paste(on(im, (43, 37, 64)).crop(head).resize((940, 940), Image.LANCZOS), (ox, 1300))
    d.text((50, 2262), 'Outside the repaint area every pixel comes from the original portrait. Waiting for approval. Not in the game.', font=F(28, False), fill=SOFT); s.save(os.path.join(OUT, f'{p}.jpg'), quality=90); return before, after
have = [p for p in NAMES if os.path.isdir(os.path.join(ROOT, 'art-production/staging', f'{p}__{ITEM}'))]; pairs = [sheet(p) for p in have]
o = Image.new('RGB', (2400, 1500), BG); d = ImageDraw.Draw(o); cw = 2400 // len(have)
for i, (p, (b, a)) in enumerate(zip(have, pairs)):
    for r, im in enumerate((b, a)): o.paste(on(im, BG).crop((112, 40, 912, 1010)).resize((560, 679), Image.LANCZOS), (i * cw + (cw - 560) // 2, 60 + r * 720))
    d.text((i * cw + cw // 2, 40), NAMES[p], font=F(32), fill=INK, anchor='mm')
o.save(os.path.join(OUT, 'all.jpg'), quality=90); print(len(have), 'sheets')
