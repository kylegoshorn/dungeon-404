"""The last boards of the human artwork, for looking at. Everything is put together from the prepared files in art-production/staging, in the order the game uses.
Usage: python scripts/premium/final-board.py <out folder> [hats] [set] [twelve] [boy] [girl] [capes]     (no names: all)"""
import importlib.util, os, sys
import numpy as np
from PIL import Image, ImageDraw
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(H, 'paint')]; import skin
sp = importlib.util.spec_from_file_location('bb', os.path.join(H, 'batch-board.py')); bb = importlib.util.module_from_spec(sp); sp.loader.exec_module(bb)
ROOT = os.path.dirname(os.path.dirname(H)); WORK = os.path.join(ROOT, 'art-production'); PAGE, INK, SOFT, BG, LIGHT = (30, 24, 46), bb.INK, bb.SOFT, bb.DARK, bb.LIGHT; BOY, GIRL = 'race-human-boy', 'race-human-girl'
HATS = (('item-the-thinking-cap', 'The Original\nThinking Cap', 'approved, size B'), ('item-viking-helmet-of-indoor-voice', 'Viking Helmet', 'approved'), ('item-crown-of-temporary-royalty', 'Crown of\nTemporary Royalty', 'approved'), ('item-wizard-hat-of-questionable-origin', 'Wizard Hat', 'new fit'),
        ('item-top-hat-of-corporate-formality', 'Top Hat', 'new fit'), ('item-pirate-hat-of-legal-sailing', 'Pirate Hat', 'new fit'), ('item-propeller-crown-of-ascension', 'Propeller Crown', 'new fit'))
CAPES = (('item-cape-of-the-overachiever', 'Cape of the\nOverachiever'), ('item-cape-of-unnecessary-flourish', 'Cape of\nUnnecessary\nFlourish')); FACE, NEAR, WHOLE, HIPS = (374, 150, 654, 430), (394, 136, 700, 442), (232, 150, 792, 1004), (262, 150, 762, 700)
def on(f):
    """a game file (768 or 1024 px) on the canvas"""
    im = Image.open(f).convert('RGBA'); c = Image.new('RGBA', (1024, 1024)); c.alpha_composite(im, (128, 224) if im.size[0] == 768 else (0, 0)); return c
def folder(who, item, old=False): return os.path.join(WORK, 'backups' if old else 'staging', f'{who}__{item}', '2026-12-27-approved' if old else '', 'art/equipped', who)
def dressed(who, hat=None, cape=None, tone='tan', old=False):
    """hat, cape: item ids. The way of the game: back of the cape, body, front of the cape, hat. The head under a hat is the one that is stored with the hat, or the same head in another tone."""
    c = Image.new('RGBA', (1024, 1024)); layer = lambda i, b='': c.alpha_composite(on(os.path.join(folder(who, i, old), i + b + '.webp')))
    if cape: layer(cape, '-back')
    if tone != 'tan': c.alpha_composite(on(os.path.join(WORK, 'pilots/skin-tones/files', f'{who}-{tone}{"__body" if hat else ""}.webp')))
    else: c.alpha_composite(on(os.path.join(folder(who, hat, old), 'body.webp')) if hat else on(os.path.join(ROOT, 'public/art/crawl', who + '.webp')))
    if cape: layer(cape)
    if hat: layer(hat)
    return c
def cut(im, box, w, bg=BG): return bb.on(im, bg).crop(box).resize((w, round(w * (box[3] - box[1]) / (box[2] - box[0]))), Image.LANCZOS)
def sheet(out, name, title, sub, cols, rows, left=250):
    """rows: (label, note, [pictures])"""
    W = max(p.size[0] for r in rows for p in r[2]); hs = [max(p.size[1] for p in r[2]) for r in rows]; S = Image.new('RGB', (34 + left + len(cols) * (W + 10), 152 + sum(h + 12 for h in hs)), PAGE); d = ImageDraw.Draw(S); d.text((24, 18), title, font=bb.font(34, True), fill=INK); d.text((24, 64), sub, font=bb.font(20), fill=SOFT)
    for i, c in enumerate(cols): d.text((24 + left + i * (W + 10) + (W - d.textlength(c, font=bb.font(21, True))) / 2, 110), c, font=bb.font(21, True), fill=INK)
    y = 146
    for (label, note, pics), h in zip(rows, hs):
        d.multiline_text((24, y + 14), label, font=bb.font(22, True), fill=INK, spacing=6); d.multiline_text((24, y + 28 + 30 * (label.count('\n') + 1)), note, font=bb.font(17), fill=SOFT, spacing=5)
        for i, p in enumerate(pics): S.paste(p, (24 + left + i * (W + 10), y))
        y += h + 12
    f = os.path.join(out, name + '.jpg'); S.save(f, quality=88, optimize=True); print(f, S.size, os.path.getsize(f) // 1024, 'KB')
def main(out, *only):
    os.makedirs(out, exist_ok=True); go = lambda n: not only or n in only; new = [h for h in HATS if h[2] == 'new fit']; tones = skin.TONES; names = [skin.LABEL[t] + (' (today)' if t == 'tan' else '') for t in tones]
    if go('hats'):
        rows = []
        for i, n, _ in new: a, b = dressed(BOY, i, old=True), dressed(BOY, i); rows.append((n, '', [cut(a, NEAR, 400), cut(b, NEAR, 400), cut(b, NEAR, 400, LIGHT)]))
        sheet(out, 'four-hats-close-up', 'Human boy: the four remaining hats', 'Left: the version approved before. Middle and right: fitted to the approved headwear-ready head, dark and light page.', ['Before', 'New', 'New, light page'], rows)
        sheet(out, 'four-hats-whole', 'Human boy: the four remaining hats, whole character', 'Face, clothes, pose and proportions are the original painting.', [n for _, n, _ in new], [('Before', '', [cut(dressed(BOY, i, old=True), WHOLE, 330) for i, _, _ in new]), ('New', '', [cut(dressed(BOY, i), WHOLE, 330) for i, _, _ in new])], 110)
    if go('set'):
        sheet(out, 'human-set', 'All fitted headwear of the human characters', 'Seven hats for the boy, one for the girl. The same head under every hat.', [n.replace('\n', ' ').replace('The Original ', '').replace(' of Temporary Royalty', '') for _, n, _ in HATS] + ['Girl: Viking Helmet'],
              [('On dark', '', [cut(dressed(BOY, i), FACE, 300) for i, _, _ in HATS] + [cut(dressed(GIRL, HATS[1][0]), FACE, 300)]), ('On light', '', [cut(dressed(BOY, i), FACE, 300, LIGHT) for i, _, _ in HATS] + [cut(dressed(GIRL, HATS[1][0]), FACE, 300, LIGHT)])], 120)
    if go('twelve'):
        sheet(out, 'twelve-appearances', 'The twelve human appearances', 'Approved by Kyle on December 27, 2026. Tan is the artwork of today, unchanged. Not in the game.', names, [(n, '', [cut(dressed(w, tone=t), (322, 206, 702, 1004), 300) for t in tones]) for w, n in ((BOY, 'Boy'), (GIRL, 'Girl'))], 90)
        sheet(out, 'twelve-appearances-close-up', 'The twelve human appearances, close-up', 'Same painting, same expression, same light. Only skin changes.', names, [(n, '', [cut(dressed(w, tone=t), (420, 240, 652, 472), 300) for t in tones]) for w, n in ((BOY, 'Boy'), (GIRL, 'Girl'))], 90)
    if go('boy'):
        sheet(out, 'equipment-six-tones-boy', 'Human boy: every hat and cape on all six skin tones', 'Each hat and each cape is one prepared file, used six times. No painting for a single tone.', names, [(n, s, [cut(dressed(BOY, i, tone=t), FACE, 270) for t in tones]) for i, n, s in HATS] + [(n, 'approved' + ('' if k else ',\nwith his own cap'), [cut(dressed(BOY, HATS[2][0] if k else None, i, t), HIPS, 270) for t in tones]) for k, (i, n) in enumerate(CAPES)])
    if go('girl'):
        sheet(out, 'equipment-six-tones-girl', 'Human girl: her fitted equipment on all six skin tones', 'The Viking Helmet is the only fitted piece painted for her. Every other piece appears as the round badge.', names, [('No equipment', '', [cut(dressed(GIRL, tone=t), FACE, 270) for t in tones]), ('Viking Helmet', 'approved', [cut(dressed(GIRL, HATS[1][0], tone=t), FACE, 270) for t in tones]), ('Viking Helmet,\nlight page', 'approved', [cut(dressed(GIRL, HATS[1][0], tone=t), FACE, 270, LIGHT) for t in tones])])
    if go('capes'):
        who = (('race-human-boy', 'Human', (300, 560, 420, 680)), ('race-robot-boy', 'Robot', None), ('race-raccoonfolk-boy', 'Raccoonfolk', None), ('race-slime-boy', 'Slime', None)); rows = []
        for p, n, _ in who:
            pics = []
            for i, _ in CAPES:
                a, b = dressed(p, cape=i, old=True), dressed(p, cape=i); f = Image.new('RGBA', (1024, 1024), 'white'); g = f.copy(); f.alpha_composite(a); g.alpha_composite(b); e = np.abs(np.asarray(f, float) - np.asarray(g, float)).sum(2); s = np.asarray(Image.fromarray((e > 60).astype('uint8') * 255).resize((128, 128), Image.BOX), float)
                k = np.array([[s[y:y + 13, x:x + 13].sum() for x in range(115)] for y in range(115)]); y, x = np.unravel_index(k.argmax(), k.shape); box = (x * 8, y * 8, x * 8 + 104, y * 8 + 104); pics += [cut(a, box, 330, (255, 255, 255)), cut(b, box, 330, (255, 255, 255))]
            rows.append((n, 'about 3 times\nenlarged', pics))
        sheet(out, 'cape-hairline', 'The thin line between cape and body, on a white page', 'The place with the clearest line of each cape. The cape now continues 4 pixels behind the body; its visible part is the same file as before.', ['Overachiever, before', 'corrected', 'Flourish, before', 'corrected'], rows, 190)
if __name__ == '__main__': main(*sys.argv[1:])
