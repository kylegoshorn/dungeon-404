"""Before-and-after picture of the rule in character-stage.css, from the photographs of scripts/qa/stage-rule-pages.mjs. Usage: python scripts/premium/rule-board.py <qa-artifacts/stage-rule> <out.jpg>"""
import os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFont
D, out = sys.argv[1:3]; F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n); N = 560; rows = [(n, t) for n, t in (('chromium', 'Chromium'), ('webkit-26', 'WebKit 26.6'), ('webkit-18', 'WebKit 18.4')) if os.path.isfile(f'{D}/{n}-portrait-with-rule.png')]
im = Image.new('RGB', (60 + 3 * (N + 20), 150 + len(rows) * (N + 60)), (15, 11, 28)); d = ImageDraw.Draw(im); d.text((40, 24), 'The one change to the website: worn pieces keep their full canvas', font=F(34), fill=(239, 234, 255))
d.text((40, 76), 'Real Inventory page, fictional student, emulated iPad (810 × 1080). Without the rule the page squeezes hat and cape to 94 %, and they slip off the head and shoulders.', font=F(19), fill=(190, 182, 214))
for k, (n, t) in enumerate(rows):
    y = 150 + k * (N + 60); a, b = (Image.open(f'{D}/{n}-portrait-{w}-rule.png').convert('RGB') for w in ('without', 'with')); m = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 24 else 0); box = m.getbbox(); s = Image.blend(b, Image.new('RGB', b.size, (15, 11, 28)), .6); s.paste((255, 64, 129), mask=m)
    for i, (q, w) in enumerate(((a, 'before: without the rule'), (b, 'after: with the rule'), (s, 'pink: everything that differs'))): x = 30 + i * (N + 20); im.paste(q.resize((N, round(q.height * N / q.width)), Image.LANCZOS).crop((0, 0, N, N)), (x, y)); d.text((x, y + N + 8), f'{t}, {w}', font=F(20), fill=(239, 234, 255))
im.save(out, quality=88); print(im.size)
