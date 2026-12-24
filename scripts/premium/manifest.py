"""Bring docs/art-manifest.json and docs/premium-collections/ARTWORK_MANIFEST.md up to date from sheets.json and the bundled files."""
import hashlib, json, os, re
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
R = lambda *p: os.path.join(root, *p)
sheets = json.load(open(R('scripts/premium/sheets.json'))); man = json.load(open(R('docs/art-manifest.json'))); by = {a['id']: a for a in man}
GROUP = [('item-', 'Collectible items'), ('comp-', 'Companions'), ('frame-', 'Character frames'), ('bg-', 'Collectible backgrounds'), ('chest-', 'Loot chests'), ('platform-', 'Platforms'), ('aura-', 'Auras'), ('worn-', 'Worn versions'), ('season-', 'Planned expansions (preview only)'), ('scene-', 'Unlockable backgrounds')]
rows = []
def subject(s, n):  # "7 large purple headphones with headband;" -> its text
    m = re.search(rf'(?:^|[ :\n]){n} (.+?)(?=; {n + 1} |[.;]\n|[.;] ?$|\.\nCell|, with an EMPTY|\nRow|$)', s['prompt'], re.S); return m.group(1).strip(' .;') if m else s['prompt']
def add(name, what, s):
    f = R('public/art/crawl', name + '.webp')
    if not os.path.exists(f): return
    im = Image.open(f); g = next(v for k, v in GROUP if name.startswith(k)); old = by.get(name)
    e = dict(id=name, group=old['group'] if old else g, name=old['name'] if old else re.sub(r'^\w+-', '', name).replace('-', ' ').capitalize(), path=f'/art/crawl/{name}.webp', status='bundled', size=list(im.size), target=list(im.size),
             format='WebP, ' + ('transparent (RGBA)' if im.mode == 'RGBA' else 'opaque (RGB)'), usage=old['usage'] if old else f'{g}.',
             prompt=f'Original family-friendly game art in the shared premium painterly 3D fantasy style: {what}. Full wording: docs/premium-collections/PROMPTS.md, {s["file"]}.',
             negative='The prompt excludes text, logos and unrelated people. No copyrighted characters, franchises or real brands were named or referenced.')
    if old: old.clear(); old.update(e)
    else: man.append(e); by[name] = e
    rows.append((name, e['name'], e['group'], f'{im.width}×{im.height}', os.path.getsize(f), s['file'], hashlib.sha256(open(f, 'rb').read()).hexdigest()[:16]))
for s in sheets:
    for n, name in enumerate(s['ids'], 1):
        if name != '-': add(name, subject(s, n) if len(s['ids']) > 1 else s['subject'], s)
for w, base in (('worn-item-astronaut-helmet-of-deep-space', 'the astronaut helmet with a see-through visor'), ('worn-item-flaming-helmet-of-enthusiasm', 'the winged flame helmet with an open face')): add(w, base, sheets[0])
json.dump(man, open(R('docs/art-manifest.json'), 'w'), indent=2, ensure_ascii=False); open(R('docs/art-manifest.json'), 'a').write('\n')
rows.sort(key=lambda r: (r[2], r[0]))
with open(R('docs/premium-collections/ARTWORK_MANIFEST.md'), 'w') as f:
    f.write(f'# Artwork manifest\n\n{len(rows)} painted files added in this sprint, {sum(r[4] for r in rows) // 1024} KB in total. Written by `scripts/premium/manifest.py`.\nEvery file is `public/art/crawl/<id>.webp`. The sheet names refer to PROMPTS.md. SHA-256 shows the first 16 characters.\n\n| Id | Name | Group | Size | KB | Sheet | SHA-256 |\n|---|---|---|---|---:|---|---|\n')
    f.writelines(f'| `{a}` | {b} | {c} | {d} | {e / 1024:.0f} | {s} | `{h}` |\n' for a, b, c, d, e, s, h in rows)
print(len(rows), 'files listed')
