"""Writes art-production/integration-plan.json: every file each step would add or replace, with SHA-256 before and after. Nothing is integrated.
Usage: python scripts/premium/integration-plan.py <preview copy made with --with-waiting>"""
import glob, hashlib, json, os, subprocess, sys
ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); C = os.path.realpath(sys.argv[1]); sha = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest() if os.path.isfile(f) else None
L = json.load(open(C + '/PREVIEW_COPY.json')); group = {r['id']: r['group'] for r in L['pictures']}; waiting = {r['id'] for r in L['pictures'] if r.get('waiting')}; status = json.load(open(ROOT + '/art-production/status.json')); files = []
a = {os.path.relpath(f, C): f for d in ('public', 'src') for f in glob.glob(f'{C}/{d}/**/*', recursive=True) if os.path.isfile(f)}; b = subprocess.run(['git', '-C', ROOT, 'ls-files', 'public', 'src'], capture_output=True, text=True).stdout.split('\n')[:-1]
gone = [f for f in b if f not in a]; assert not gone, gone; built = {'public/art-studio.css', 'public/art-studio.js'}   # written by every build, not part of a step
owner = {}   # which piece brings which file
for n, e in status.items():
    if '__item-' in n: 
        for rel in e.get('files') or []: owner.setdefault('public/art/' + (rel if isinstance(rel, str) else rel['path']), []).append(n)
for rel, f in sorted(a.items()):
    was, now = sha(os.path.join(ROOT, rel)), sha(f)
    if was == now or rel in built: continue
    i = os.path.basename(rel)[:-5]; g = 'B' if '/equipped/' in rel or rel.endswith('equipped-list.ts') else 'A' if rel.endswith('thumbs.ts') else group[i]; row = dict(group=g, path=rel, before=was, after=now, bytes=os.path.getsize(f))
    if g == 'B' and owner.get(rel): row['pieces'] = owner[rel]; row['waiting'] = set(owner[rel]) <= waiting
    files.append(row)
for g, pat in (('D', 'bg-*-wide'), ('E', 'season-*')):
    for f in sorted(glob.glob(f'{ROOT}/art-production/staging/{pat}/art/**/*.webp', recursive=True)):
        n = f.split('/staging/')[1].split('/')[0]; assert status[n]['status'] == 'approved', n; rel = 'public/art/' + f.split('/art/', 1)[1].split('/art/')[-1]; files.append(dict(group=g, path=rel, before=sha(os.path.join(ROOT, rel)), after=sha(f), bytes=os.path.getsize(f), source=os.path.relpath(f, ROOT)))
said = dict(A='38 repaints and closer cuts of collectibles', B=f"{sum('__item-' in i for i in group)} fitted hats and capes" + (f', {len(waiting)} of them wait for a yes and are not put in' if waiting else ''), C='2 clean portraits and 5 lighter auras', D='12 wide backgrounds: files only, the game cannot show them yet', E='30 season paintings and 5 wide season scenes: no item, no season switched on')
json.dump(dict(note='A plan. Nothing in it has been carried out.', base=subprocess.run(['git', '-C', ROOT, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip(), groups=said, files=files), open(ROOT + '/art-production/integration-plan.json', 'w'), indent=1)
for g in said: x = [r for r in files if r['group'] == g]; print(g, said[g], '|', len(x), 'files:', sum(r['before'] is not None for r in x), 'replaced,', sum(r['before'] is None for r in x), 'new,', round(sum(r['bytes'] for r in x) / 1024), 'KB', '| still waiting:', sum(bool(r.get('waiting')) for r in x))
