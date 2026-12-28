"""Pulls the plug again and again: starts the real importer, kills it from outside with SIGKILL as soon as a file chosen by chance has been exchanged, and recovers. The recovery is killed in the same way.
Every fourth kill comes at a random time instead, so that the preparation and the tidying up are hit as well.
After every round all files of the game have to be the originals or the finished step, never a mix. Works in throwaway copies in the temporary folder.
Usage: python3 scripts/qa/importer-kill-repeat.py [<rounds for each step, default 60>] [<seed, default 404>]"""
import collections, hashlib, json, os, random, re, shutil, signal, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); TOOL = 'scripts/premium/integrate-collectibles.py'; rounds = int(sys.argv[1]) if len(sys.argv) > 1 else 60; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 404
git = lambda r, *a: subprocess.run(['git', '-C', r, *a], check=True, capture_output=True).stdout
def game(r): return {os.path.relpath(os.path.join(d, f), r): hashlib.sha256(open(os.path.join(d, f), 'rb').read()).hexdigest() for t in ('public', 'src') for d, _, fs in os.walk(os.path.join(r, t)) for f in fs}
def go(step):
    rnd, n = random.Random(f'{seed}{step}'), collections.Counter(); r = os.path.join(top, step); shutil.copytree(base, r); first = game(r); rows = [p for p in json.load(open(os.path.join(r, 'art-production/integration-plan.json')))['files'] if p['group'] == step]; end = {**first, **{p['path']: p['after'] for p in rows}}; tool = [sys.executable, os.path.join(r, TOOL)]
    run = lambda *a: subprocess.run([*tool, *a], capture_output=True, text=True, cwd=r); work = os.path.join(r, '.art-import')
    def ino(p):
        try: return os.stat(os.path.join(r, p)).st_ino
        except OSError: return None
    def kill(paths, *a):
        """Starts the program and kills it from outside. True: it was still running."""
        p = subprocess.Popen([*tool, *a], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=r)
        if not paths or rnd.random() < .25:
            while a[0] != '--recover' and not os.path.exists(work) and p.poll() is None: time.sleep(.0002)
            time.sleep(rnd.random() * (.3 if a[0] == '--recover' else span))
        else:
            one = rnd.choice(paths); was = ino(one)
            while ino(one) == was and p.poll() is None: pass
        p.send_signal(signal.SIGKILL); return p.wait() == -9
    assert run(step, '--write').returncode == 0 and game(r) == end; reset = lambda: (git(r, 'checkout', '-q', '--', '.'), git(r, 'clean', '-fdq', 'public')); reset(); span = .09 if step == 'C' else .45
    for i in range(rounds):
        assert game(r) == first; n['killed while installing'] += kill([p['path'] for p in rows], step, '--write'); now = game(r); n['half installed afterwards'] += now not in (first, end)
        if os.path.exists(work): again = run(step, '--write'); assert again.returncode and '--recover first' in again.stderr and game(r) == now, again; n['new start refused'] += 1
        while os.path.exists(work) and rnd.random() < .7:
            s = game(r); n['recovery killed'] += kill([p['path'] for p in rows if s.get(p['path']) == p['after']], '--recover')
        while os.path.exists(work): x = run('--recover'); assert x.returncode == 0, x.stderr; n['recovered'] += 1
        now = game(r); assert now in (first, end), 'a mix is left'; n['ended with the originals' if now == first else 'ended with the finished step'] += 1; assert run('--recover').returncode == 0 and game(r) == now; reset()
    return step, n
top = os.path.realpath(tempfile.mkdtemp(prefix='importer-kill-')); base = os.path.join(top, 'base')
try:
    os.makedirs(base); keep = [TOOL, 'art-production/proposals', 'public/art/crawl', 'src/lib/art/thumbs.ts'] + ['art-production/' + f for f in ('audit.json', 'decisions.json', 'inventory.json', 'integration-plan.json')]
    for p in keep: q = os.path.join(base, p); os.makedirs(os.path.dirname(q), exist_ok=True); (shutil.copytree if os.path.isdir(os.path.join(ROOT, p)) else shutil.copyfile)(os.path.join(ROOT, p), q)
    git(base, 'init', '-q', '-b', 'rehearsal'); git(base, 'config', 'user.name', 'Rehearsal'); git(base, 'config', 'user.email', 'rehearsal@example.invalid'); git(base, 'config', 'gc.auto', '0'); git(base, 'add', '-A'); git(base, 'commit', '-qm', 'copy')
    print(f'Importer SHA-256 {hashlib.sha256(open(os.path.join(ROOT, TOOL), "rb").read()).hexdigest()}, {rounds} rounds for each step, seed {seed}')
    with ThreadPoolExecutor(2) as ex:
        for step, n in ex.map(go, 'CA'): print(f'\nStep {step}\n' + '\n'.join(f'  {v:4} {k}' for k, v in n.items()))
    print('\nNo round left a mix of old and new files.')
finally: shutil.rmtree(top)
