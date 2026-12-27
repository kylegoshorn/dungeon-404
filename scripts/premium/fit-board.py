"""The hair-aware fit, for looking at: the original character, the approved painting, the refined painting. Close-ups of the head and whole characters.
Built from the files the game would load. Usage: python scripts/premium/fit-board.py <folder with the refined staging files> <out folder>"""
import importlib.util, json, os, sys
from PIL import Image, ImageDraw
sp = importlib.util.spec_from_file_location('cb', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'correction-board.py')); cb = importlib.util.module_from_spec(sp); sp.loader.exec_module(cb); bb, ROOT, W, built = cb.bb, cb.ROOT, cb.W, cb.built
P = 'race-human-boy'
ROWS = (('item-crown-of-temporary-royalty', 'Crown of Temporary Royalty', (402, 206, 632, 436)), ('item-viking-helmet-of-indoor-voice', 'Viking Helmet of Indoor Voice', (396, 186, 646, 436)), ('item-the-thinking-cap', 'The Original Thinking Cap', (370, 116, 690, 436)))
COLS = ('Original, nothing equipped', 'Currently approved', 'Refined: hair-aware fit')
def board(new, out, title, note, box_of, C, H):
    S = Image.new('RGB', (3 * (C + 16) + 16, 104 + len(ROWS) * (H + 62)), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((20, 16), title, font=bb.font(32, True), fill=bb.INK); d.text((20, 58), note, font=bb.font(20), fill=bb.SOFT)
    o = Image.new('RGBA', (1024, 1024)); o.alpha_composite(Image.open(os.path.join(ROOT, f'public/art/crawl/{P}.webp')).convert('RGBA'), (128, 224))
    for r, (item, name, near) in enumerate(ROWS):
        y = 104 + r * (H + 62); n = f'{P}__{item}'; d.text((20, y + 4), name, font=bb.font(25, True), fill=bb.INK)
        for i, (label, im) in enumerate(zip(COLS, (o, built(os.path.join(W, 'staging', n), P, item), built(os.path.join(new, 'staging', n), P, item)))):
            x = 16 + i * (C + 16); S.paste(bb.on(im, bb.DARK).crop(box_of(near)).resize((C, H), Image.LANCZOS), (x, y + 44)); d.rectangle((x, y + 44, x + 24 + d.textlength(label, font=bb.font(20, True)), y + 78), fill=(30, 24, 46)); d.text((x + 12, y + 49), label, font=bb.font(20, True), fill=bb.INK)
    S.save(out, quality=90, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
GIRLS = (('human', 'Human: same problem, level, too wide', (400, 170, 660, 430)), ('robot', 'Robot: fits, level top', (400, 150, 680, 430)), ('raccoonfolk', 'Raccoon: fits', (350, 150, 710, 510)), ('slime', 'Slime: fits, follows her cap', (290, 116, 730, 556)))
def girls(out):
    V, C = 'item-viking-helmet-of-indoor-voice', 480; S = Image.new('RGB', (4 * (C + 16) + 16, 104 + 2 * (C + 12) + 50), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((20, 16), 'Headwear on the girls: the approved Viking helmets', font=bb.font(32, True), fill=bb.INK); d.text((20, 58), 'Nothing was repainted here. Only the human girl has the problem of the boy\'s hats.', font=bb.font(20), fill=bb.SOFT)
    for i, (who, say, near) in enumerate(GIRLS):
        p = f'race-{who}-girl'; o = Image.new('RGBA', (1024, 1024)); o.alpha_composite(Image.open(os.path.join(ROOT, f'public/art/crawl/{p}.webp')).convert('RGBA'), (128, 224)); x = 16 + i * (C + 16); d.text((x + 4, 104 + 2), say, font=bb.font(18, True), fill=bb.INK)
        for k, im in enumerate((o, built(os.path.join(W, 'staging', f'{p}__{V}'), p, V))): S.paste(bb.on(im, bb.DARK).crop(near).resize((C, C), Image.LANCZOS), (x, 134 + k * (C + 12)))
    S.save(out, quality=88, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
def main():
    new, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); say = 'Waiting for Kyle. The approved paintings are unchanged and backed up.'
    board(new, os.path.join(out, 'close-up.jpg'), 'Human boy: hats fitted to the skull, close-up of the head', say, lambda near: near, 700, 700)
    board(new, os.path.join(out, 'full-character.jpg'), 'Human boy: hats fitted to the skull, whole character', say, lambda near: (232, 112, 792, 1008), 600, 960); girls(os.path.join(out, 'girls.jpg'))
if __name__ == '__main__': main()
