"""Puts approved repaints into the game's picture folder: group A (collectibles) or C (two clean portraits, five lighter auras). Without --write it only checks and shows what would change.

  python scripts/premium/integrate-collectibles.py A|C [--into <copy of the project>] [--write]
  python scripts/premium/integrate-collectibles.py --recover [--into <copy of the project>]     after a power cut or a killed run

Either the whole step is in the game and checked, or the game is as it was:
  1. Preflight   the plan, the approvals, the inventory, every painting and every file that would be replaced. Nothing is written.
  2. Preparation all pictures, small copies and the list of small copies are made in the temporary folder of the computer and compared with the plan.
  3. Installation copies of the originals and a journal are saved in .art-import/ first. Then one file after the other is exchanged in one move.
  4. An error takes everything back. After a power cut the journal stays, every new start is refused, and --recover takes everything back.
     --recover does not believe the journal: the plan in the saved commit says which files, checksums and order it has to contain. If anything differs, nothing is touched.
Only pictures: ids, names, rarities, prices and ownership are not in these files. Group B (fitted hats and capes) has its own step: scripts/premium/equip-import.py integrate.
Seasons, wide backgrounds and everything without Kyle's yes are refused. Guide: docs/art-marathon/INTEGRATION_PLAN.md."""
import argparse, contextlib, fcntl, hashlib, io, json, os, re, shutil, signal, stat, subprocess, sys, tempfile
from PIL import Image, __version__ as PILLOW, features
HERE = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
PLAN, AUDIT, SAID, STOCK, PROPOSALS = (f'art-production/{f}' for f in ('integration-plan.json', 'audit.json', 'decisions.json', 'inventory.json', 'proposals'))
CRAWL, LIST, WORK = 'public/art/crawl', 'src/lib/art/thumbs.ts', '.art-import'
MAX_KB, SMALL_KB, SMALL = 200, 80, 384   # the limits of the painting importer for objects and small copies
WORD = r'[a-z0-9]+(?:-[a-z0-9]+)*'; KIND = {'A': r'(?:item|comp|frame)-', 'C': r'(?:race|aura)-'}
STEPS = {'A': rf'{CRAWL}/(?:t/)?{KIND["A"]}{WORD}\.webp|{re.escape(LIST)}', 'C': rf'{CRAWL}/(?:t/)?{KIND["C"]}{WORD}\.webp',   # where each step of the plan may write
         'B': rf'public/art/equipped/race-{WORD}/(?:t/)?(?:body|item-{WORD})\.webp|src/lib/art/stage/equipped-list\.ts', 'D': rf'{CRAWL}/bg-{WORD}-wide\.webp', 'E': rf'{CRAWL}/(?:t/)?season-{WORD}\.webp'}
STOCK_GROUPS = {'Collectible repaints': 'A', 'Same painting, moved closer': 'A', 'Portraits without a haze': 'C', 'Lighter auras': 'C'}
SHA = re.compile(r'[0-9a-f]{64}')

class Refused(SystemExit): pass
class Undone(Refused): pass   # refused after originals were already being put back
def digest(data): return hashlib.sha256(data).hexdigest()
def is_sha(s): return isinstance(s, str) and bool(SHA.fullmatch(s))

# ---- Reading without surprises
def inside(root, rel):
    """The full path of a file of the project. Refuses links, on the file and on every folder above it, and paths that lead anywhere else."""
    parts = rel.split('/') if isinstance(rel, str) else []
    if not parts or any(p in ('', '.', '..') for p in parts) or '\\' in rel or '\0' in rel: raise Refused(f'Refused: {rel!r} is not a plain path inside the project. Nothing was changed.')
    at = root
    for i, p in enumerate(parts):
        at = os.path.join(at, p)
        try: mode = os.lstat(at).st_mode
        except FileNotFoundError:
            if i == len(parts) - 1: return at
            raise Refused(f'Refused: the folder of {rel} is missing. Nothing was changed.')
        if stat.S_ISLNK(mode): raise Refused(f'Refused: {"/".join(parts[:i + 1])} is a link, not a real file or folder. Nothing was changed.')
        if not (stat.S_ISREG(mode) if i == len(parts) - 1 else stat.S_ISDIR(mode)): raise Refused(f'Refused: {"/".join(parts[:i + 1])} is not what it should be. Nothing was changed.')
    return at
def read(root, rel):
    """The bytes of a file, or None when there is none."""
    f = inside(root, rel)
    try: h = os.open(f, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0))
    except FileNotFoundError: return None
    with os.fdopen(h, 'rb') as o: return o.read()
def state(root, rel): data = read(root, rel); return None if data is None else digest(data)
def record(root, rel, data=None):
    """One of the JSON files. A name that stands in it twice is damage too: Python would silently take the last one."""
    def once(pairs):
        d = dict(pairs)
        if len(d) != len(pairs): raise ValueError('a name stands in it twice')
        return d
    data = read(root, rel) if data is None else data
    if data is None: raise Refused(f'Refused: {rel} is missing. Without it nobody can tell what was approved. Nothing was changed.')
    try: d = json.loads(data.decode('utf-8'), object_pairs_hook=once)
    except (ValueError, RecursionError) as x: raise Refused(f'Refused: {rel} is damaged ({x}). Nothing was changed.')
    if not isinstance(d, dict): raise Refused(f'Refused: {rel} is damaged (not a list of entries). Nothing was changed.')
    return d
def facts(data, name, limit):
    """Is it a WebP picture with real transparency, not too heavy? Returns its size."""
    if len(data) > limit * 1024: raise Refused(f'Refused: {name} is larger than {limit} KB. Nothing was changed.')
    try: im = Image.open(io.BytesIO(data)); kind, frames = im.format, getattr(im, 'n_frames', 1); big = max(im.size) > 2048; None if big else im.load()
    except Exception: raise Refused(f'Refused: {name} cannot be opened as a picture. Nothing was changed.')
    if kind != 'WEBP' or frames != 1 or big: raise Refused(f'Refused: {name} is not a normal WebP picture. Nothing was changed.')
    w, h = im.size
    if im.mode != 'RGBA' or any(im.getpixel(p)[3] for p in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))): raise Refused(f'Refused: {name} has no transparent background. Nothing was changed.')
    return w, h

# ---- Preflight
def read_plan(root, data=None):
    """The whole plan, also the steps that are not asked for: a plan that is damaged anywhere is not used at all."""
    def bad(why): raise Refused(f'Refused: {PLAN} is damaged or incomplete: {why}. Nothing was changed.')
    plan = record(root, PLAN, data); rows = plan.get('files')
    if not isinstance(plan.get('groups'), dict) or set(plan['groups']) != set(STEPS): bad('the five steps are not all in it')
    if not isinstance(plan.get('base'), str) or not re.fullmatch('[0-9a-f]{40}', plan['base']): bad('it does not say for which version it was made')
    if not isinstance(rows, list) or not rows: bad('it has no list of files')
    seen = set()
    for r in rows:
        if not isinstance(r, dict) or not {'group', 'path', 'before', 'after', 'bytes'} <= set(r): bad('a file is only partly described')
        g, p = r['group'], r['path']
        if not isinstance(g, str) or g not in STEPS or not isinstance(p, str) or not re.fullmatch(STEPS[g], p): bad(f'{p!r} does not belong to step {g!r}')
        if p in seen: bad(f'{p} stands in it twice')
        if not is_sha(r['after']) or not (r['before'] is None or is_sha(r['before'])) or r['before'] == r['after'] or type(r['bytes']) is not int or r['bytes'] <= 0: bad(f'the checksums or the size of {p} are wrong')
        if g in KIND and set(r) != {'group', 'path', 'before', 'after', 'bytes'}: bad(f'{p} has entries that do not belong there')
        seen.add(p)
    if {r['group'] for r in rows} != set(STEPS): bad('the files of a whole step are missing')
    return rows
def approved(root, group):
    """The pictures of this step: {id: (its entry in the audit, its entry in the inventory)}. The audit with Kyle's decisions and the inventory have to say the same."""
    def bad(why): raise Refused(f'Refused: {why}. Nothing was changed.')
    audit, said, stock = record(root, AUDIT), record(root, SAID), record(root, STOCK); mine = re.compile(KIND[group] + WORD); offers, ids = {}, set()
    if not all(isinstance(q, list) and all(isinstance(r, dict) and isinstance(r.get('id'), str) for r in q) for q in (audit.get('items'), audit.get('portraits'), stock.get('rows'))): bad(f'{AUDIT} or {STOCK} is damaged')
    for r in audit['items'] + audit['portraits']:
        if r['id'] in ids: bad(f'{r["id"]} stands in {AUDIT} twice')
        ids.add(r['id']); p = r.get('proposal')
        if p is None: continue
        if not isinstance(p, dict) or not re.fullmatch(f'(?:{KIND["A"]}|{KIND["C"]}){WORD}', r['id']) or p.get('file') != r['id'] + '.webp': bad(f'the proposal for {r["id"]!r} in {AUDIT} has a wrong name')
        if mine.fullmatch(r['id']): offers[r['id']] = r
    listed, twice = {}, set()
    for r in stock['rows']:
        if r['id'] in twice: bad(f'{r["id"]} stands in {STOCK} twice')
        twice.add(r['id'])
        if r.get('state') == 'approved' and STOCK_GROUPS.get(r.get('group')) == group: listed[r['id']] = r
    yes = {i for i, d in said.items() if mine.fullmatch(i) and isinstance(d, dict) and d.get('choice') == 'yes'}
    for i in sorted(yes | set(listed)):
        d = said.get(i)
        if i not in yes or d.get('by') != 'Kyle' or not d.get('at'): bad(f"{i}: there is no complete record of Kyle's yes in {SAID}")
        if i not in offers: bad(f'{i}: approved, but there is no proposal for it in {AUDIT}')
        if i not in listed: bad(f'{i}: not listed as approved in {STOCK}')
        f = listed[i].get('files')
        if not isinstance(f, list) or len(f) != 1 or not isinstance(f[0], dict) or f[0].get('file') != i + '.webp' or not is_sha(f[0].get('sha256')): bad(f'{i}: {STOCK} does not name exactly one picture for it')
    if not yes: bad(f'no picture of step {group} is approved')
    return {i: (offers[i], listed[i]['files'][0]) for i in sorted(yes)}
def preflight(root, group):
    """Everything that can be known before the first file is written. Returns the rows of the plan, the paintings by path, a line for each picture, and whether the step is in the game already."""
    rows = {r['path']: r for r in read_plan(root) if r['group'] == group}; pictures, sources, log = approved(root, group), {}, []
    owner = {rows[p]['after']: i for i in pictures if (p := f'{CRAWL}/{i}.webp') in rows}; expected = {LIST} if group == 'A' else set()
    for i, (r, listed) in pictures.items():
        path, small = f'{CRAWL}/{i}.webp', f'{CRAWL}/t/{i}.webp'; want = rows.get(path)
        if not want: raise Refused(f'Refused: {PLAN} is incomplete: {i} is approved, but {path} is not in it. Nothing was changed.')
        if want['before'] is None: raise Refused(f'Refused: {PLAN} calls {path} a new picture. This step only replaces pictures. Nothing was changed.')
        if want['after'] != listed['sha256']: raise Refused(f'Refused: {i}: {PLAN} and {STOCK} name different approved pictures. Nothing was changed.')
        data = read(root, f'{PROPOSALS}/{i}.webp')
        if data is None: raise Refused(f'Refused: {PROPOSALS}/{i}.webp is missing. Nothing was changed.')
        if digest(data) != want['after']: raise Refused(f'Refused: {PROPOSALS}/{i}.webp is not the picture that was approved' + (f'. It is the picture of {owner[digest(data)]}' if digest(data) in owner else '') + '. Nothing was changed.')
        w, h = facts(data, f'{i}.webp', MAX_KB)
        if w != h or r['proposal'].get('size') != w or listed.get('size') != f'{w} x {h}' or want['bytes'] != len(data): raise Refused(f'Refused: {i}.webp has another size than the approved picture. Nothing was changed.')
        sources[path] = data; expected.add(path); has = w >= 700 or state(root, small) is not None
        if has: expected.add(small)
        log.append(dict(group=group, id=i, kind=r['proposal'].get('kind'), before=want['before'], after=want['after'], size=[w, h], small_before=rows[small]['before'] if small in rows else None, small_after=rows[small]['after'] if small in rows else None, first_small_copy=small in rows and rows[small]['before'] is None))
    if len(owner) != len(pictures): raise Refused(f'Refused: {PLAN} gives two pictures the same painting. Nothing was changed.')
    if set(rows) != expected: raise Refused(f'Refused: {PLAN} does not fit the approved pictures: ' + ', '.join([f'{p} is missing in it' for p in sorted(expected - set(rows))] + [f'{p} is not approved' for p in sorted(set(rows) - expected)][:5]) + '. Nothing was changed.')
    now = {p: state(root, p) for p in rows}; odd = [p for p, r in rows.items() if now[p] not in (r['before'], r['after'])]
    if odd: raise Refused(f'Refused: {odd[0]} in the game is not the file that was reviewed' + (f' ({len(odd)} files in all)' if len(odd) > 1 else '') + '. Nothing was changed.')
    done = sum(now[p] == r['after'] for p, r in rows.items())
    if 0 < done < len(rows): raise Refused(f'Refused: step {group} is only partly in the game ({done} of {len(rows)} files), and there is no journal of it. Take these files back with git first. Nothing was changed.')
    return rows, sources, log, done == len(rows)

# ---- Preparation, outside the project
def small_copy(full, small):   # the settings of scripts/premium/thumbs.py, for this one picture
    im = Image.open(full).convert('RGBA'); os.makedirs(os.path.dirname(small), exist_ok=True); im.resize((SMALL, round(SMALL * im.height / im.width)), Image.LANCZOS).save(small, quality=80, method=6, alpha_quality=90)
def new_list(text, new):
    """Not scripts/premium/thumbs.py as a whole: it would delete the small copies of the pictures that were cut closer, because they are under 700 px now."""
    m = re.fullmatch(r"(.*?)export const THUMBS: readonly string\[\] = \[\n((?:  '[a-z0-9-]+',\n)+)\]\n", text, re.S); ids = re.findall(r"'([a-z0-9-]+)'", m[2]) if m else []
    if not m or len(set(ids)) != len(ids) or set(ids) & set(new): raise Refused(f'Refused: {LIST} cannot be read or already has one of the new small copies. Nothing was changed.')
    return m[1] + 'export const THUMBS: readonly string[] = [\n' + ''.join(f"  '{i}',\n" for i in sorted(ids + new)) + ']\n'
def prepare(root, rows, sources, log, done, to):
    """Makes the finished files in `to` and compares each with the plan. Returns {path: bytes}."""
    made = {}
    for p, data in sources.items():
        f = os.path.join(to, p); os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'wb') as h: h.write(data)
    for i in [r['id'] for r in log if r['small_after']]:
        rel = f'{CRAWL}/t/{i}.webp'
        try: small_copy(os.path.join(to, CRAWL, i + '.webp'), os.path.join(to, rel))
        except Exception as x: raise Refused(f'Refused: the small copy of {i} could not be made ({x or type(x).__name__}). Nothing was changed.')
    if LIST in rows:
        f = os.path.join(to, LIST); os.makedirs(os.path.dirname(f), exist_ok=True); text = read(root, LIST).decode('utf-8')
        with open(f, 'w', encoding='utf-8', newline='') as h: h.write(text if done else new_list(text, [r['id'] for r in log if r['first_small_copy']]))
    for p, r in rows.items():
        data = made[p] = read(to, p)
        if data is None: raise Refused(f'Refused: {p} was not made. Nothing was changed.')
        if p.startswith(CRAWL + '/t/') and facts(data, 'the small copy ' + os.path.basename(p), SMALL_KB) != (SMALL, SMALL): raise Refused(f'Refused: the small copy {os.path.basename(p)} has a wrong size. Nothing was changed.')
        if digest(data) != r['after'] or len(data) != r['bytes']: raise Refused(f'Refused: the finished file {p} is not the one in the plan.' + (f' This computer writes small copies with Pillow {PILLOW} and libwebp {features.version("webp")}; the approved ones were made with Pillow 13.0.0 and libwebp 1.6.0.' if '/t/' in p else '') + ' Nothing was changed.')
    return made

# ---- Installation, with a way back
def settle(f):
    """Waits until a file or folder is really on the disk, not only in the memory of the computer."""
    h = os.open(f, os.O_RDONLY)
    try:
        if hasattr(fcntl, 'F_FULLFSYNC') and stat.S_ISREG(os.fstat(h).st_mode): fcntl.fcntl(h, fcntl.F_FULLFSYNC)
        else: os.fsync(h)
    finally: os.close(h)
def save(f, data, mode=0o600):
    with open(f, 'xb') as h: h.write(data)
    os.chmod(f, mode); settle(f)
def write_journal(work, journal):
    f = os.path.join(work, 'journal.json')
    if os.path.lexists(f + '.new'): os.remove(f + '.new')
    save(f + '.new', (json.dumps(journal, indent=1) + '\n').encode()); os.replace(f + '.new', f); settle(work)
def tidy(work):
    """The journal goes first: a folder without a journal means that no file of the game is waiting for anything."""
    with contextlib.suppress(FileNotFoundError): os.remove(os.path.join(work, 'journal.json'))
    settle(work); shutil.rmtree(work)
def journal_for(group, rows, head, plan, modes):
    """The journal of a step. The plan alone decides what is in it, file by file, in this order. Only the rights of the files are not in the plan."""
    return dict(version=2, state='installing', group=group, head=head, plan=plan, count=len(rows), files=[dict(path=p, before=rows[p]['before'], after=rows[p]['after'], mode=modes[p]) for p in sorted(rows)])
def saved_originals(root, work, files):
    """Every saved original, checked: also those that are not needed, because a folder with one wrong file is not trusted at all. Returns {path: bytes}."""
    names = set(os.listdir(work)) - {'.gitignore', 'journal.json', 'journal.json.new', 'back'}; numbers = {str(i) for i in range(len(files))}
    if names != {'old', 'new'} or any(os.path.islink(os.path.join(work, d)) or not os.path.isdir(os.path.join(work, d)) for d in names): raise Refused(f'Refused: {WORK} does not contain what belongs there.')
    if set(os.listdir(os.path.join(work, 'old'))) != {str(i) for i, r in enumerate(files) if r['before'] is not None} or not set(os.listdir(os.path.join(work, 'new'))) <= numbers: raise Refused('Refused: the saved originals are not complete, or there are files that do not belong to them.')
    out = {}
    for i, r in enumerate(files):
        if r['before'] is None: continue
        out[r['path']] = data = read(root, f'{WORK}/old/{i}')
        if data is None or digest(data) != r['before']: raise Refused(f'Refused: the saved original of {r["path"]} is missing or damaged.')
        if stat.S_IMODE(os.stat(os.path.join(work, 'old', str(i))).st_mode) != r['mode']: raise Refused(f'Refused: the rights of {r["path"]} in the journal and of its saved original are different.')
    return out
def undo(root, work, files):
    """Puts every original back. All of it is checked before the first file is touched, and it can be stopped and started again at any point."""
    old = saved_originals(root, work, files); now = {r['path']: state(root, r['path']) for r in files}; n = 0
    for r in files:
        if now[r['path']] not in (r['before'], r['after'], None): raise Refused(f'Refused: {r["path"]} was changed by something else after the installation stopped.')
    for r in files:
        if now[r['path']] == r['before']: continue
        f = inside(root, r['path'])
        if r['before'] is None: os.remove(f)
        else:
            t = os.path.join(work, 'back')
            if os.path.lexists(t): os.remove(t)
            save(t, old[r['path']], r['mode']); os.replace(t, f)
        settle(os.path.dirname(f)); n += 1
    wrong = [r['path'] for r in files if state(root, r['path']) != r['before']]
    if wrong: raise Undone(f'{wrong[0]} could not be put back')
    return n
def install(root, group, rows, made, head):
    work = os.path.join(root, WORK); order = sorted(rows); dirs = {os.path.dirname(inside(root, p)) for p in order}; journal = None
    if any(os.stat(d).st_dev != os.stat(root).st_dev for d in dirs): raise Refused('Refused: the picture folder is on another disk than the project, so files could not be exchanged in one move. Nothing was changed.')
    os.mkdir(work, 0o700)
    try:
        save(os.path.join(work, '.gitignore'), b'*\n'); os.mkdir(os.path.join(work, 'old')); os.mkdir(os.path.join(work, 'new')); modes = {}
        for i, p in enumerate(order):
            old, r = read(root, p), rows[p]; mode = 0o644 if old is None else stat.S_IMODE(os.stat(inside(root, p)).st_mode) & 0o777
            if (None if old is None else digest(old)) != r['before']: raise OSError(f'{p} was changed by something else at the same time')
            if old is not None: save(os.path.join(work, 'old', str(i)), old, mode)
            save(os.path.join(work, 'new', str(i)), made[p], mode); modes[p] = mode
        start = journal_for(group, rows, head, state(root, PLAN), modes); files = start['files']
        for i, r in enumerate(files):
            if state(root, f'{WORK}/new/{i}') != r['after'] or state(root, f'{WORK}/old/{i}') != r['before']: raise OSError(f'the prepared files of {r["path"]} were not saved correctly')
        for d in ('old', 'new'): settle(os.path.join(work, d))
        settle(root); write_journal(work, start); journal = start   # from here on, a power cut leaves everything that is needed to go back
        for i, r in enumerate(files):
            f = inside(root, r['path'])
            if state(root, r['path']) != r['before']: raise OSError(f'{r["path"]} was changed by something else at the same time')
            os.replace(os.path.join(work, 'new', str(i)), f); settle(os.path.dirname(f))
        wrong = [r['path'] for r in files if state(root, r['path']) != r['after']]
        if wrong: raise OSError(f'{wrong[0]} is not right after the installation')
        write_journal(work, dict(start, state='installed'))   # the one moment at which the step counts as done
    except BaseException as x:
        with deaf():
            try:
                if journal: write_journal(work, journal); undo(root, work, files)   # first the journal again: it may say "installed" already, and that must never stand beside a half step
                tidy(work)
            except BaseException as y: raise Refused(f'Not installed: {x or type(x).__name__}. Taking it back did not work either: {y or type(y).__name__} Run this again with --recover.')
        raise Refused(f'Not installed: {x or type(x).__name__}. Everything was put back as it was.')
    try: tidy(work)
    except BaseException as x: raise Refused(f'Step {group} is completely installed and checked. Only the folder {WORK} could not be removed ({x or type(x).__name__}). Run this again with --recover.')
def trusted_plan(root, head):
    """The plan of the saved commit, not only the file that lies in the folder. Both have to be the same."""
    r = subprocess.run(['git', '-C', root, 'show', f'{head}:{PLAN}'], capture_output=True)
    if head is None or r.returncode: raise Refused(f'Refused: there is no saved commit with {PLAN}.')
    if read(root, PLAN) != r.stdout: raise Refused(f'Refused: {PLAN} is not the one of the saved commit.')
    return read_plan(root, r.stdout), digest(r.stdout)
def elsewhere(root, plan, group):
    """Files of the other steps that are not as in the saved commit. While one step is installed, nothing of another step can change."""
    mine = {r['path'] for r in plan if r['group'] == group}; r = subprocess.run(['git', '-C', root, 'status', '--porcelain', '-z', '--untracked-files=all', '--no-renames', '--', 'public', 'src'], capture_output=True, text=True)
    if r.returncode: raise Refused('Refused: git cannot tell what has changed.')
    return sorted(({x[3:] for x in r.stdout.split('\0') if x} & {r['path'] for r in plan}) - mine)
def checked_journal(root, work, plan, sha, head):
    """The journal, if it is exactly the one that this program writes for a step of the plan. Only read, nothing is changed."""
    j = record(root, f'{WORK}/journal.json'); g = j.get('group'); listed = j.get('files')
    if j.get('version') != 2 or j.get('state') not in ('installing', 'installed') or not isinstance(g, str) or g not in KIND or not isinstance(listed, list): raise Refused('Refused: the journal is damaged, or another version of this program wrote it.')
    if j.get('head') != head: raise Refused(f'Refused: the project is at another commit than when the installation started ({str(j.get("head"))[:12]}). Go back to that commit first.')
    if j.get('plan') != sha: raise Refused('Refused: the journal belongs to another plan.')
    rows = {r['path']: r for r in plan if r['group'] == g}
    if j.get('count') != len(rows) or len(listed) != len(rows): raise Refused(f'Refused: the journal is not complete. Step {g} has {len(rows)} files, the journal has {len(listed)}.')
    for i, (p, r) in enumerate(zip(sorted(rows), listed)):
        m = r.get('mode') if isinstance(r, dict) else None
        if type(m) is not int or m & ~0o777 or (rows[p]['before'] is None and m != 0o644) or r != dict(path=p, before=rows[p]['before'], after=rows[p]['after'], mode=m): raise Refused(f'Refused: entry {i + 1} of the journal is not the one that belongs to {p}.')
    if j != dict(journal_for(g, rows, head, sha, {r['path']: r['mode'] for r in listed}), state=j['state']): raise Refused('Refused: the journal has entries that do not belong there.')
    other = elsewhere(root, plan, g)
    if other: raise Refused(f'Refused: {other[0]} belongs to another step and is not as in the saved commit.')
    return j
def recover(root):
    """After a power cut or a killed run: takes a half installation back, or removes what a finished one left behind.
    The journal folder is only removed after every file of the step was read again and is right. If anything is refused, it stays as it is."""
    work = os.path.join(root, WORK)
    if not os.path.lexists(work): return 'There is nothing to recover. No installation was interrupted.'
    try:
        if os.path.islink(work) or not os.path.isdir(work): raise Refused(f'Refused: {WORK} is not a folder of this program.')
        head = commit(root); plan, sha = trusted_plan(root, head)
        if read(root, f'{WORK}/journal.json') is None:   # stopped before the first file of the game was touched, or while tidying up. The game itself is asked: as in the commit, or one step completely
            changed = elsewhere(root, plan, None); step = [g for g in KIND if changed and set(changed) == {r['path'] for r in plan if r['group'] == g} and all(state(root, r['path']) == r['after'] for r in plan if r['group'] == g)]
            if changed and not step: raise Refused(f'Refused: the journal is missing, and {changed[0]} is not as in the saved commit.')
            if set(os.listdir(work)) - {'.gitignore', 'old', 'new', 'back', 'journal.json.new'}: raise Refused(f'Refused: {WORK} has files that do not belong there.')
            tidy(work); return 'No picture of the game was half installed. Only the leftover folder was removed.'
        j = checked_journal(root, work, plan, sha, head); g, files = j['group'], j['files']; now = [state(root, r['path']) for r in files]
        if j['state'] == 'installed':
            saved_originals(root, work, files); wrong = [r['path'] for r, s in zip(files, now) if s != r['after']]
            if wrong: raise Refused(f'Refused: the journal says that step {g} is finished, but {wrong[0]} is not the approved file.')
            tidy(work); return f'Step {g} was completely installed and checked. Only the leftover folder was removed.'
        n = undo(root, work, files)
    except (Undone, OSError) as x: raise Refused(f'Not finished: {x}. The journal and the saved originals in {WORK} were not removed. Run --recover again.')
    except Refused as x: raise Refused(f'{x} No file of the game was touched, and {WORK} was not removed. What to do now: docs/art-marathon/INTEGRATION_PLAN.md, "When --recover refuses".')
    tidy(work); return f'Step {g} was interrupted. {n} files were put back, and all {len(files)} files are as they were before.'

# ---- One at a time, and never on the main branch
@contextlib.contextmanager
def alone(root):
    """Only one run for each copy of the project. The lock lies on the folder itself, so no file is written, and the system opens it when a run dies."""
    h = os.open(root, os.O_RDONLY)
    try:
        try: fcntl.flock(h, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError: raise Refused('Refused: another run of this program is working on this project right now. Nothing was changed.')
        yield
    finally: os.close(h)
def stop(number, _): raise KeyboardInterrupt(f'stopped by {signal.Signals(number).name}')
@contextlib.contextmanager
def signals(action):
    was = {}
    try:
        for s in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
            with contextlib.suppress(ValueError): was[s] = signal.signal(s, action)   # ValueError: not in the main thread, then the program around it decides
        yield
    finally:
        for s, a in was.items(): signal.signal(s, a)
def deaf(): return signals(signal.SIG_IGN)   # while originals are put back, a second Ctrl+C does not stop that
def git(root, *c): return subprocess.run(['git', '-C', root, *c], capture_output=True, text=True)
def commit(root): r = git(root, 'rev-parse', '--show-toplevel', 'HEAD'); a = r.stdout.split('\n'); return a[1] if r.returncode == 0 and os.path.realpath(a[0]) == root else None
def not_main(root):
    b = git(root, 'branch', '--show-current')
    if commit(root) is None or b.returncode: raise Refused('Refused: this folder is not a git project of its own, so nobody could take the change back. Nothing was changed.')
    if b.stdout.strip() in ('main', 'master'): raise Refused('Not on the main branch.')
def clean(root):
    r = git(root, 'status', '--porcelain', '--', 'public', 'src', 'art-production')
    if r.returncode or r.stdout.strip(): raise Refused('There are other unsaved changes in public/, src/ or art-production/. Save or remove them first. Nothing was changed.')
def put(root, group, write=True, saved=lambda root: None):
    """One step, completely or not at all. `saved` is a last question before the installation; the command line asks git there."""
    root = os.path.realpath(root)
    with alone(root), signals(stop):
        if os.path.lexists(os.path.join(root, WORK)): raise Refused(f'Refused: an earlier installation was interrupted ({WORK} is still there). Run this with --recover first. Nothing was changed.')
        rows, sources, log, done = preflight(root, group)
        with tempfile.TemporaryDirectory(prefix='art-import-') as t:
            made = prepare(root, rows, sources, log, done, os.path.realpath(t))
        if write and not done: saved(root); install(root, group, rows, made, commit(root))
        for r in log: r['already'] = done
        return log
def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); p.add_argument('group', nargs='?', choices=('A', 'C')); p.add_argument('--into'); p.add_argument('--write', action='store_true'); p.add_argument('--recover', action='store_true'); o = p.parse_args(); root = os.path.realpath(o.into) if o.into is not None else HERE
    if o.recover == bool(o.group) or (o.recover and o.write): p.error('Name one step, A or C, or use --recover alone.')
    if not os.path.isdir(root): sys.exit(f'Not a folder: {o.into}')
    try:
        if o.write or o.recover: not_main(root)
        if o.recover:
            with alone(root), signals(stop): print(recover(root))
            return
        log = put(root, o.group, o.write, clean)
    except KeyboardInterrupt as x: sys.exit(f'Stopped ({x or "Ctrl+C"}).' + (' Run this again with --recover.' if os.path.lexists(os.path.join(root, WORK)) else ' Nothing was changed.'))
    for r in log: print(f"{r['id']}: {r['before'][:12]} -> {r['after'][:12]}, {r['size'][0]} x {r['size'][1]}" + (', first small copy' if r['first_small_copy'] else ''))
    print(f"{len(log)} pictures, {sum(r['first_small_copy'] for r in log)} new small copies." + (' This step is in the game already, every file is right. Nothing was changed.' if log[0]['already'] else '' if o.write else ' Nothing was changed (no --write).'))
if __name__ == '__main__': main()
