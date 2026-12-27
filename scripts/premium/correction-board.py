"""Two corrected fitted paintings for the final yes or no: original character, the version before, the corrected version. Built from the files the game would load.
Usage: python scripts/premium/correction-board.py <out.jpg>"""
import importlib.util, json, os, sys
from PIL import Image, ImageDraw
sp = importlib.util.spec_from_file_location('bb', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'batch-board.py')); bb = importlib.util.module_from_spec(sp); sp.loader.exec_module(bb); ROOT, W = bb.ROOT, bb.W
ROWS = (('race-robot-boy', 'item-pirate-hat-of-legal-sailing', '2026-12-27-antenna-covered', 'Robot: Pirate Hat of Fully Legal Sailing', 'His antenna is whole again and stands in front of the brim', (390, 200, 660, 470), (170, 170, 1024, 1024), 'Before (not approved)'),
        ('race-slime-boy', 'item-viking-helmet-of-indoor-voice', '2026-12-26-approved', 'Slime: Viking Helmet of Indoor Voice', 'No strip of the old cap under the rim. The helmet itself is the same', (390, 250, 660, 520), (120, 96, 1016, 992), 'Before (approved Dec 26, kept as a backup)'))
def built(folder, p, item):
    im = Image.new('RGBA', (1024, 1024)); a = os.path.join(folder, 'art/equipped', p)
    for f, at in ((item + '-back', (0, 0)), ('body', (128, 224)), (item, (0, 0))):
        if os.path.exists(os.path.join(a, f + '.webp')): im.alpha_composite(Image.open(os.path.join(a, f + '.webp')).convert('RGBA'), at)
    return im
def main():
    C = 620; S = Image.new('RGB', (3 * (C + 16) + 16, 90 + 2 * (2 * (C + 14) + 100)), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((20, 18), 'Two corrected paintings, waiting for Kyle', font=bb.font(32, True), fill=bb.INK); st = json.load(open(os.path.join(W, 'status.json')))
    for r, (p, item, old, title, what, near, full, was) in enumerate(ROWS):
        y = 90 + r * (2 * (C + 14) + 100); n = f'{p}__{item}'; o = Image.new('RGBA', (1024, 1024)); o.alpha_composite(Image.open(os.path.join(ROOT, f'public/art/crawl/{p}.webp')).convert('RGBA'), (128, 224)); assert st[n]['status'] == 'validated'
        d.text((20, y), title, font=bb.font(26, True), fill=bb.INK); d.text((20, y + 34), what, font=bb.font(19), fill=bb.SOFT)
        for i, (label, im) in enumerate((('The original character', o), (was, built(os.path.join(W, 'backups', n, old), p, item)), ('Corrected', built(os.path.join(W, 'staging', n), p, item)))):
            x = 16 + i * (C + 16); S.paste(bb.on(im, bb.DARK).crop(near).resize((C, C), Image.LANCZOS), (x, y + 68)); S.paste(bb.on(im, bb.DARK).crop(full).resize((C, C), Image.LANCZOS), (x, y + 68 + C + 10)); d.rectangle((x, y + 68, x + 24 + d.textlength(label, font=bb.font(18, True)), y + 98), fill=(30, 24, 46)); d.text((x + 10, y + 72), label, font=bb.font(18, True), fill=bb.INK)
    S.save(sys.argv[1], quality=88, optimize=True); print(S.size, os.path.getsize(sys.argv[1]) // 1024, 'KB')
if __name__ == '__main__': main()
