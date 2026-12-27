"""Before and after: the Slime's three tall hats on My Crawler, from the photographs of scripts/qa/hat-check.mjs. Usage: python scripts/premium/hat-board.py <qa-artifacts/hats> <out.jpg>"""
import os, sys
from PIL import Image, ImageDraw, ImageFont
D, out = sys.argv[1:3]; F = lambda n, b=False: ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if b else ''}.ttf", n)
CUT = (1180, 330, 2360, 1270); W = 560; H = round(W * (CUT[3] - CUT[1]) / (CUT[2] - CUT[0])); B = [(n, t) for n, t in (('chromium', 'Chromium'), ('webkit-26', 'WebKit 26.6'), ('webkit-18', 'WebKit 18.4')) if os.path.isfile(f'{D}/{n}-cap-after.png')]
ROWS = (('cap', 'Thinking Cap'), ('pirate', 'Pirate Hat'), ('viking', 'Viking helmet'), ('girl-viking', 'Viking helmet, girl'), ('bare', 'No equipment: nothing changes')); PAIR = 2 * W + 6
im = Image.new('RGB', (30 + len(B) * (PAIR + 30), 150 + len(ROWS) * (H + 52)), (15, 11, 28)); d = ImageDraw.Draw(im)
d.text((30, 22), "The Slime's three tall hats on a landscape iPad", font=F(36, True), fill=(239, 234, 255)); d.text((30, 76), 'Real My Crawler page, fictional students, emulated iPad (1180 × 820). Left: before. Right: now. The size of the character is the same.', font=F(21), fill=(190, 182, 214))
for i, (b, t) in enumerate(B):
    x = 30 + i * (PAIR + 30); d.text((x, 112), t, font=F(24, True), fill=(255, 193, 119))
    for k, (r, what) in enumerate(ROWS):
        y = 150 + k * (H + 52)
        for j, w in enumerate(('before', 'after')): im.paste(Image.open(f'{D}/{b}-{r}-{w}.png').convert('RGB').crop(CUT).resize((W, H), Image.LANCZOS), (x + j * (W + 6), y))
        d.text((x, y + H + 8), f'{what}: before | now' if r != 'bare' else what, font=F(20), fill=(200, 194, 222))
im.save(out, quality=86); print(im.size, os.path.getsize(out) // 1024, 'KB')
