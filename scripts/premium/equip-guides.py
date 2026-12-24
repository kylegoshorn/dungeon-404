"""Make the pilot kit in docs/premium-collections/equipped-pilot/: input pictures, fit plans and the comparison sheet.

A fit plan is a construction drawing that shows where a painting must sit. It is NOT artwork and never goes into the app.
The "rejected" column is redrawn from the numbers that the overlay renderer used (equip-overlay.json), for comparison only.
"""
import json, math, os
from PIL import Image, ImageDraw, ImageFont
from equip_common import ART, AT, PILOT, ROOT, SIZE, on_key, portrait, zone
K = os.path.join(ROOT, 'docs/premium-collections/equipped-pilot'); BG = '#2b2540'; item = Image.open(os.path.join(ART, PILOT['item'] + '.webp')).convert('RGBA')
old = json.load(open(os.path.join(ROOT, 'scripts/premium/equip-overlay.json')))
font = lambda s, b=False: ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if b else ''}.ttf", s)

def plan(c):
    F = 3; im = portrait(c['portrait']); base = Image.new('RGBA', im.size, BG); base.alpha_composite(im)
    z = Image.fromarray((zone(c['portrait']) * 88).astype('uint8')); base.paste(Image.new('RGBA', im.size, '#ffcf6b'), (0, 0), z)
    big = base.resize((SIZE * F, SIZE * F), Image.LANCZOS); d = ImageDraw.Draw(big); cx, cy, rx, ry, tilt = c['rim']; h = c['height']; t = math.radians(tilt)
    def P(u, v): return ((cx + u * math.cos(t) - v * math.sin(t) + AT[0]) * F, (cy + u * math.sin(t) + v * math.cos(t) + AT[1]) * F)
    def line(pts, col='#ffffff', w=2):
        q = [P(*p) for p in pts]; d.line(q, fill='#1a1430', width=(w + 2) * F // 2 * 2, joint='curve'); d.line(q, fill=col, width=w * F, joint='curve')
    arc = lambda a, b, dy=0, k=1: [(k * rx * math.cos(math.radians(x)), dy + ry * math.sin(math.radians(x))) for x in range(a, b + 1, 4)]
    band = h * .24
    # Horns: the near one (left) is larger, the far one is foreshortened. The head is turned to the right.
    for s, k in ((-1, 1), (1, .72)):
        b = (s * rx * .9, -h * .52)
        out = [(b[0] + s * k * rx * (.95 * math.sin(a) * .8), b[1] - k * h * 1.05 * (1 - math.cos(a)) + h * .16 * (1 - a / 1.5)) for a in [i * .15 for i in range(11)]]
        n = len(out) - 1; inn = [(x - s * k * rx * .30 * (1 - q / n) * (.35 + .65 * q / n), y - h * .34 * k * (1 - q / n)) for q, (x, y) in enumerate(out)]
        line(out, '#ffe08a'); line(inn, '#ffe08a')
    line(arc(0, 180)); line(arc(0, 180, -band, .97)); line([(-rx, 0), (-rx * .97, -band)]); line([(rx, 0), (rx * .97, -band)])
    line([(-rx * .97 * math.cos(a), -band - (h - band) * math.sin(a) ** .8) for a in [i * math.pi / 30 for i in range(31)]])
    line(arc(180, 360), '#8fd0ff', 1)  # the hidden back of the opening
    f = .34 * rx
    for off in (-.13 * rx, .13 * rx): line([(f + off, ry * .92), (f + off, -band + ry * .9), ((f + off) * .75, -h * .72), ((f + off) * .3, -h * .99)], '#ffffff', 1)
    x, y, w = c['crop']; return big.crop(((x + AT[0]) * F, (y + AT[1] - 40) * F, (x + w + AT[0]) * F, (y + AT[1] - 40 + w) * F))

W = 420; sheet = Image.new('RGB', (150 + 3 * (W + 16), 96 + len(PILOT['characters']) * (W + 16)), '#171127'); d = ImageDraw.Draw(sheet)
for i, (a, b, col) in enumerate((('Original portrait', 'approved, unchanged', '#cdd3df'), ('Overlay: REJECTED', 'inventory picture moved and resized', '#ff8f8f'), ('Fit plan: PAINTING STILL TO BE MADE', 'white = helmet, yellow = area to repaint', '#ffe08a'))):
    d.text((150 + i * (W + 16), 18), a, font=font(19, True), fill=col); d.text((150 + i * (W + 16), 48), b, font=font(16), fill='#cdd3df')
for r, c in enumerate(PILOT['characters']):
    pid = c['portrait']; p = portrait(pid); x, y, w = c['crop']; box = (x + AT[0], y + AT[1] - 40, x + w + AT[0], y + AT[1] - 40 + w); top = 88 + r * (W + 16)
    def tile(im, k):
        b = Image.new('RGBA', im.size, BG); b.alpha_composite(im); sheet.paste(b.crop(box).resize((W, W), Image.LANCZOS).convert('RGB'), (150 + k * (W + 16), top))
    tile(p, 0); o = old[pid]; s = round(o['width'] * 7.68); it = item.resize((s, s), Image.LANCZOS).rotate(-o['rotate'], Image.BICUBIC, center=(o['x'] * s / 100, o['y'] * s / 100))
    q = p.copy(); L = Image.new('RGBA', q.size); L.paste(it, (round(o['left'] * 7.68 - o['x'] * s / 100) + AT[0], round(o['top'] * 7.68 - o['y'] * s / 100) + AT[1])); q.alpha_composite(L); tile(q, 1)
    g = plan(c); sheet.paste(g.resize((W, W), Image.LANCZOS).convert('RGB'), (150 + 2 * (W + 16), top)); g.convert('RGB').resize((1024, 1024), Image.LANCZOS).save(os.path.join(K, f'inputs/{pid}-fit-plan.jpg'), quality=86)
    d.text((14, top + 180), c['kind'], font=font(17, True), fill='#ffe08a'); d.text((14, top + 206), c['name'], font=font(16), fill='white')
    on_key(p).save(os.path.join(K, f'inputs/{pid}-canvas.png'), optimize=True)
b = Image.new('RGBA', (768, 768), 'white'); b.alpha_composite(item.resize((768, 768), Image.LANCZOS)); b.convert('RGB').save(os.path.join(K, 'inputs/helmet-design.png'), optimize=True)
sheet.save(os.path.join(K, 'comparison.jpg'), quality=88); print(sheet.size)
