"""Packs the genuine artwork for a person or another reviewer: every painting in full size, sorted by approved and waiting, with boards, lists and checksums.
Usage: python scripts/premium/artwork-zip.py <folder with the delivered PNG files> <output folder> <date>
Stops if a delivered picture is not exactly the one that the importer checked."""
import hashlib, json, os, shutil, sys, zipfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); W = os.path.join(ROOT, 'art-production'); M = os.path.join(ROOT, 'docs/art-marathon')
src, out, date = sys.argv[1:4]; name = f'dungeon-404-genuine-artwork-{date}'; D = os.path.join(out, name); shutil.rmtree(D, ignore_errors=True)
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest(); load = lambda f: json.load(open(os.path.join(W, f)))
status, jobs, inv = load('status.json'), {j['name']: j for j in load('queue.json')['jobs']}, load('inventory.json')
def put(p, *to): d = os.path.join(D, *to); os.makedirs(os.path.dirname(d), exist_ok=True); shutil.copyfile(p, d)
n = {}
for q, e in status.items():
    p = os.path.join(src, q + '.png'); j = jobs[q]; st = 'approved' if e['status'] in ('approved', 'integrated') else 'waiting'
    if sha(p) != e['source']: sys.exit(f'{q}: this is not the picture that the importer checked')
    g = ('1-fitted-paintings', st) if j['type'] == 'equipped' else ('3-seasons-hidden', j['season']) if j.get('season') else ('4-wide-backgrounds',); put(p, *g, q + '.png'); n[g[0]] = n.get(g[0], 0) + 1
for r in inv['rows']:
    if r['group'] in ('Collectible repaints',) and r['files']: put(os.path.join(W, 'proposals', r['files'][0]['file']), '2-collectible-repaints', 'approved' if r['state'] == 'approved' else 'waiting', r['files'][0]['file']); n['2-collectible-repaints'] = n.get('2-collectible-repaints', 0) + 1
for a, b in (('batches', 'fitted'), ('corrections', 'corrections'), ('seasons', 'seasons'), ('combined', 'worn-together')):
    for f in sorted(os.listdir(os.path.join(M, a))):
        if f.endswith('.jpg'): put(os.path.join(M, a, f), 'boards', b, f)
for f in ('items-six-rebuilt', 'items-three-everyday', 'items-priority-last-five', 'items-improve-first', 'backgrounds-wide'): put(os.path.join(M, 'boards', f + '.jpg'), 'boards', 'collectibles' if f.startswith('items') else 'backgrounds', f + '.jpg')
for f in ('docs/art-marathon/REPORT.md', 'docs/art-marathon/ACCEPTANCE.md', 'docs/art-marathon/PERFORMANCE.md', 'docs/art-marathon/INTEGRATION_PLAN.md', 'docs/art-production/INVENTORY.md', 'docs/art-production/VALIDATION_REPORT.md'): put(os.path.join(ROOT, f), 'documents', os.path.basename(f))
c = inv['counts']; F = c['Fitted paintings']; R = c['Collectible repaints']
open(os.path.join(D, 'START_HERE.md'), 'w').write(f"""# Dungeon 404: genuine artwork, {date}

Every picture here is newly painted. Nothing here is in the game, and nothing was deployed or merged.

| Folder | Pictures | Approved by Kyle | Waiting for Kyle |
|---|---:|---:|---:|
| 1-fitted-paintings: hats and capes painted for one character each | {n['1-fitted-paintings']} | {F['approved']} | {F['pending']} |
| 2-collectible-repaints | {n['2-collectible-repaints']} | {R['approved']} | {R['pending']} |
| 3-seasons-hidden: six items and one wide scene for each season, not switched on | {n['3-seasons-hidden']} | {c['Seasonal artwork']['approved']} | {c['Seasonal artwork']['pending']} |
| 4-wide-backgrounds: optional, the game cannot show them yet | {n['4-wide-backgrounds']} | {c['Wide backgrounds (optional)']['approved']} | {c['Wide backgrounds (optional)']['pending']} |

**All of these designs are approved by Kyle, as pictures only.** The two last corrections, before and after: `boards/corrections/final-two.jpg`. The boards for batches 0 and 4 show these two as they were before the correction.

**Then look at the folder `boards`.** It shows each new picture beside today's or beside its design, and in `boards/worn-together` several pieces on one character.

An approval is about the picture only. It allows no step into the game, no merge and no deployment.

Not in this package, because they are not new paintings: 17 items moved closer, 2 portraits without a haze, 5 lighter auras, the showcases and the concept boards. They are in the review package.

`SHA256SUMS` holds the checksum of every file. Folders 1, 3 and 4 hold exactly the files that the importer checked; their checksums are also in `documents/VALIDATION_REPORT.md`.
""")
files = sorted(os.path.relpath(os.path.join(d, f), D) for d, _, L in os.walk(D) for f in L); open(os.path.join(D, 'SHA256SUMS'), 'w').write(''.join(f'{sha(os.path.join(D, f))}  {f}\n' for f in files)); z = os.path.join(out, name + '.zip')
with zipfile.ZipFile(z, 'w', zipfile.ZIP_STORED) as Z: [Z.write(os.path.join(D, f), f'{name}/{f}') for f in files + ['SHA256SUMS']]
open(z + '.sha256', 'w').write(f'{sha(z)}  {name}.zip\n'); print(n, len(files) + 1, 'files', os.path.getsize(z) // 1048576, 'MB', sha(z))
