"""One sheet for collectibles: in the game today, (an earlier proposal,) the new proposal, on a light page, and at the size of the inventory.
Usage: python scripts/premium/before-after.py "<title>" <out.jpg> [--earlier <folder>] <item id> …"""
import json, os, sys
from PIL import Image, ImageDraw
import importlib.util
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('bb', os.path.join(HERE, 'batch-board.py')); bb = importlib.util.module_from_spec(sp); sp.loader.exec_module(bb)
a = sys.argv[1:]; early = None
if '--earlier' in a: i = a.index('--earlier'); early = a[i + 1]; del a[i:i + 2]
title, out, ids = a[0], a[1], a[2:]; rows = {r['id']: r for r in json.load(open(os.path.join(bb.W, 'audit.json')))['items']}; said = json.load(open(os.path.join(bb.W, 'decisions.json'))); T = 380; cols = 4 if early else 3; per = 1 if len(ids) < 4 else 2; cw = cols * (T + 10) + 170; H = T + 70
S = Image.new('RGB', (per * cw + 20, 96 + -(-len(ids) // per) * H), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((24, 18), title, font=bb.font(30, True), fill=bb.INK); d.text((24, 58), '  ·  '.join(['Today', *(['Earlier proposal'] if early else []), 'New', 'On a light page', 'Inventory size']), font=bb.font(18), fill=bb.SOFT)
for n, i in enumerate(ids):
    x0, y0 = 20 + (n % per) * cw, 96 + (n // per) * H; new = Image.open(os.path.join(bb.W, 'proposals', i + '.webp')).convert('RGBA'); L = [(Image.open(os.path.join(bb.ROOT, 'public/art/crawl', i + '.webp')).convert('RGBA'), bb.DARK)] + ([(Image.open(os.path.join(early, i + '.webp')).convert('RGBA'), bb.DARK)] if early else []) + [(new, bb.DARK), (new, bb.LIGHT)]
    for k, (im, c) in enumerate(L): S.paste(bb.on(im.resize((T, T), Image.LANCZOS), c), (x0 + k * (T + 10), y0))
    for k, s in enumerate((128, 64)): S.paste(bb.on(new.resize((s, s), Image.LANCZOS), bb.DARK), (x0 + cols * (T + 10), y0 + k * 140))
    f = os.path.join(bb.W, 'proposals', i + '.webp'); st = {'yes': 'approved by Kyle', 'no': 'rejected'}.get(said.get(i, {}).get('choice'), 'waiting for Kyle'); d.text((x0, y0 + T + 4), rows[i]['name'], font=bb.font(19, True), fill=bb.INK); d.text((x0, y0 + T + 30), f"{rows[i]['rarity']}  ·  {st}  ·  {new.width} px, {os.path.getsize(f) / 1024:.0f} KB", font=bb.font(15), fill=bb.SOFT)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); S.save(out, quality=88, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
