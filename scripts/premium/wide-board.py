"""Board of the wide scenes: today's square background beside the new wide painting.
Usage: python scripts/premium/wide-board.py "<title>" <out.jpg> <queue name> …   (names end in -wide)"""
import json, os, sys, importlib.util
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); sp = importlib.util.spec_from_file_location('bb', os.path.join(HERE, 'batch-board.py')); bb = importlib.util.module_from_spec(sp); sp.loader.exec_module(bb)
title, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]; jobs = {j['name']: j for j in json.load(open(os.path.join(bb.W, 'queue.json')))['jobs']}; status = json.load(open(os.path.join(bb.W, 'status.json'))); T = 420; cw = T + 10 + T * 3 // 2 + 30; H = T + 72
S = Image.new('RGB', (2 * cw + 10, 96 + -(-len(names) // 2) * H), (30, 24, 46)); d = ImageDraw.Draw(S); d.text((24, 18), title, font=bb.font(30, True), fill=bb.INK); d.text((24, 58), 'Today, square  ·  New, wide', font=bb.font(18), fill=bb.SOFT)
for n, name in enumerate(names):
    j = jobs[name]; x, y = 20 + (n % 2) * cw, 96 + (n // 2) * H; f = os.path.join(bb.W, 'staging', name, 'art/crawl', name + '.webp'); new = Image.open(f).convert('RGB')
    S.paste(Image.open(os.path.join(bb.ROOT, 'public/art/crawl', j['design'] + '.webp')).convert('RGB').resize((T, T), Image.LANCZOS), (x, y)); S.paste(new.resize((T * 3 // 2, T), Image.LANCZOS), (x + T + 10, y))
    st = {'approved': 'approved by Kyle', 'validated': 'waiting for Kyle'}.get(status[name]['status'], status[name]['status']); d.text((x, y + T + 6), j['itemName'].replace(' (scene)', ''), font=bb.font(19, True), fill=bb.INK); d.text((x, y + T + 32), f'Importer: passed  ·  {new.width} x {new.height}, {os.path.getsize(f) / 1024:.0f} KB  ·  {st}', font=bb.font(15), fill=bb.SOFT)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True); S.save(out, quality=88, optimize=True); print(out, S.size, os.path.getsize(out) // 1024, 'KB')
