"""Headwear fitted to the headwear-ready heads, for looking at. Five columns: original, headwear-ready without a hat, approved painting, previous refined painting, new painting.
Built from the files the game would load. Usage: python scripts/premium/ready-board.py <pilot folder headwear-ready> <pilot folder hair-aware> <out folder>"""
import importlib.util, os, sys
from PIL import Image, ImageDraw
sp = importlib.util.spec_from_file_location('cb', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'correction-board.py')); cb = importlib.util.module_from_spec(sp); sp.loader.exec_module(cb); bb, ROOT, W, built = cb.bb, cb.ROOT, cb.W, cb.built
BOY, GIRL, V = 'race-human-boy', 'race-human-girl', 'item-viking-helmet-of-indoor-voice'
ROWS = ((BOY, V, 'Human boy: Viking Helmet of Indoor Voice', (380, 176, 660, 456)), (BOY, 'item-crown-of-temporary-royalty', 'Human boy: Crown of Temporary Royalty', (396, 206, 646, 456)), (BOY, 'item-the-thinking-cap', 'Human boy: The Original Thinking Cap', (362, 116, 702, 456)), (GIRL, V, 'Human girl: Viking Helmet of Indoor Voice', (380, 176, 660, 456)))
COLS = ('1  Original', '2  Headwear-ready, no hat', '3  Currently approved', '4  Previous refined', '5  New: fitted to column 2')
def pictures(new, old, p, item):
    o = Image.new('RGBA', (1024, 1024)); o.alpha_composite(Image.open(os.path.join(ROOT, f'public/art/crawl/{p}.webp')).convert('RGBA'), (128, 224)); n = f'{p}__{item}'; before = os.path.join(old, 'staging', n)
    return o, Image.open(os.path.join(new, 'reference', f'{p}__headwear-ready.png')).convert('RGBA'), built(os.path.join(W, 'staging', n), p, item), built(before, p, item) if os.path.isdir(before) else None, built(os.path.join(new, 'staging', n), p, item)
def board(new, old, out, title, box_of, C, H):
    S = Image.new('RGB', (5 * (C + 12) + 20, 104 + len(ROWS) * (H + 62)), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((20, 16), title, font=bb.font(32, True), fill=bb.INK); d.text((20, 58), 'Waiting for Kyle. Column 2 is an internal reference: students never see it. The approved paintings are unchanged and backed up.', font=bb.font(20), fill=bb.SOFT)
    for r, (p, item, name, near) in enumerate(ROWS):
        y = 104 + r * (H + 62); d.text((20, y + 4), name, font=bb.font(25, True), fill=bb.INK)
        for i, (label, im) in enumerate(zip(COLS, pictures(new, old, p, item))):
            x = 16 + i * (C + 12); hot = i == 4; f = bb.font(20, True)
            if im: S.paste(bb.on(im, bb.DARK).crop(box_of(near)).resize((C, H), Image.LANCZOS), (x, y + 44))
            else: d.rectangle((x, y + 44, x + C, y + 44 + H), fill=(38, 32, 56)); t = 'None was made for her'; d.text((x + (C - d.textlength(t, font=bb.font(20))) / 2, y + 40 + H / 2), t, font=bb.font(20), fill=bb.SOFT)
            d.rectangle((x, y + 44, x + 24 + d.textlength(label, font=f), y + 78), fill=(120, 74, 18) if hot else (30, 24, 46)); d.text((x + 12, y + 49), label, font=f, fill=bb.INK)
            if hot: d.rectangle((x, y + 44, x + C - 1, y + 43 + H), outline=(236, 164, 62), width=3)
    S.save(out, quality=88, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
def main():
    new, old, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
    board(new, old, os.path.join(out, 'close-up.jpg'), 'Hats on a headwear-ready head: close-up', lambda near: near, 520, 520)
    board(new, old, os.path.join(out, 'full-character.jpg'), 'Hats on a headwear-ready head: whole character', lambda near: (252, 112, 772, 1008), 480, 827)
if __name__ == '__main__': main()
