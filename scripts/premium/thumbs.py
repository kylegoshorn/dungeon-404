"""Make the 384 px copies in public/art/crawl/t/ and the list the app reads. Run after adding or changing a painting."""
import glob, os
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
src, out = os.path.join(root, 'public/art/crawl'), os.path.join(root, 'public/art/crawl/t')
os.makedirs(out, exist_ok=True)
ids, before, after = [], 0, 0
for f in sorted(glob.glob(src + '/*.webp')):
    im = Image.open(f); name = os.path.basename(f)
    # Square paintings from 700 px, the 448 px companions, and the wide world paintings (shown as small swatches in Inventory).
    if not (im.width == im.height and im.width >= (448 if name.startswith('comp-') else 700)) and not name.startswith('world-'): continue
    high = 240 if name.startswith('world-') else 384
    im = im.convert('RGBA' if im.mode != 'RGB' else 'RGB').resize((round(high * im.width / im.height), high), Image.LANCZOS)
    im.save(os.path.join(out, name), quality=80, method=6, alpha_quality=90)
    ids.append(name[:-5]); before += os.path.getsize(f); after += os.path.getsize(os.path.join(out, name))
for old in glob.glob(out + '/*.webp'):
    if os.path.basename(old)[:-5] not in ids: os.remove(old)
with open(os.path.join(root, 'src/lib/art/thumbs.ts'), 'w') as f:
    f.write('// Written by scripts/premium/thumbs.py. Every id has a small copy (384 px; the wide worlds 240 px high) at /art/crawl/t/<id>.webp.\nexport const THUMBS: readonly string[] = [\n' + ''.join(f"  '{i}',\n" for i in ids) + ']\n')
print(f'{len(ids)} copies: {before // 1024} KB of full pictures, {after // 1024} KB of copies')
