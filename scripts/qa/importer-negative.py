"""Negative tests for scripts/premium/integrate-collectibles.py, from the outside: the same cases for the importer of any commit, so that before and after can be compared.
Every case gets its own throwaway git repository in the temporary folder. The project is only read.
Usage: python3 scripts/qa/importer-negative.py <commit of the importer, or "now" for the file as it is> [<commit of the artwork, default f848b6f>]
Exit code 0: every case was refused, or taken back completely with --recover. 1: at least one case left the game files changed."""
import hashlib, json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); TOOL = 'scripts/premium/integrate-collectibles.py'
importer = sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__); art = sys.argv[2] if len(sys.argv) > 2 else 'f848b6fa7b5bbd34650e5821bf1208bd94931df8'
git = lambda *a, cwd=ROOT: subprocess.run(['git', '-C', cwd, *a], check=True, capture_output=True).stdout
full = lambda c: git('rev-parse', c + '^{commit}').decode().strip()
def game(root):
    """Every file of the game that this importer could touch, with its checksum."""
    out = {'src/lib/art/thumbs.ts': None}
    for d, _, fs in os.walk(os.path.join(root, 'public')): out.update({os.path.relpath(os.path.join(d, f), root): None for f in fs})
    return {p: hashlib.sha256(open(os.path.join(root, p), 'rb').read()).hexdigest() for p in out}
# Stops the program like a power cut (SIGKILL) at the n-th file that it writes into the game, whatever function it uses for that.
KILL = '''import os, runpy, shutil, signal, sys
n = [int(sys.argv[1])]; root = os.path.realpath(sys.argv[2])
def counted(f):
    def g(a, b, *r, **k):
        if os.path.realpath(b).startswith(root + '/public/') and '.art-import' not in str(b):
            if n[0] == 0: os.kill(os.getpid(), signal.SIGKILL)
            n[0] -= 1
        return f(a, b, *r, **k)
    return g
shutil.copyfile = counted(shutil.copyfile); os.replace = counted(os.replace); sys.argv = sys.argv[3:]; runpy.run_path(sys.argv[0], run_name='__main__')'''
P = 'art-production/'; prop = lambda r, i: os.path.join(r, P, 'proposals', i + '.webp')
def edit(r, f, how): p = os.path.join(r, P, f); d = json.load(open(p)); how(d); json.dump(d, open(p, 'w'), indent=1)
def swap(r): shutil.copyfile(prop(r, 'race-frogfolk-girl'), prop(r, 'race-lizardfolk-girl'))
def noplan(r): os.remove(os.path.join(r, P, 'integration-plan.json'))
def write(p, s): open(p, 'w').write(s)
CASES = [  # name, step, what is wrong, stop after n files
 ('1  Reviewer: a later picture is wrong (lizardfolk girl changed)', 'C', lambda r: open(prop(r, 'race-lizardfolk-girl'), 'ab').write(b'x'), None),
 ('2  Reviewer: plan missing, frogfolk girl put in place of the lizardfolk girl', 'C', lambda r: (noplan(r), swap(r)), None),
 ('3  Plan missing, everything else right, step C', 'C', noplan, None),
 ('4  Plan missing, everything else right, step A', 'A', noplan, None),
 ('5  Plan present, frogfolk girl put in place of the lizardfolk girl', 'C', swap, None),
 ('6  Plan without the row of a picture that was changed', 'C', lambda r: (swap(r), edit(r, 'integration-plan.json', lambda d: d.update(files=[f for f in d['files'] if 'lizardfolk' not in f['path']]))), None),
 ('7  The last picture of step A is not a picture', 'A', lambda r: write(prop(r, 'comp-tiny-ufo'), 'not a picture'), None),
 ('8  The list of small copies cannot be read, step A', 'A', lambda r: write(os.path.join(r, 'src/lib/art/thumbs.ts'), 'broken\n'), None),
 ('9  Power cut at the third file, step C', 'C', lambda r: None, 2),
 ('10 Power cut at the 21st file, step A', 'A', lambda r: None, 20)]
def run(case):
    name, step, spoil, kill = case; t = tempfile.mkdtemp(prefix='importer-negative-'); r = os.path.join(t, 'copy')
    try:
        shutil.copytree(base, r, symlinks=True); spoil(r); git('add', '-A', cwd=r); git('commit', '-q', '--allow-empty', '-m', 'the case', cwd=r); before = game(r)
        cmd = [os.path.join(r, TOOL), step, '--write']; x = subprocess.run([sys.executable, '-c', KILL, str(kill), r, *cmd] if kill is not None else [sys.executable, *cmd], capture_output=True, text=True, cwd=r)
        def diff(): now = game(r); return [p for p in {**before, **now} if before.get(p) != now.get(p)]
        ch = diff(); said = (x.stdout + x.stderr).strip().split('\n')[-1][:230].replace(r, '<copy>'); lines = [f'{name}', f'   exit {x.returncode}, says: {said or "nothing"}', f'   game files changed: {len(ch)}' + (f', for example {sorted(ch)[0]}' if ch else '')]; good = not ch
        if x.returncode == 0: good = False; lines.append('   ACCEPTED')
        if kill is not None:
            again = subprocess.run([sys.executable, *cmd], capture_output=True, text=True, cwd=r); lines.append(f'   started again: exit {again.returncode}, says: ' + (again.stdout + again.stderr).strip().split('\n')[-1][:230].replace(r, '<copy>'))
            back = subprocess.run([sys.executable, os.path.join(r, TOOL), '--recover'], capture_output=True, text=True, cwd=r); left = diff(); lines.append(f'   --recover: exit {back.returncode}, game files still changed: {len(left)}'); good = not left and back.returncode == 0 and x.returncode == -9 and again.returncode != 0
        return good, lines + ['   ' + ('SAFE' if good else 'NOT SAFE')]
    finally: shutil.rmtree(t)
top = tempfile.mkdtemp(prefix='importer-negative-base-'); base = os.path.join(top, 'base')
try:
    os.makedirs(base); keep = ['art-production/' + f for f in ('audit.json', 'decisions.json', 'inventory.json', 'integration-plan.json', 'proposals')] + ['public/art/crawl', 'src/lib/art/thumbs.ts']
    for c, paths in ((art, keep), (importer, [TOOL])):
        if c == 'now': os.makedirs(os.path.dirname(os.path.join(base, TOOL)), exist_ok=True); shutil.copyfile(os.path.join(ROOT, TOOL), os.path.join(base, TOOL))
        else: subprocess.run(['tar', '-x', '-C', base], input=git('archive', full(c), *paths), check=True)
    git('init', '-q', '-b', 'rehearsal', cwd=base); git('config', 'user.name', 'Rehearsal', cwd=base); git('config', 'user.email', 'rehearsal@example.invalid', cwd=base); git('config', 'gc.auto', '0', cwd=base); git('add', '-A', cwd=base); git('commit', '-q', '-m', 'copy', cwd=base)
    print(f'Importer of {importer if importer == "now" else full(importer)}, SHA-256 {hashlib.sha256(open(os.path.join(base, TOOL), "rb").read()).hexdigest()}\nArtwork of  {full(art)}\n')
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(run, CASES))
    for _, lines in res: print('\n'.join(lines))
    bad = sum(not g for g, _ in res); print(f'\n{len(res)} cases: {len(res) - bad} safe, {bad} not safe'); code = int(bad > 0)
finally: shutil.rmtree(top)
sys.exit(code)
