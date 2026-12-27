"""A throwaway copy of the project with the approved pictures in it, to look at them on the real pages. The project itself is not changed, and nothing in the copy goes back.
Usage: python scripts/premium/preview-copy.py <new folder outside the project> [--with-waiting]
  A  repainted and "moved closer" collectibles    B  fitted hats and capes    C  clean portraits, lighter auras
Left out: wide backgrounds (the pages cannot show them) and everything seasonal. --with-waiting also puts in fitted pictures that passed the importer and still wait for a yes; the log names them."""
import hashlib, importlib.util, json, os, re, shutil, subprocess, sys
from PIL import Image
ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); sha = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest() if os.path.isfile(f) else None
def main():
    if len(sys.argv) < 2 or sys.argv[1].startswith('-'): sys.exit(__doc__)
    to = os.path.realpath(sys.argv[1]); waiting = '--with-waiting' in sys.argv
    if (to + os.sep).startswith(ROOT + os.sep): sys.exit('The copy has to be outside the project.')
    if os.path.lexists(to): sys.exit('That folder exists already. Give a new name; nothing is overwritten.')
    if os.environ.get('DATABASE_URL') or os.environ.get('VERCEL'): sys.exit('Refusing: a hosted database is configured in this shell.')
    os.makedirs(to); head = subprocess.run(['git', '-C', ROOT, 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    a = subprocess.Popen(['git', '-C', ROOT, 'archive', 'HEAD'], stdout=subprocess.PIPE); subprocess.run(['tar', '-x', '-C', to], stdin=a.stdout, check=True); assert a.wait() == 0
    subprocess.run(['cp', '-al' if os.stat(ROOT).st_dev == os.stat(to).st_dev else '-a', os.path.join(ROOT, 'node_modules'), to], check=True)
    W, crawl, log = os.path.join(to, 'art-production'), os.path.join(to, 'public/art/crawl'), []; read = lambda f: json.load(open(os.path.join(W, f))); audit, said, status = read('audit.json'), read('decisions.json'), read('status.json'); new = []
    for r in audit['items'] + audit.get('portraits', []):
        p = r.get('proposal')
        if not p or said.get(r['id'], {}).get('choice') != 'yes': continue
        i, group = r['id'], 'C' if r['id'].startswith(('race-', 'aura-')) else 'A'; full, small = os.path.join(crawl, i + '.webp'), os.path.join(crawl, 't', i + '.webp'); row = dict(group=group, id=i, kind=p['kind'], before=sha(full)); shutil.copyfile(os.path.join(W, 'proposals', p['file']), full); row['after'] = sha(full)
        # Small copies for grids, with the settings of scripts/premium/thumbs.py. A repaint that grows from 384 to 768 px gets its first one and is added to the list the app reads.
        big = Image.open(full).convert('RGBA')
        if os.path.isfile(small) or (big.width == big.height and big.width >= 700):
            if not os.path.isfile(small): new.append(i)
            row['small_before'] = sha(small); big.resize((384, round(384 * big.height / big.width)), Image.LANCZOS).save(small, quality=80, method=6, alpha_quality=90); row['small_after'] = sha(small)
        log.append(row)
    lst = os.path.join(to, 'src/lib/art/thumbs.ts'); text = open(lst).read(); ids = re.findall(r"^  '([a-z0-9-]+)',$", text, re.M); assert ids and not set(ids) & set(new)
    open(lst, 'w').write(text.split('export const')[0] + 'export const THUMBS: readonly string[] = [\n' + ''.join(f"  '{i}',\n" for i in sorted(ids + new)) + ']\n')
    names = [n for n, e in status.items() if e['status'] == 'approved' and re.match(r'race-[a-z]+-(boy|girl)__item-', n)]
    subprocess.run([sys.executable, os.path.join(to, 'scripts/premium/equip-import.py'), 'integrate', *names], check=True, stdout=subprocess.DEVNULL, cwd=to); log += [dict(group='B', id=n, files=len(status[n]['files'])) for n in names]
    if waiting:
        sp = importlib.util.spec_from_file_location('imp', os.path.join(to, 'scripts/premium/equip-import.py')); I = importlib.util.module_from_spec(sp); sys.path.insert(0, os.path.join(to, 'scripts/premium')); sp.loader.exec_module(I); text, reg = I.read_registry()
        for n, e in status.items():
            if e['status'] != 'validated' or '__item-' not in n: continue
            for rel, f in I.staged(n, e):
                pid, name = re.match(r'equipped/([a-z0-9-]+)/(?:t/)?([a-z0-9-]+)\.webp$', rel).groups(); d = os.path.join(to, 'public/art', rel); os.makedirs(os.path.dirname(d), exist_ok=True); shutil.copyfile(f, d); own = reg.setdefault(pid, {'items': {}}); item = n.split('__')[1]
                if name == 'body': own['bare'] = True
                else: own['items'].setdefault(item, {})['back' if name == item + '-back' else 'front'] = True
            log.append(dict(group='B', id=n, files=len(e['files']), waiting=True))
        I.write_registry(f"{text.split('export const')[0]}export const EQUIPPED_LIST: EquippedArt = {json.dumps(dict(sorted(reg.items())), indent=2)}\n")
    json.dump(dict(commit=head, pictures=log), open(os.path.join(to, 'PREVIEW_COPY.json'), 'w'), indent=1); n = {g: sum(r['group'] == g for r in log) for g in 'ABC'}; print(f"{to}: copy of {head[:12]} with {n['A']} collectibles, {n['B']} fitted pictures ({sum(bool(r.get('waiting')) for r in log)} still waiting for a yes), {n['C']} portraits and auras. The project was not changed.")
if __name__ == '__main__': main()
