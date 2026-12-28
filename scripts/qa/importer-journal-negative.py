"""Negative tests for the recovery journal of scripts/premium/integrate-collectibles.py: the same cases for the importer of any commit.
A step is stopped with SIGKILL, then the journal or the saved originals are changed by hand, then --recover runs.
Safe means: --recover refuses, no file of the game and no file of the journal folder changes, and with the undamaged journal every original comes back.
Every case has its own throwaway git repository in the temporary folder. The project is only read.
Usage: python3 scripts/qa/importer-journal-negative.py <commit of the importer, or "now" for the file as it is> [<commit of the artwork, default f848b6f>]"""
import hashlib, json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); TOOL = 'scripts/premium/integrate-collectibles.py'; CRAWL = 'public/art/crawl'
importer = sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__); art = sys.argv[2] if len(sys.argv) > 2 else 'f848b6fa7b5bbd34650e5821bf1208bd94931df8'
git = lambda *a, cwd=ROOT: subprocess.run(['git', '-C', cwd, *a], check=True, capture_output=True).stdout
full = lambda c: git('rev-parse', c + '^{commit}').decode().strip(); sha = lambda b: hashlib.sha256(b).hexdigest(); data = lambda *p: open(os.path.join(*p), 'rb').read()
def files(root, *tops): return {os.path.relpath(os.path.join(d, f), root): sha(data(d, f)) for t in tops for d, _, fs in os.walk(os.path.join(root, t)) for f in fs}
game = lambda r: files(r, 'public', 'src'); evidence = lambda r: files(r, '.art-import')
KILL = '''import os, runpy, signal, sys
n = [int(sys.argv[1])]; real = os.replace
def f(a, b, *r, **k):
    if '/public/' in str(b) or str(b).endswith('/thumbs.ts'):
        if n[0] == 0: os.kill(os.getpid(), signal.SIGKILL)
        n[0] -= 1
    return real(a, b, *r, **k)
os.replace = f; sys.argv = sys.argv[2:]; runpy.run_path(sys.argv[0], run_name='__main__')'''
def journal(how):
    def g(r): f = os.path.join(r, '.art-import/journal.json'); j = json.loads(data(f)); how(j, r); open(f, 'w').write(json.dumps(j, indent=1))
    return g
def replaced(j, r): return [i for i, x in enumerate(j['files']) if sha(data(r, x['path'])) == x['after']]
def drop(which): return journal(lambda j, r: j['files'].pop(which(j, r)))
def outside(j, r):   # an entry with right checksums and its own "saved original", but for a picture that no step contains
    p = f'{CRAWL}/race-robot-boy.webp'; other = data(r, CRAWL, 'race-human-boy.webp'); open(os.path.join(r, '.art-import/old', str(len(j['files']))), 'wb').write(other); j['files'].append(dict(path=p, before=sha(other), after=sha(data(r, p)), mode=0o644))
def target(j, r): x = j['files'][replaced(j, r)[0]]; other = f'{CRAWL}/race-robot-girl.webp'; x['path'], x['after'] = other, sha(data(r, other))
def swap(j, r): f = j['files']; f[0], f[1] = f[1], f[0]; o = os.path.join(r, '.art-import/old'); os.rename(o + '/0', o + '/x'); os.rename(o + '/1', o + '/0'); os.rename(o + '/x', o + '/1')
def wrong_original(j, r): i = replaced(j, r)[0]; other = data(r, CRAWL, 'race-human-boy.webp'); open(os.path.join(r, '.art-import/old', str(i)), 'wb').write(other); j['files'][i]['before'] = sha(other)
def short_done(j, r): j['state'] = 'installed'; k = replaced(j, r); j['files'] = [j['files'][i] for i in k]
def backup(how): return lambda r: how(os.path.join(r, '.art-import/old', str(replaced(json.loads(data(r, '.art-import/journal.json')), r)[0])))
CASES = [  # name, step, files exchanged before the power cut, what is changed by hand
 ('A  Reviewer: one entry removed from the journal, a file that was already replaced', 'C', 9, drop(lambda j, r: replaced(j, r)[-1])),
 ('B  Reviewer: an entry added for a picture outside the plan', 'C', 3, journal(outside)),
 ('1  First entry removed', 'C', 3, drop(lambda j, r: 0)),
 ('2  Middle entry removed, step A', 'A', 40, drop(lambda j, r: 20)),
 ('3  Target exchanged for a picture outside the plan', 'C', 3, journal(target)),
 ('4  Other original with a fitting checksum in the journal', 'C', 3, journal(wrong_original)),
 ('5  Entries in another order, saved originals renamed to fit', 'C', 3, journal(swap)),
 ('6  Marked as finished, only the replaced files left in the journal', 'C', 3, journal(short_done)),
 ('7  A saved original damaged', 'C', 3, backup(lambda f: open(f, 'ab').write(b'x'))),
 ('8  A saved original missing', 'C', 3, backup(os.remove))]
def run(case):
    name, step, n, spoil = case; t = tempfile.mkdtemp(prefix='importer-journal-'); r = os.path.join(t, 'copy')
    try:
        shutil.copytree(base, r, symlinks=True); first = game(r); cmd = [os.path.join(r, TOOL)]
        # n files are exchanged, then the power is cut. With n = 9 in step C: all files are exchanged, but the step is not marked as finished yet
        k = subprocess.run([sys.executable, '-c', KILL if n < 9 or step == 'A' else KILL.replace("if '/public/' in str(b) or str(b).endswith('/thumbs.ts'):", "if n[0] == 0 and str(b).endswith('journal.json'): os.kill(os.getpid(), signal.SIGKILL)\n    if '/public/' in str(b):"), str(n), *cmd, step, '--write'], capture_output=True, text=True, cwd=r); assert k.returncode == -9, k.stderr
        half = game(r); mixed = [p for p in first if first[p] != half.get(p)]; whole = os.path.join(t, 'whole'); shutil.copytree(os.path.join(r, '.art-import'), whole); spoil(r); kept = evidence(r)
        x = subprocess.run([sys.executable, *cmd, '--recover'], capture_output=True, text=True, cwd=r); now = game(r); wrong = [p for p in first if now.get(p) != half[p]]; bad = [p for p in first if now.get(p) != first[p]]; same = evidence(r) == kept
        lines = [name, f'   replaced before the power cut: {len(mixed)}', f'   --recover: exit {x.returncode}, says: ' + (x.stdout + x.stderr).strip().split('\n')[-1][:260], f'   game files changed by it: {len(wrong)}, still not the original: {len(bad)}, journal and saved originals {"unchanged" if same else "CHANGED or deleted"}']
        good = x.returncode != 0 and not wrong and same
        if good: shutil.rmtree(os.path.join(r, '.art-import')); shutil.copytree(whole, os.path.join(r, '.art-import')); y = subprocess.run([sys.executable, *cmd, '--recover'], capture_output=True, text=True, cwd=r); good = y.returncode == 0 and game(r) == first and not evidence(r); lines.append(f'   with the undamaged journal: exit {y.returncode}, every original is back: {game(r) == first}')
        elif x.returncode == 0: lines.append('   ACCEPTED' + (', although pictures outside the plan were replaced: ' + ', '.join(p for p in bad if p not in mixed) if any(p not in mixed for p in bad) else ''))
        return good, lines + ['   ' + ('SAFE' if good else 'NOT SAFE')]
    finally: shutil.rmtree(t)
top = tempfile.mkdtemp(prefix='importer-journal-base-'); base = os.path.join(top, 'base')
try:
    os.makedirs(base); keep = ['art-production/' + f for f in ('audit.json', 'decisions.json', 'inventory.json', 'integration-plan.json', 'proposals')] + [CRAWL, 'src/lib/art/thumbs.ts']
    for c, paths in ((art, keep), (importer, [TOOL])):
        if c == 'now': os.makedirs(os.path.dirname(os.path.join(base, TOOL)), exist_ok=True); shutil.copyfile(os.path.join(ROOT, TOOL), os.path.join(base, TOOL))
        else: subprocess.run(['tar', '-x', '-C', base], input=git('archive', full(c), *paths), check=True)
    git('init', '-q', '-b', 'rehearsal', cwd=base); git('config', 'user.name', 'Rehearsal', cwd=base); git('config', 'user.email', 'rehearsal@example.invalid', cwd=base); git('config', 'gc.auto', '0', cwd=base); git('add', '-A', cwd=base); git('commit', '-q', '-m', 'copy', cwd=base)
    print(f'Importer of {importer if importer == "now" else full(importer)}, SHA-256 {sha(data(base, TOOL))}\nArtwork of  {full(art)}\n')
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(run, CASES))
    for _, lines in res: print('\n'.join(lines))
    n = sum(not g for g, _ in res); print(f'\n{len(res)} cases: {len(res) - n} safe, {n} not safe'); code = int(n > 0)
finally: shutil.rmtree(top)
sys.exit(code)
