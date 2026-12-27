"""The complete list of the artwork production: what is finished, approved, waiting, rejected or unfinished.
Reads art-production/{queue,status,decisions,audit,tried,left}.json and the staged files. Writes docs/art-production/INVENTORY.md and art-production/inventory.json. Changes nothing else."""
import hashlib, json, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); W = os.path.join(ROOT, 'art-production')
def read(f, d): p = os.path.join(W, f); return json.load(open(p)) if os.path.exists(p) else d
def info(p): b = open(p, 'rb').read(); return {'kb': round(len(b) / 1024, 1), 'size': '%d x %d' % Image.open(p).size, 'sha256': hashlib.sha256(b).hexdigest()}
STATE = {'approved': 'Approved by Kyle', 'pending': 'Waiting for Kyle', 'rejected': 'Rejected', 'unfinished': 'Unfinished'}
def main():
    jobs, status, said, audit = read('queue.json', {'jobs': []})['jobs'], read('status.json', {}), read('decisions.json', {}), read('audit.json', {'items': [], 'portraits': []}); rows = []; tried = read('tried.json', {}); left = read('left.json', {'ids': []})['ids']   # repaints that were painted and not proposed, with the reason
    for j in jobs:
        e = status.get(j['name']); st = {'approved': 'approved', 'integrated': 'approved', 'validated': 'pending', 'rejected': 'rejected'}.get((e or {}).get('status'), 'unfinished')
        group = 'Fitted paintings' if j['type'] == 'equipped' else 'Seasonal artwork' if j['name'].startswith('season-') else 'Wide backgrounds (optional)'
        files = [f for f in (e or {}).get('files', []) if '/t/' not in f]; d = os.path.join(W, 'staging', j['name'], 'art')
        rows.append({'group': group, 'id': j['name'], 'what': f"{j['itemName']}, {j['portrait'].replace('race-', '').replace('-', ' ')}" if j['type'] == 'equipped' else j.get('title') or j['name'], 'state': st, 'kind': 'Genuine painting' if e else 'Guide and prompt', 'warnings': (e or {}).get('warnings', []),
                     'files': [{'file': f, **info(os.path.join(d, f))} for f in files if os.path.exists(os.path.join(d, f))]})
    kinds = {'repaint': ('Collectible repaints', 'Genuine painting'), 'recrop': ('Same painting, moved closer', 'Correction'), 'clean': ('Portraits without a haze', 'Correction'), 'lighter': ('Lighter auras', 'Correction')}
    for r in [*audit['items'], *audit.get('portraits', [])]:
        p = r.get('proposal'); g, k = kinds[p['kind']] if p else ('Collectible repaints', 'Idea'); 
        if not p and r['verdict'] not in ('first', 'later'): continue
        c = said.get(r['id'], {}).get('choice') if p else None; f = os.path.join(W, 'proposals', p['file']) if p else None
        rows.append({'group': g, 'id': r['id'], 'what': f"{r['name']} ({r['rarity']})" if r['kind'] not in ('portrait', 'aura') else r['name'], 'state': 'unfinished' if not p else {'yes': 'approved', 'no': 'rejected'}.get(c, 'pending'), 'kind': f"Tried once, today's picture is better: {tried[r['id']]}" if not p and r['id'] in tried else 'Looked at again and left as it is: already well painted' if not p and r['id'] in left else k, 'warnings': [], 'files': [{'file': p['file'], **info(f)}] if p else []})
    groups = list(dict.fromkeys(['Fitted paintings', 'Collectible repaints', *(r['group'] for r in rows)])); n = lambda s, g=None: sum(r['state'] == s and (g is None or r['group'] == g) for r in rows)
    json.dump({'about': 'Written by scripts/premium/inventory.py', 'counts': {g: {s: n(s, g) for s in STATE} for g in groups} | {'All': {s: n(s) for s in STATE}}, 'rows': rows}, open(os.path.join(W, 'inventory.json'), 'w'), indent=1, ensure_ascii=False)
    keep, text = (sum(r['verdict'] == v for r in audit['items']) for v in ('keep', 'text')); o = ['# Artwork inventory', '<!-- Written by scripts/premium/inventory.py. Run it again after each change. -->', '',
         '**Approved** means: Kyle likes the picture. It does not mean that it is in the game. No picture of this branch is in the game, and only Kyle can approve.', '', '| Group | ' + ' | '.join(STATE.values()) + ' | Together |', '|---|' + '---:|' * 5]
    for g in groups: o.append(f'| {g} | ' + ' | '.join(str(n(s, g)) for s in STATE) + f' | {sum(r["group"] == g for r in rows)} |')
    o += ['| **All** | ' + ' | '.join(f'**{n(s)}**' for s in STATE) + f' | **{len(rows)}** |', '', f'Not in this table: {keep} collectibles that need no change, and {text} titles that have no picture on purpose.', '', f'**Unfinished** means: today\'s picture stays, and nothing is missing in the game. The {n("unfinished")} are: ' + ', '.join(f'{c} {t}' for c, t in ((sum(r['state'] == 'unfinished' and r['kind'].startswith('Looked') for r in rows), 'collectibles that are already well painted and were left as they are'), (sum(r['state'] == 'unfinished' and r['kind'].startswith('Tried') for r in rows), 'that were painted once, but today\'s picture is better'), (sum(r['state'] == 'unfinished' and r['kind'] == 'Idea' for r in rows), 'collectible ideas still open'), (sum(r['state'] == 'unfinished' and r['kind'] == 'Guide and prompt' for r in rows), 'optional wide backgrounds with a guide and a prompt')) if c) + '.', '']
    for g in groups:
        L = [r for r in rows if r['group'] == g]; o += [f'## {g}', '', '| Picture | State | Kind | Files | SHA-256 (start) |', '|---|---|---|---|---|']
        for r in sorted(L, key=lambda r: list(STATE).index(r['state'])): o.append(f"| {r['what']}<br>`{r['id']}` | {STATE[r['state']]} | {r['kind']} | " + ('<br>'.join(f"{os.path.basename(f['file'])}: {f['size']}, {f['kb']} KB" for f in r['files']) or '–') + ' | ' + ('<br>'.join(f"`{f['sha256'][:12]}`" for f in r['files']) or '–') + ' |')
        o.append('')
    open(os.path.join(ROOT, 'docs/art-production/INVENTORY.md'), 'w').write('\n'.join(o)); print(json.dumps({g: {s: n(s, g) for s in STATE} for g in groups} | {'All': {s: n(s) for s in STATE}}, indent=1))
if __name__ == '__main__': main()
