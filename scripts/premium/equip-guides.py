"""Build dungeon-404-chatgpt-art-production-kit.zip: everything needed to make the paintings, one folder per picture.

  python3 scripts/premium/equip-guides.py [output folder]        (default: art-production/kit)

A guide is a construction drawing that shows where a painting must sit. It is NOT artwork and never goes into the app.
"""
import hashlib, json, math, os, shutil, sys, zipfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from equip_common import ART, AT, KEY, PILOT, ROOT, SIZE, SPEC, on_key, owner, portrait, repaint, zone
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, 'art-production/kit'); DOC = os.path.join(ROOT, 'docs/art-production'); BG = '#2b2540'
QUEUE = json.load(open(os.path.join(ROOT, 'art-production/queue.json')))['jobs']; VIKING = PILOT['item']
def font(s, b=False):
    try: return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if b else ''}.ttf", s)
    except OSError: return ImageFont.load_default(s)

def yellow(pid, z):
    """On flat blue, the area z in clear yellow: solid beside the character, a light tint on it, so that it reads as yellow everywhere."""
    im = portrait(pid); a = np.asarray(on_key(im), float); own = np.asarray(im, float)[..., 3] / 255; m = (z * (1 - .65 * own))[..., None]
    return Image.fromarray((a * (1 - m) + np.array([255, 214, 60]) * m).astype('uint8'))
def plan(c, close=True):
    F = 3; im = portrait(c['portrait']); base = Image.new('RGBA', im.size, BG); base.alpha_composite(im)
    z = Image.fromarray((zone(c['portrait']) * 88).astype('uint8')); base.paste(Image.new('RGBA', im.size, '#ffcf6b'), (0, 0), z)
    if not close: base = yellow(c['portrait'], zone(c['portrait'])).convert('RGBA')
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
    if not close: return big.convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
    x, y, w = c['crop']; return big.crop(((x + AT[0]) * F, (y + AT[1] - 40) * F, (x + w + AT[0]) * F, (y + AT[1] - 40 + w) * F))

def design(item):
    b = Image.new('RGBA', (1024, 1024), 'white'); b.alpha_composite(Image.open(os.path.join(ART, item + '.webp')).convert('RGBA').resize((1024, 1024), Image.LANCZOS)); return b.convert('RGB')
def mask(pid, slot): return Image.fromarray(((repaint(pid, slot) > .5) * 255).astype('uint8'))
def marked(pid, slot):
    """The character with the repaint area in yellow."""
    return yellow(pid, repaint(pid, slot))
def view(pid): x, y, w = SPEC[owner(pid)]['crop']; return (x + AT[0], y + AT[1] - 40, x + w + AT[0], y + AT[1] - 40 + w)
def on(im, bg=BG): b = Image.new('RGBA', im.size, bg); b.alpha_composite(im); return b.convert('RGB')
def template(pid, slot):
    """Before and after, side by side. The right half stays empty until a real painting exists."""
    W = 760; s = Image.new('RGB', (2 * W + 60, W + 110), '#171127'); d = ImageDraw.Draw(s); im = on(portrait(pid))
    s.paste((im.crop(view(pid)) if slot == 'headwear' else im).resize((W, W), Image.LANCZOS), (20, 90)); d.rectangle((W + 40, 90, 2 * W + 39, W + 89), outline='#ffe08a', width=3)
    for x, a in ((20, 'BEFORE: approved portrait'), (W + 40, 'AFTER: painting not made yet')): d.text((x, 34), a, font=font(28, True), fill='white')
    d.multiline_text((W + 40 + W // 2, 90 + W // 2), 'The importer fills this in\nautomatically (look.jpg)', font=font(26), fill='#cdd3df', anchor='mm', align='center'); return s
def overview():
    W = 420; cs = PILOT['characters'][:4]; s = Image.new('RGB', (150 + 3 * (W + 16), 96 + len(cs) * (W + 16)), '#171127'); d = ImageDraw.Draw(s)
    for i, (a, b, col) in enumerate((('Original portrait', 'approved, unchanged', '#cdd3df'), ('Area that may be repainted', 'yellow; everything else stays', '#ffd63c'), ('Guide: PAINTING NOT MADE YET', 'white lines: where the helmet sits', '#ffe08a'))):
        d.text((150 + i * (W + 16), 18), a, font=font(19, True), fill=col); d.text((150 + i * (W + 16), 48), b, font=font(16), fill='#cdd3df')
    for r, c in enumerate(cs):
        pid = c['portrait']; top = 88 + r * (W + 16)
        for k, im in enumerate((on(portrait(pid)).crop(view(pid)), marked(pid, 'headwear').crop(view(pid)), plan(c).convert('RGB'))): s.paste(im.resize((W, W), Image.LANCZOS), (150 + k * (W + 16), top))
        d.text((14, top + 180), c['kind'], font=font(17, True), fill='#ffe08a'); d.text((14, top + 206), c['name'], font=font(16), fill='white')
    return s
def folder(j): return f"{j['batch'].replace(':', '').replace(',', '')}/{j['name']}"
def write(path, text): os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'w').write(text)

START = open(os.path.join(DOC, 'KIT-START-HERE.md')).read()
def build():
    if os.path.isdir(OUT):
        if os.listdir(OUT) and not os.path.exists(os.path.join(OUT, 'START-HERE.md')): sys.exit(f'{OUT} holds other files. Choose an empty folder.')
        shutil.rmtree(OUT)
    os.makedirs(OUT); write(os.path.join(OUT, 'START-HERE.md'), START); manifest = []; done = {}
    def once(key, make):
        if key not in done: done[key] = make()
        return done[key]
    for j in QUEUE:
        row = {k: j.get(k) for k in ('name', 'type', 'priority', 'batch', 'item', 'itemName', 'rarity', 'portrait', 'slot', 'season', 'file', 'width', 'height', 'destination', 'restrictions', 'criteria', 'ready', 'note') if j.get(k) is not None}
        row['background'] = 'opaque' if j.get('kind') == 'background' else 'transparent, or flat blue 0, 60, 255'; manifest.append(row)
        if not j['ready']: continue
        d = os.path.join(OUT, folder(j)); os.makedirs(d); row['folder'] = folder(j); row['attach'] = [r for r in j['references'] if r[0].isdigit()]
        write(os.path.join(d, 'prompt.txt'), j['prompt'] + '\n'); write(os.path.join(d, 'spec.json'), json.dumps(row, indent=2) + '\n')
        if j['type'] == 'equipped':
            p, s = j['portrait'], j['slot']; c = SPEC[p]
            once(('c', p), lambda: on_key(portrait(p))).save(os.path.join(d, '1-character.png')); once(('d', j['item']), lambda: design(j['item'])).save(os.path.join(d, '2-item.jpg'), quality=95)
            g = once(('g', p), lambda: plan(c, False)) if j['item'] == VIKING else once(('m', p, s), lambda: marked(p, s)); g.save(os.path.join(d, '3-area.jpg'), quality=90)
            m = once(('k', p, s), lambda: mask(p, s)); m.save(os.path.join(d, 'mask.png'))
            if j['priority'] == 1:
                a = on_key(portrait(p)).convert('RGBA'); a.putalpha(m.point(lambda v: 255 - v)); a.save(os.path.join(d, 'mask-transparent.png')); marked(p, s).save(os.path.join(d, 'area-without-lines.jpg'), quality=90); plan(c).convert('RGB').save(os.path.join(d, 'guide-close-up.jpg'), quality=90)
                shutil.copyfile(os.path.join(ART, p + '.webp'), os.path.join(d, 'original-portrait.webp')); shutil.copyfile(os.path.join(ART, j['item'] + '.webp'), os.path.join(d, 'original-item.webp')); template(p, s).save(os.path.join(d, 'before-after-template.png'))
        elif j.get('design'):
            im = Image.open(os.path.join(ART, j['design'] + '.webp')).convert('RGBA'); (on(im, 'white') if j['kind'] != 'background' else im.convert('RGB')).resize((1024, round(1024 * im.height / im.width)), Image.LANCZOS).save(os.path.join(d, '1-design.jpg'), quality=95)
    pics = os.path.join(OUT, 'original-portraits'); os.makedirs(pics); names = sorted(f for f in os.listdir(ART) if f.startswith(('race-', 'crawler-recruit')) and f.endswith('.webp'))
    for f in names: shutil.copyfile(os.path.join(ART, f), os.path.join(pics, f))
    write(os.path.join(OUT, 'integration-manifest.json'), json.dumps({'portraits': len(names), 'pictures': len(manifest), 'readyNow': sum(m['ready'] for m in manifest), 'canvas': {'size': 1024, 'portraitAt': list(AT), 'portraitSize': 768, 'blue': list(KEY)}, 'jobs': manifest}, indent=1) + '\n')
    for f in ('QUEUE.md', 'COMPATIBILITY.md', 'IMPORTER.md'): shutil.copyfile(os.path.join(DOC, f), os.path.join(OUT, f))
    all_files = sorted(os.path.relpath(os.path.join(r, f), OUT) for r, _, fs in os.walk(OUT) for f in fs)
    write(os.path.join(OUT, 'SHA256SUMS.txt'), ''.join(f"{hashlib.sha256(open(os.path.join(OUT, f), 'rb').read()).hexdigest()}  {f}\n" for f in all_files))
    z = os.path.join(os.path.dirname(OUT), 'dungeon-404-chatgpt-art-production-kit.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as h:
        for f in all_files + ['SHA256SUMS.txt']: i = zipfile.ZipInfo('dungeon-404-chatgpt-art-production-kit/' + f, (2026, 12, 24, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = 0o644 << 16; h.writestr(i, open(os.path.join(OUT, f), 'rb').read())
    print(f'{z}: {len(all_files) + 1} files, {os.path.getsize(z) / 1e6:.1f} MB, {len(names)} portraits')
if __name__ == '__main__':
    overview().save(os.path.join(DOC, 'pilot-overview.jpg'), quality=88); build()
