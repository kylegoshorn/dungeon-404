"""Boards for the skin tone proposal and the three Thinking Cap sizes, for looking at. Everything is put together from separate layers, in the order the game uses.
Usage: python scripts/premium/skin-board.py <out folder>"""
import importlib.util, os, sys
import numpy as np
from PIL import Image, ImageDraw
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, 'paint')); import skin, equipment_layers as eq
sp = importlib.util.spec_from_file_location('bb', os.path.join(H, 'batch-board.py')); bb = importlib.util.module_from_spec(sp); sp.loader.exec_module(bb)
OUT, INK, SOFT, BG, PAGE = sys.argv[1], bb.INK, bb.SOFT, bb.DARK, (30, 24, 46); BOY, GIRL = 'race-human-boy', 'race-human-girl'; FULL, FACE = (268, 214, 756, 1004), (440, 246, 632, 438)
def cut(a, box, w, bg=BG): im = bb.on(skin.picture(a), bg).crop(box); return im.resize((w, round(w * (box[3] - box[1]) / (box[2] - box[0]))), Image.LANCZOS)
def sheet(name, title, sub, rows, cols, W, left=0, foot=None):
    """rows: (label, note, box, [pictures as arrays], background)"""
    hs = [round(W * (r[2][3] - r[2][1]) / (r[2][2] - r[2][0])) for r in rows]; S = Image.new('RGB', (24 + left + len(cols) * (W + 10) + 14, 150 + sum(h + (12 if left else 46) for h in hs) + (40 if foot else 0)), PAGE); d = ImageDraw.Draw(S); d.text((24, 18), title, font=bb.font(34, True), fill=INK); d.text((24, 64), sub, font=bb.font(20), fill=SOFT)
    for i, c in enumerate(cols): d.text((24 + left + i * (W + 10) + (W - d.textlength(c, font=bb.font(24, True))) / 2, 106), c, font=bb.font(24, True), fill=INK)
    y = 146
    for (label, note, box, pics, bg), h in zip(rows, hs):
        if left:
            d.multiline_text((24, y + 14), label, font=bb.font(22, True), fill=INK, spacing=6); d.multiline_text((24, y + 26 + 30 * (label.count('\n') + 1)), note, font=bb.font(17), fill=SOFT, spacing=5)
        else: d.text((24, y), label, font=bb.font(22, True), fill=INK); d.text((40 + d.textlength(label, font=bb.font(22, True)), y + 3), note, font=bb.font(18), fill=SOFT); y += 34
        for i, p in enumerate(pics):
            if p is not None: S.paste(cut(p, box, W, bg), (24 + left + i * (W + 10), y))
        y += h + 12
    if foot: d.text((24, y + 4), foot, font=bb.font(18), fill=SOFT)
    f = os.path.join(OUT, name + '.jpg'); S.save(f, quality=88, optimize=True); print(f, S.size, os.path.getsize(f) // 1024, 'KB')
def main():
    os.makedirs(OUT, exist_ok=True); L = {w: eq.layers(w) for w in skin.AREA}; B = {(w, r): [skin.recolor(L[w][0 if r else 2], L[w][1 if r else 3], t) for t in skin.TONES] for w in skin.AREA for r in (0, 1)}; names = [skin.LABEL[t] + (' (today)' if t == skin.OWN else '') for t in skin.TONES]
    for w, n in ((BOY, 'boy'), (GIRL, 'girl')):
        sheet(f'six-tones-{n}', f'Human {n}: six skin tones', 'Same painting, same face, same light. Only skin changes. Tan is the approved original, unchanged.', [('Whole character', '', FULL, B[w, 0], BG), ('Close-up', '', FACE, B[w, 0], BG), ('On a light page', '', FACE, B[w, 0], bb.LIGHT)], names, 320)
    r = L[BOY][4]; hat = lambda n: [skin.worn(b, hat=r[n]['hat']) for b in B[BOY, 1]]; cape = lambda n, h=None: [skin.worn(b, r[n]['back'], r[n]['front'], r[h]['hat'] if h else None) for b in B[BOY, 1 if h else 0]]; V, C, T = 'item-viking-helmet-of-indoor-voice', 'item-crown-of-temporary-royalty', 'item-the-thinking-cap'; U = (396, 150, 676, 430); X = (140, 120, 1024, 1004)
    sheet('equipment-boy', 'Human boy: one equipment picture fits all six tones', 'Every hat and cape here is a single file, used six times. No painting per tone.', [('Default', 'Own cap', U, B[BOY, 0], BG), ('Headwear-ready', 'Internal head,\nunder every hat', U, B[BOY, 1], BG), ('Viking Helmet', 'Approved', U, hat(V), BG), ('Crown', 'Approved', U, hat(C), BG), ('Thinking Cap', 'Wizard hat,\noption B, not yet\napproved', U, hat(T + ' B'), BG), ('Cape of the\nOverachiever', 'With his own cap', X, cape('item-cape-of-the-overachiever'), BG), ('Cape of\nUnnecessary\nFlourish', 'With the crown', X, cape('item-cape-of-unnecessary-flourish', C), BG)], names, 270, 210)
    g = L[GIRL][4]; sheet('equipment-girl', 'Human girl: one equipment picture fits all six tones', 'The Viking Helmet is the only fitted piece painted for her so far.', [('Default', 'Own cap', U, B[GIRL, 0], BG), ('Headwear-ready', 'Internal head,\nunder every hat', U, B[GIRL, 1], BG), ('Viking Helmet', 'Approved', U, [skin.worn(b, hat=g[V]['hat']) for b in B[GIRL, 1]], BG)], names, 270, 210)
    tan = skin.TONES.index('tan'); five = [B[BOY, 0][tan]] + [skin.worn(B[BOY, 1][tan], hat=r[T + s]['hat']) for s in ('', ' A', ' B', ' C')]; near, whole = (392, 160, 652, 420), (232, 160, 792, 1004); side = lambda a: a
    sheet('thinking-cap-sizes', 'The Original Thinking Cap: three sizes', 'The brim and the hat shrink. The band around the head shrinks less, so the hat still encloses the skull.', [('Close-up', '', near, five, BG), ('On a light page', '', near, five, bb.LIGHT), ('Whole character', '', whole, five, BG)], ('Original', 'Column 5 (before)', 'A: 8% smaller', 'B: 12% smaller', 'C: 15% smaller'), 384)
    sheet('thinking-cap-tones', 'The three Thinking Cap sizes on all six skin tones', 'One hat file per size.', [('A', '8% smaller', near, hat(T + ' A'), BG), ('B', '12% smaller', near, hat(T + ' B'), BG), ('C', '15% smaller', near, hat(T + ' C'), BG)], names, 290, 130)
    how(L, B)
def how(L, B):
    b, m, o, om, r = L[BOY]; gm, go = L[GIRL][3], L[GIRL][2]
    def show(a, k): c = a.copy(); g = a[..., :3].mean(2, keepdims=True) * .8; c[..., :3] = g * (1 - k[..., None]) + (g * .35 + np.array((70, 215, 120)) * .65) * k[..., None]; return c
    h = r['item-the-thinking-cap B']; hatonly = h['hat']; sh = hatonly.copy(); sh[~h['shade']] = 0
    cells = (('1  The skin mask, boy', show(o, om), FULL), ('2  The skin mask, girl', show(go, gm), FULL), ('3  Headwear-ready head', show(b, m), (440, 246, 632, 556)), ('4  The hat file: no skin in it', hatonly, (400, 180, 640, 568)), ('5  Put together, tone Deep', skin.worn(B[BOY, 1][4], hat=hatonly), (400, 180, 640, 568)))
    S = Image.new('RGB', (5 * 394 + 34, 780), PAGE); d = ImageDraw.Draw(S); d.text((24, 18), 'How it works: one mask, six tones, equipment without skin', font=bb.font(34, True), fill=INK); d.text((24, 64), 'Green is the only area that changes. Hair, eyes, teeth, clothes and leather are outside. The shadow of a hat is a transparent shadow, so it darkens every tone.', font=bb.font(20), fill=SOFT)
    for i, (t, a, box) in enumerate(cells): x = 24 + i * 394; d.text((x, 106), t, font=bb.font(19, True), fill=INK); S.paste(cut(a, box, 384, (118, 126, 140) if i == 3 else BG).crop((0, 0, 384, 622)), (x, 138))
    f = os.path.join(OUT, 'how-it-works.jpg'); S.save(f, quality=88, optimize=True); print(f, S.size, os.path.getsize(f) // 1024, 'KB')
if __name__ == '__main__': main()
