"""Overview boards from the screenshots of scripts/qa/student-looks-browser.mjs. Usage: python scripts/premium/student-pages-board.py <folder with the screenshots> <output folder> [girl]
With "girl": one board with the pages of the six human girls (QA_SET=girl)."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
D, O = sys.argv[1:3]; os.makedirs(O, exist_ok=True); F = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', n); R = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']
def board(name, title, cells, cols, w):
    im = [(Image.open(f'{D}/{f}.jpg').convert('RGB'), c) for f, c in cells]; im = [(i.resize((w, round(i.height * w / i.width)), Image.LANCZOS), c) for i, c in im]; rows = [im[k:k + cols] for k in range(0, len(im), cols)]; hs = [max(i.height for i, _ in r) + 52 for r in rows]
    o = Image.new('RGB', (30 + cols * (w + 30), 130 + sum(hs)), (15, 11, 28)); d = ImageDraw.Draw(o); d.text((30, 22), title, font=F(32), fill=(239, 234, 255)); d.text((30, 70), 'The real student page with fictional students, in an isolated preview. Emulated iPad in Chromium, not a physical iPad.', font=F(18), fill=(190, 182, 214)); y = 115
    for r, h in zip(rows, hs):
        for k, (i, c) in enumerate(r): x = 30 + k * (w + 30); o.paste(i, (x, y)); d.text((x, y + i.height + 10), c, font=F(21), fill=(239, 234, 255))
        y += h
    o.save(f'{O}/{name}.jpg', quality=84); print(name, o.size, os.path.getsize(f'{O}/{name}.jpg') // 1024, 'KB')
if sys.argv[3:] == ['girl']:
    W = ('Top Hat, Cape of the Overachiever', 'Thinking Cap, Cape of Unnecessary Flourish', 'Pirate Hat, Cape of the Overachiever', 'Crown, Cape of Unnecessary Flourish', 'Propeller Crown, the scarf is a badge', 'Wizard Hat, Cape of Unnecessary Flourish')
    for o, said, w in (('landscape', 'sideways', 900), ('portrait', 'upright', 620)): board('human-girl-' + o, f'The human girl on My Crawler, iPad {said}', [(f'1-my-crawler-{r}-{o}', c) for r, c in zip(R, W)], 3, w)
    sys.exit()
v = lambda o: [(f'1-my-crawler-{r}-{o}', r.capitalize()) for r in R]
board('my-crawler-portrait', 'My Crawler, one student for each rarity, iPad upright', v('portrait'), 3, 700); board('my-crawler-landscape', 'My Crawler, one student for each rarity, iPad sideways', v('landscape'), 2, 1000)
board('inventory-portrait', 'Inventory and equipment, one student for each rarity, iPad upright', [(f'2-inventory-{r}-portrait', r.capitalize()) for r in R], 3, 700); board('inventory-landscape', 'Inventory and equipment, one student for each rarity, iPad sideways', [(f'2-inventory-{r}-landscape', r.capitalize()) for r in R], 2, 1000)
board('character-cards', 'The character card of the Inventory, one student for each rarity', [(f'3-card-{r}-portrait', r.capitalize()) for r in R], 3, 640); board('loot-reveal', 'Loot reveal, one box for each rarity', [(f'5-loot-reveal-{r}-portrait', r.capitalize()) for r in R], 3, 560)
board('choosing-and-collecting-portrait', 'Choosing equipment and the collection, iPad upright', [(f + '-portrait', c) for f, c in (('6-equipment-headwear', 'Choosing a hat'), ('6-equipment-changed', 'After tapping another hat and cape'), ('7-collection', 'Collection'), ('7-collection-everything', 'Everything'), ('7-collection-item', 'One item, tried on'), ('8-codex', 'Codex'))], 3, 700)
board('choosing-and-collecting-landscape', 'Choosing equipment and the collection, iPad sideways', [(f + '-landscape', c) for f, c in (('6-equipment-headwear', 'Choosing a hat'), ('6-equipment-changed', 'After tapping another hat and cape'), ('7-collection-everything', 'Everything'), ('7-collection-item', 'One item, tried on'))], 2, 1000)
board('other-pages', 'Pages without fitted artwork: the leaderboard shows names, level and XP, no portraits', [(f + '-portrait', c) for f, c in (('9-leaderboards', 'Leaderboards'), ('9-hall-of-legends', 'Hall of Legends'), ('9-student-showcase', 'Student Showcase'), ('9-home', 'Today'), ('4-loot-boxes', 'Loot boxes'))], 3, 700)
