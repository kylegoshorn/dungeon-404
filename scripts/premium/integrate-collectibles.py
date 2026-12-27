"""Puts approved repaints into the game's picture folder: group A (collectibles) or C (two clean portraits, five lighter auras). Without --write it only shows what would change.
Usage: python scripts/premium/integrate-collectibles.py A|C [--into <copy of the project>] [--write]
Only pictures: ids, names, rarities, prices and ownership are not in these files. A picture is refused if Kyle has not said yes, if the picture in the game is not the one that was reviewed, or on the main branch.
Group B (fitted hats and capes) has its own step: scripts/premium/equip-import.py integrate."""
import hashlib, json, os, re, shutil, subprocess, sys
from PIL import Image
HERE = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); sha = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest() if os.path.isfile(f) else None
def approved(root, group):
    W = os.path.join(root, 'art-production'); audit, said = (json.load(open(os.path.join(W, f))) for f in ('audit.json', 'decisions.json'))
    for r in audit['items'] + audit.get('portraits', []):
        if r.get('proposal') and said.get(r['id'], {}).get('choice') == 'yes' and group == ('C' if r['id'].startswith(('race-', 'aura-')) else 'A'): yield r['id'], r['proposal'], os.path.join(W, 'proposals', r['proposal']['file'])
def small_copy(full, small):   # the settings of scripts/premium/thumbs.py, for this one picture
    im = Image.open(full).convert('RGBA'); os.makedirs(os.path.dirname(small), exist_ok=True); im.resize((384, round(384 * im.height / im.width)), Image.LANCZOS).save(small, quality=80, method=6, alpha_quality=90)
def put(root, group, write=True):
    """Not scripts/premium/thumbs.py as a whole: it would delete the small copies of the pictures that were cut closer, because they are under 700 px now."""
    crawl, log, new = os.path.join(root, 'public/art/crawl'), [], []; plan = os.path.join(root, 'art-production/integration-plan.json'); seen = {p['path']: p for p in json.load(open(plan))['files']} if os.path.isfile(plan) else {}
    for i, p, src in approved(root, group):
        full, small = os.path.join(crawl, i + '.webp'), os.path.join(crawl, 't', i + '.webp'); row = dict(group=group, id=i, kind=p['kind'], before=sha(full)); want = seen.get(f'public/art/crawl/{i}.webp')
        if not row['before']: sys.exit(f'{i}: there is no such picture in the game. Nothing new is added by this step.')
        if want and row['before'] not in (want['before'], want['after']): sys.exit(f'{i}: the picture in the game is not the one that was reviewed. Look first.')
        if want and sha(src) != want['after']: sys.exit(f'{i}: the proposal is not the picture that was approved. Look first.')
        w, h = Image.open(src).size; row['small_before'] = sha(small); has = bool(row['small_before']) or (w == h and w >= 700)
        if has and not row['small_before']: new.append(i)
        if write:
            shutil.copyfile(src, full)
            if has: small_copy(full, small)
        row.update(after=sha(src), small_after=sha(small) if write and has else None, size=[w, h], first_small_copy=i in new); log.append(row)
    if new and write:
        lst = os.path.join(root, 'src/lib/art/thumbs.ts'); text = open(lst).read(); ids = re.findall(r"^  '([a-z0-9-]+)',$", text, re.M); assert ids and not set(ids) & set(new)
        open(lst, 'w').write(text.split('export const')[0] + 'export const THUMBS: readonly string[] = [\n' + ''.join(f"  '{i}',\n" for i in sorted(ids + new)) + ']\n')
    return log
def main():
    a = sys.argv[1:]
    if not a or a[0] not in ('A', 'C'): sys.exit(__doc__)
    root = os.path.realpath(a[a.index('--into') + 1]) if '--into' in a else HERE; write = '--write' in a; git = lambda *c: subprocess.run(['git', '-C', root, *c], capture_output=True, text=True).stdout.strip()
    if write and git('branch', '--show-current') in ('main', 'master'): sys.exit('Not on the main branch.')
    if write and git('status', '--porcelain', '--', 'public', 'src'): sys.exit('There are other unsaved changes in public/ or src/. Save or remove them first.')
    log = put(root, a[0], write)
    for r in log: print(f"{r['id']}: {r['before'][:12]} -> {r['after'][:12]}, {r['size'][0]} x {r['size'][1]}" + (', first small copy' if r['first_small_copy'] else ''))
    print(f"{len(log)} pictures, {sum(r['first_small_copy'] for r in log)} new small copies." + ('' if write else ' Nothing was changed (no --write).'))
if __name__ == '__main__': main()
