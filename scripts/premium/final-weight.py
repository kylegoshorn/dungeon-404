"""Exact size of every approved picture, today and as proposed: file, small copy, unpacked in memory. It reads a preview copy (preview-copy.py --with-waiting) and changes nothing.
Usage: python scripts/premium/final-weight.py <preview copy> <out.json>   The table for the documents goes to the screen, every single picture into the JSON file."""
import glob, json, os, sys
from PIL import Image
ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); C = os.path.realpath(sys.argv[1]); L = json.load(open(C + '/PREVIEW_COPY.json'))['pictures']
def one(f): return None if not os.path.isfile(f) else dict(bytes=os.path.getsize(f), px=Image.open(f).size)
def mem(x): return x['px'][0] * x['px'][1] * 4 if x else 0
rows = []
for r in L:
    if r['group'] == 'B':
        p, i = r['id'].split('__'); d = f'{C}/public/art/equipped/{p}'; parts = {n: dict(large=one(f'{d}/{n}.webp'), small=one(f'{d}/t/{n}.webp')) for n in (i, i + '-back') if os.path.isfile(f'{d}/{n}.webp')}; body = 'cape' not in i
        rows.append(dict(group='B', id=r['id'], waiting=bool(r.get('waiting')), parts=parts, usesBody=body))
    else: a, b = f"{ROOT}/public/art/crawl/{r['id']}.webp", f"{C}/public/art/crawl/{r['id']}.webp"; t = lambda q: q.replace('/crawl/', '/crawl/t/'); rows.append(dict(group=r['group'], id=r['id'], before=one(a), after=one(b), smallBefore=one(t(a)), smallAfter=one(t(b))))
bodies = {os.path.basename(d): dict(large=one(d + '/body.webp'), small=one(d + '/t/body.webp')) for d in glob.glob(C + '/public/art/equipped/*') if os.path.isfile(d + '/body.webp')}
kb = lambda n: f'{n / 1024:,.0f} KB'; S = lambda f: sum(f); out = dict(pictures=rows, bodies=bodies)
def total(root, sub=''): fs = [f for f in glob.glob(f'{root}/public/art{sub}/**/*.webp', recursive=True)]; return len(fs), sum(map(os.path.getsize, fs))
out['folder'] = dict(today=total(ROOT), proposed=total(C)); print('Whole picture folder: today %d files, %.2f MB; with groups A, B and C %d files, %.2f MB' % (out['folder']['today'][0], out['folder']['today'][1] / 2**20, out['folder']['proposed'][0], out['folder']['proposed'][1] / 2**20))
for g, name in (('A', 'collectibles'), ('C', 'portraits and auras')):
    R = [r for r in rows if r['group'] == g]; q = lambda k: S(r[k]['bytes'] for r in R if r[k])
    print(f"{g} {name}: {len(R)} pictures; large {kb(q('before'))} -> {kb(q('after'))}; small copies {sum(bool(r['smallBefore']) for r in R)} -> {sum(bool(r['smallAfter']) for r in R)}, {kb(q('smallBefore'))} -> {kb(q('smallAfter'))}; largest {max((r['after']['bytes'], r['id']) for r in R)}; unpacked {S(mem(r['before']) for r in R) / 2**20:.1f} -> {S(mem(r['after']) for r in R) / 2**20:.1f} MB")
    for r in sorted(R, key=lambda r: r['after']['bytes'] - r['before']['bytes'], reverse=True)[:3]: print('   heavier most:', r['id'], kb(r['before']['bytes']), '->', kb(r['after']['bytes']), r['before']['px'], '->', r['after']['px'])
B = [r for r in rows if r['group'] == 'B']; large = [p['large'] for r in B for p in r['parts'].values()]; small = [p['small'] for r in B for p in r['parts'].values()]
print(f"B fitted: {len(B)} pieces in {len(large)} layers, {len(bodies)} bodies; large {kb(S(x['bytes'] for x in large) + S(b['large']['bytes'] for b in bodies.values()))}, small copies {kb(S(x['bytes'] for x in small if x) + S(b['small']['bytes'] for b in bodies.values() if b['small']))}; largest layer {max(x['bytes'] for x in large) / 1024:.0f} KB, largest body {max(b['large']['bytes'] for b in bodies.values()) / 1024:.0f} KB")
for r in B:   # what one student downloads and holds for one piece
    p = r['id'].split('__')[0]; r['bytes'] = S(x['large']['bytes'] for x in r['parts'].values()) + (bodies[p]['large']['bytes'] if r['usesBody'] else 0); r['memory'] = S(mem(x['large']) for x in r['parts'].values()) + (mem(bodies[p]['large']) if r['usesBody'] else 0); r['portraitReplaced'] = one(f'{C}/public/art/crawl/{p}.webp')['bytes'] if r['usesBody'] else 0
hats, capes = [r for r in B if r['usesBody']], [r for r in B if not r['usesBody']]
for n, R in (('hat', hats), ('cape', capes)): print(f"   one {n}: {min(r['bytes'] for r in R) / 1024:.0f}-{max(r['bytes'] for r in R) / 1024:.0f} KB (instead of a portrait of {min(r['portraitReplaced'] for r in R) / 1024:.0f}-{max(r['portraitReplaced'] for r in R) / 1024:.0f} KB), unpacked {min(r['memory'] for r in R) / 2**20:.1f}-{max(r['memory'] for r in R) / 2**20:.1f} MB, layers {sorted({len(r['parts']) for r in R})}")
staged = {k: [f for n in glob.glob(ROOT + '/art-production/staging/' + pat) for f in glob.glob(n + '/**/*.webp', recursive=True)] for k, pat in (('D wide backgrounds', 'bg-*-wide'), ('E seasonal', 'season-*'))}
for k, f in staged.items(): print(f'{k}, not in the copy: {len(f)} files, {kb(sum(map(os.path.getsize, f)))}'); out[k] = [len(f), sum(map(os.path.getsize, f))]
json.dump(out, open(sys.argv[2], 'w'), indent=1)
