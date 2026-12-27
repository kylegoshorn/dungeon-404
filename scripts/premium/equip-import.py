"""Check finished paintings, prepare the game files, and bring them into the game only after a person approved them.

  python3 scripts/premium/equip-import.py check     <picture or folder> ...   look only; writes a report, changes nothing else
  python3 scripts/premium/equip-import.py import    <picture or folder> ...   check, then prepare game files in art-production/staging
  python3 scripts/premium/equip-import.py approve   <name> --by <who> [--accept-warnings]     after looking at the picture
  python3 scripts/premium/equip-import.py reject    <name> --why <text>
  python3 scripts/premium/equip-import.py integrate <name> | --all            approved pictures only; the one step that changes the game
  python3 scripts/premium/equip-import.py status
  python3 scripts/premium/equip-import.py --self-test

The file name says what a picture is: <portrait>__<item>.png for equipment painted on a character, <id>.png for anything
else. Only names in art-production/queue.json are accepted. Refused pictures are copied to art-production/rejected, never to
public/. Outside the repaint area the game always shows the original portrait, whatever the painting looks like there.
Guide: docs/art-production/IMPORTER.md.
"""
import argparse, datetime, hashlib, io, json, os, re, shutil, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from equip_common import ART, AT, KEY, ROOT, SIZE, SPEC, area, on_key, owner, portrait, repaint, zone
from layers import behind, hat_layer, over_body, painted_on, ready_head
WORK = os.environ.get('ART_WORK') or os.path.join(ROOT, 'art-production'); PUBLIC = os.environ.get('ART_PUBLIC') or os.path.join(ROOT, 'public/art')
REGISTRY = os.environ.get('ART_REGISTRY') or os.path.join(ROOT, 'src/lib/art/stage/equipped-list.ts')
Image.MAX_IMAGE_PIXELS = 40_000_000
NAME = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*(?:__[a-z0-9]+(?:-[a-z0-9]+)*)?$')
MAX_MB, KB = 25, {'front': 250, 'back': 250, 'body': 200, 'thumb': 80}
# Limits, 0-255 colour difference unless noted. Set with real pictures: docs/art-production/IMPORTER.md explains how.
SAME, FACE, BODY_BLOCK, BODY_SHARE, SHAPE, SEAM = 22.0, 42.0, 45.0, .06, .955, .25
HAIR = 60   # pixels. Only for hats painted on an approved headwear-ready head (art-production/heads.json)

class Bad(Exception): pass
sha = lambda f: hashlib.sha256(open(f, 'rb').read()).hexdigest()
now = lambda: datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
def queue(): return {j['name']: j for j in json.load(open(os.path.join(ROOT, 'art-production/queue.json')))['jobs']}
def load_status():
    f = os.path.join(WORK, 'status.json'); return json.load(open(f)) if os.path.exists(f) else {}
def save_status(s):
    os.makedirs(WORK, exist_ok=True); f = os.path.join(WORK, 'status.json')
    with open(f + '.new', 'w') as h: json.dump(dict(sorted(s.items())), h, indent=2); h.write('\n')
    os.replace(f + '.new', f)

# ---- Opening a picture and removing its background
def open_picture(path):
    if os.path.islink(path): raise Bad('This is a link, not a picture file.')
    if os.path.getsize(path) > MAX_MB * 1024 * 1024: raise Bad(f'The file is larger than {MAX_MB} MB.')
    try: im = Image.open(path); im.load()
    except Exception: raise Bad('The file cannot be opened as a picture. Download it again.')
    if im.format not in ('PNG', 'WEBP', 'JPEG'): raise Bad(f'{im.format} is not supported. Use PNG.')
    return im
def corners(a, n=40): return np.concatenate([a[:n, :n], a[:n, -n:], a[-n:, :n], a[-n:, -n:]]).reshape(-1, a.shape[-1])
def background(im):
    """'clear' (real transparency) or 'blue' (the flat key colour). Anything else is refused with the reason."""
    a = np.asarray(im.convert('RGBA'), float); c = corners(a)
    if (c[:, 3] < 12).mean() > .9: return 'clear'
    if (c[:, 3] < 250).mean() > .1: raise Bad('The background is only partly transparent. It has to be completely clear, or one flat blue (0, 60, 255).')
    m, spread = c[:, :3].mean(axis=0), c[:, :3].std(axis=0).max()
    if m[2] > 185 and m[2] - max(m[0], m[1]) > 110 and spread < 22: return 'blue'
    if abs(m[0] - m[1]) < 10 and abs(m[1] - m[2]) < 10 and m[0] > 120: raise Bad('The background is a painted checkerboard or plain white/gray, not real transparency. Ask for a truly transparent background or for flat blue (0, 60, 255).')
    raise Bad('The background is neither transparent nor flat blue (0, 60, 255).')
def cut_out(im, mode):
    """Remove the flat blue. A purple rim light is bluish too, so only clearly blue pixels become see-through."""
    a = np.asarray(im.convert('RGBA'), float)
    if mode == 'clear': return a
    rgb, key = a[..., :3], np.median(corners(a)[:, :3], axis=0); k = (rgb[..., 2] - rgb[..., :2].max(axis=2)) / (key[2] - max(key[:2])); k = np.clip((k - .45) / .45, 0, 1)
    keep = 1 - k; rgb = np.where(keep[..., None] > .02, (rgb - k[..., None] * key) / np.maximum(keep[..., None], .02), 0)
    return np.dstack([np.clip(rgb, 0, 255), keep * 255])

# ---- Lining the painting up with the original
def shift(a, dx, dy):
    out = np.zeros_like(a); h, w = a.shape[:2]
    out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = a[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]; return out
def grey(a): return a[..., :3] * (a[..., 3:] / 255) + 128 * (1 - a[..., 3:] / 255)
def small(a, n): h = a.shape[0] // n; return a.reshape(h, n, h, n, -1).mean(axis=(1, 3))
def zoom(a, s):
    if abs(s - 1) < 1e-6: return a
    c = SIZE / 2; pre = np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3]]).astype('float32')
    ch = [np.asarray(Image.fromarray(pre[..., i]).transform((SIZE, SIZE), Image.AFFINE, (1 / s, 0, c - c / s, 0, 1 / s, c - c / s), Image.BICUBIC)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); return np.dstack([np.clip(ch[i] * 255 / np.maximum(al, 1), 0, 255) for i in range(3)] + [al]).astype(float)
def align(new, before, mask):
    """Find the size (90-110 %) and the shift (up to 56 px) that fit best on the parts that had to stay the same."""
    A, B = grey(new).astype('float32'), grey(before).astype('float32'); half = {n: (small(A, n), small(B, n), small(mask[..., None].astype('float32'), n)[..., 0]) for n in (1, 2, 4, 8)}
    def sized(a, s):
        if s == 1: return a
        c = a.shape[0] / 2; return np.dstack([np.asarray(Image.fromarray(a[..., i]).transform(a.shape[:2], Image.AFFINE, (1 / s, 0, c - c / s, 0, 1 / s, c - c / s), Image.BICUBIC, fillcolor=128)) for i in range(3)])
    def best(n, scales, xs, ys):
        step = 4 if n == 1 else 2 if n == 2 else 1  # at full size every 4th row and column is plenty
        a, b, m = half[n]; m = (m * (m > .9))[::step, ::step]; b = b[::step, ::step]; t = m.sum()
        r = []
        for s in scales:
            q = sized(a, s)
            for x in xs:
                for y in ys: r.append(((np.abs(shift(q, x, y)[::step, ::step] - b).mean(axis=2) * m).sum() / t, abs(s - 1) + abs(x) + abs(y), s, x * n, y * n))
        return min(r)
    _, _, s, x, y = best(8, [1 + i * .02 for i in range(-5, 6)], range(-7, 8), range(-7, 8))
    _, _, s2, dx, dy = best(4, [s + i * .005 for i in range(-3, 4)], range(x // 4 - 2, x // 4 + 3), range(y // 4 - 2, y // 4 + 3))
    def fine(scale):
        _, _, _, u, v = best(2, [scale], range(dx // 2 - 3, dx // 2 + 4), range(dy // 2 - 3, dy // 2 + 4)); return best(1, [scale], range(u - 2, u + 3), range(v - 2, v + 3))
    r = fine(s2)
    if s2 != 1 and abs(s2 - 1) < .02:  # do not resize unless that is clearly better
        same = fine(1.0); r = same if same[0] <= r[0] * 1.05 else r
    _, _, s2, x, y = r
    return round(s2, 3), x, y

# ---- One piece of equipment painted on a character
def blocks(diff, mask, n=24):
    """Average difference in small squares, on the parts that had to stay. A changed eye or button shows up here, not in the average."""
    h = SIZE // n * n; d, m = diff[:h, :h] * mask[:h, :h], mask[:h, :h].astype(float); f = lambda q: q.reshape(h // n, n, h // n, n).sum(axis=(1, 3)); c = f(m); return np.where(c > n * n * .5, f(d) / np.maximum(c, 1), np.nan)
def soft(a, n=3):
    """Slightly blurred colours, so that a finer or coarser brush does not count as a change."""
    return np.asarray(Image.fromarray(grey(a).astype('uint8')).filter(ImageFilter.BoxBlur(n)), float)
def equipped(im, job):
    pid, slot, warn, facts = job['portrait'], job['slot'], [], {}
    z = repaint(pid, slot)
    if z is None: raise Bad(f'No repaint area has been measured for {pid} ({slot}), so this picture cannot be checked.')
    if im.width != im.height or im.width < SIZE: raise Bad(f'The picture is {im.width} x {im.height}. It has to be square and at least {SIZE} x {SIZE}.')
    mode = background(im); new = cut_out(im.convert('RGBA').resize((SIZE, SIZE), Image.LANCZOS) if im.width != SIZE else im, mode); facts['background'] = mode
    before = np.asarray(portrait(pid), float); solid = before[..., 3] > 200; must = z == 0
    near = np.asarray(Image.fromarray((before[..., 3] > 60).astype('uint8') * 255).resize((128, 128)).resize((SIZE, SIZE)), float) > 0  # the character and a little around it
    s, dx, dy = align(new, before, must & near); new = shift(zoom(new, s), dx, dy); facts['moved'] = [dx, dy]; facts['resized'] = s
    if abs(s - 1) > .08 or max(abs(dx), abs(dy)) > 52: raise Bad('The character was moved or resized too much. Ask for the same position and size as in the first picture.')
    diff = np.abs(soft(new) - soft(before)).mean(axis=2); same = solid & must
    # Is it still the same character?
    drift = diff[same].mean(); facts['character difference'] = round(float(drift), 1)
    if drift > SAME: raise Bad(f'This is not the same character any more (difference {drift:.0f}, limit {SAME:.0f}). Ask again and attach the character picture first.')
    a, b = new[..., 3] > 128, before[..., 3] > 128; out = must if slot == 'headwear' else must & b; shape = (a & b & out).sum() / max(1, ((a | b) & out).sum()); facts['outline match'] = round(float(shape), 3)
    if shape < SHAPE: raise Bad(f'The pose or body shape changed (outline match {shape:.0%}, needed {SHAPE:.0%}).')
    face = area(SPEC[owner(pid)]['face']) > .5; f = blocks(diff, same & face, 16); facts['largest change in the face'] = round(float(np.nanmax(f)), 1) if np.isfinite(f).any() else 0
    if facts['largest change in the face'] > FACE: raise Bad(f"The face was changed (difference {facts['largest change in the face']:.0f} in one spot, limit {FACE:.0f}). The expression, eyes and mouth have to stay the same.")
    if facts['largest change in the face'] > FACE * .6: warn.append('The face looks slightly different in the painting. The game keeps the original face; check that the join looks right.')
    g = blocks(diff, same & ~face); share = float((g > BODY_BLOCK).sum() / max(1, np.isfinite(g).sum())); facts['changed clothes or body'] = round(share, 3)
    if share > BODY_SHARE: raise Bad(f'Clothes or body parts were changed ({share:.0%} of the character outside the repaint area, limit {BODY_SHARE:.0%}).')
    if share > 0: warn.append('Small changes outside the repaint area. They are thrown away; the game keeps the original there.')
    # Is the new piece there, and is the old one gone?
    changed = (np.abs(grey(new) - grey(before)).mean(axis=2) > 24) & (z > .5) & (new[..., 3] > 60); facts['newly painted pixels'] = int(changed.sum())
    if changed.sum() < 3000: raise Bad('No new equipment was found in the repaint area.')
    spec = SPEC[owner(pid)]
    if slot == 'headwear':
        for i, pts in enumerate(spec['gone']):
            m = (area(pts) > .5) & solid; left = float((diff[m] < 16).mean()) if m.any() else 0
            if left > .45: raise Bad('The old headwear is still visible. It has to be removed, not covered with a second hat.')
        for k in spec['keep']:
            m = (area(k['at']) > .5) & solid; d = float(diff[m].mean())
            if d > 34: warn.append(f"The {k['name']} changed or is covered. Make sure it still looks whole and natural.")
    # A visible line where painting and original meet?
    def crossing(orig):
        """Share of a thin strip just below the boundary where painting and original differ: something crosses the line and would be cut off."""
        strip = (z < .3) & (np.asarray(Image.fromarray((z > .02).astype('uint8') * 255).filter(ImageFilter.MaxFilter(13))) > 0) & (orig[..., 3] > 200)
        return float((np.abs(grey(new) - grey(orig)).mean(axis=2)[strip] > 45).mean()) if strip.sum() > 50 else 0
    if slot == 'headwear':
        cut = crossing(before); facts['crosses the boundary'] = round(cut, 3)
        if cut > SEAM: raise Bad(f'The new piece reaches below the repaint area ({cut:.0%} of its lower edge, limit {SEAM:.0%}), so it would be cut off there. It has to end above the brow, as in the guide.')
        if cut > SEAM / 3: warn.append('Look closely at the lower edge of the hat: part of it may be cut off.')
    edge = np.concatenate([new[:3, :, 3].ravel(), new[:, :3, 3].ravel(), new[:, -3:, 3].ravel()])
    if (edge > 128).sum() > 12: raise Bad('The equipment is cut off at the edge of the picture. It needs a little empty space on all sides.')
    # Game layers. Outside the repaint area everything comes from the original portrait.
    if slot == 'headwear':
        front = new.copy(); front[..., 3] *= z; body = before.copy(); body[..., 3] *= 1 - zone(pid, grow=5); ready = ready_head(WORK, pid)
        if ready and painted_on(new, ready[0], before, z > .5):   # painted on an approved headwear-ready head: that head stays whole, and the hat comes without skin
            head, skin = ready; out = int(((head[..., 3] - new[..., 3] > 60) & (z > .5)).sum()); facts['hair that would stick out of the hat'] = out
            if out > HAIR: raise Bad(f'The hat was painted smaller than the hair of the approved head ({out} pixels, limit {HAIR}), so the hair would stick out beside it.')
            front, shade = hat_layer(new, head, skin); front[..., 3] *= z; body = np.where((z > 0)[..., None], head, before); facts['made for the headwear-ready head'] = True; facts['shadow on skin'] = int(shade.sum())
        files = {'front': front, 'body': body}
    else:
        front, back = new.copy(), new.copy(); may = area(spec['back']) > .3; front[..., 3] *= over_body(new, before, changed & (before[..., 3] > 128) & may, may & (z > .5)); back[..., 3] *= z * (before[..., 3] < 250); back = behind(back, before); files = {'front': front, 'back': back}
    files = {k: Image.fromarray(np.where(v[..., 3:] > 0, v, 0).round().astype('uint8')) for k, v in files.items() if (v[..., 3] > 30).sum() > 400}
    also = []
    for other in spec['also'] if slot == 'headwear' and owner(pid) == pid else []:
        o = np.asarray(portrait(other), float); fits = crossing(o) <= SEAM
        facts['also fits ' + other] = fits
        if fits: b = o.copy(); b[..., 3] *= 1 - zone(pid, grow=5); also.append((other, Image.fromarray(np.where(b[..., 3:] > 0, b, 0).round().astype('uint8'))))
    return files, also, warn, facts
def rebuild(pid, files):
    c = Image.new('RGBA', (SIZE, SIZE))
    for layer in (files.get('back'), files.get('body') or portrait(pid), files.get('front')):
        if layer: c.alpha_composite(layer)
    return c

# ---- An independent picture: companion, frame, background, seasonal item
def independent(im, job):
    want = job['width'] / job['height']; warn = []; facts = {}
    if abs(im.width / im.height / want - 1) > .03 or im.width < job['width'] or im.height < job['height']: raise Bad(f"The picture is {im.width} x {im.height}. Needed: at least {job['width']} x {job['height']}, same shape.")
    if job['kind'] == 'background':
        if np.asarray(im.convert('RGBA'))[..., 3].min() < 250: raise Bad('A background must not have transparent parts.')
        out = im.convert('RGB'); facts['background'] = 'opaque'
    else:
        mode = background(im); a = cut_out(im, mode); facts['background'] = mode; al = a[..., 3]; h, w = al.shape; m = max(2, w // 100)
        if (al > 60).mean() < .04: raise Bad('The picture is almost empty.')
        if max((al[:m] > 128).mean(), (al[-m:] > 128).mean(), (al[:, :m] > 128).mean(), (al[:, -m:] > 128).mean()) > (.5 if job['kind'] == 'frame' else .01): raise Bad('Something touches the edge of the picture. It needs a little empty space on all sides.')
        if job['kind'] == 'frame' and (al[int(h * .28):int(h * .72), int(w * .28):int(w * .72)] > 12).mean() > .02: raise Bad('The middle of the frame is not empty, so it would cover the character.')
        out = Image.fromarray(np.where(a[..., 3:] > 0, a, 0).round().astype('uint8'))
    k = job['finish'] / max(out.size); return {'front': out.resize((round(out.width * k), round(out.height * k)), Image.LANCZOS) if k < 1 else out}, [], warn, facts

# ---- Saving
def webp(im, path, limit):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for q in (88, 84, 78, 72, 66):
        im.save(path, 'WEBP', quality=q, method=6, alpha_quality=95)
        if os.path.getsize(path) <= limit * 1024: return
    raise Bad(f'The finished file is {os.path.getsize(path) // 1024} KB, more than the limit of {limit} KB. The painting has too much fine noise.')
def fingerprint(im):
    """A short description of how a picture looks, to notice the same painting under another name."""
    g = np.asarray(Image.alpha_composite(Image.new('RGBA', im.size, '#808080'), im.convert('RGBA')).convert('L').resize((17, 16), Image.LANCZOS), int); return ''.join('1' if v else '0' for v in (g[:, 1:] > g[:, :-1]).ravel())
def layers_of(job, files, also, root):
    """Every game file of a job: (path below public/art, picture, size limit)."""
    out = []
    if job['type'] == 'object': return [(f"crawl/{job['name']}.webp", files['front'], job['maxKB'])] + ([] if job['kind'] == 'background' else [(f"crawl/t/{job['name']}.webp", files['front'].resize((384, 384), Image.LANCZOS), KB['thumb'])])
    for pid, body in [(job['portrait'], files.get('body'))] + also:
        for k, im in [('front', files.get('front')), ('back', files.get('back')), ('body', body)]:
            if im is None: continue
            name = 'body' if k == 'body' else job['item'] + ('-back' if k == 'back' else ''); im = im.crop((*AT, AT[0] + 768, AT[1] + 768)) if k == 'body' else im
            out += [(f'equipped/{pid}/{name}.webp', im, KB[k]), (f'equipped/{pid}/t/{name}.webp', im.resize((384, 384), Image.LANCZOS), KB['thumb'])]
    return out
def picture_sheet(job, im, files, path):
    """What a person looks at before approving."""
    W = 640; tiles = []
    if job['type'] == 'equipped':
        pid = job['portrait']; made = rebuild(pid, files); x, y, w = SPEC[owner(pid)]['crop']; box = (x + AT[0], y + AT[1] - 40, x + w + AT[0], y + AT[1] - 40 + w); box = box if job['slot'] == 'headwear' else (0, 0, SIZE, SIZE)
        if job['slot'] == 'headwear': box = (box[0] - 60, box[1] - 120, box[2] + 60, box[3])
        tiles = [('Before', portrait(pid).crop(box)), ('After, as the game will show it', made.crop(box)), ('The painting as delivered', im.convert('RGBA').resize((SIZE, SIZE), Image.LANCZOS).crop(box)), ('Whole character', made)]
    else: tiles = [('Finished', files['front'].convert('RGBA'))]
    s = Image.new('RGB', (len(tiles) * (W + 12), W + 34), '#171127'); d = ImageDraw.Draw(s)
    for i, (t, p) in enumerate(tiles): p = p.copy(); p.thumbnail((W, W)); b = Image.new('RGBA', p.size, '#2b2540'); b.alpha_composite(p); s.paste(b.convert('RGB'), (i * (W + 12), 34)); d.text((i * (W + 12) + 6, 10), t, fill='white', font_size=16)
    os.makedirs(os.path.dirname(path), exist_ok=True); s.save(path, quality=88)

# ---- Commands
def collect(paths):
    found = []
    for p in paths:
        if os.path.isdir(p): found += [os.path.join(p, f) for f in sorted(os.listdir(p)) if f.lower().endswith(('.png', '.webp', '.jpg', '.jpeg')) and not f.startswith('.')]
        elif os.path.exists(p): found.append(p)
        else: sys.exit(f'Not found: {p}')
    return found
def examine(path, jobs, seen):
    """Check one picture. Returns a report row and, when it passed, everything needed to save it."""
    name = os.path.splitext(os.path.basename(path))[0]; row = {'file': os.path.basename(path), 'name': name, 'result': 'rejected', 'problems': [], 'warnings': [], 'facts': {}}; made = None
    try:
        if not NAME.match(name) or name not in jobs: raise Bad('The file name is not in the production queue. Use the exact name from the prompt sheet, for example race-robot-boy__item-viking-helmet-of-indoor-voice.png.')
        if name in seen['names']: raise Bad('There are two pictures with this name in the batch.')
        seen['names'].add(name); job = jobs[name]; im = open_picture(path); row['facts'].update(size=f'{im.width} x {im.height}', file_kb=os.path.getsize(path) // 1024, sha256=sha(path))
        twin = seen['files'].get(row['facts']['sha256'])
        if twin and twin != name: raise Bad(f'This is the same file as {twin}.')
        files, also, warn, facts = (equipped if job['type'] == 'equipped' else independent)(im, job); row['facts'].update(facts); row['warnings'] = warn
        fp = fingerprint(im); twin = next((n for n, q in seen['looks'].items() if n != name and jobs.get(n, {}).get('portrait') == job.get('portrait') and sum(x != y for x, y in zip(fp, q)) <= 3), None)
        if twin: raise Bad(f'This looks like the same painting as {twin}.')
        with tempfile.TemporaryDirectory() as t:  # sizes are part of the check, also in a dry run
            row['files'] = []
            for rel, pic, kb in layers_of(job, files, also, t): f = os.path.join(t, rel); webp(pic, f, kb); row['files'].append({'path': 'public/art/' + rel, 'size': list(pic.size), 'kb': round(os.path.getsize(f) / 1024, 1)})
        seen['files'][row['facts']['sha256']] = name; seen['looks'][name] = fp; row['result'] = 'passed'; made = (job, im, files, also, fp)
    except Bad as e: row['problems'].append(str(e))
    return row, made
def write_report(rows, dry):
    d = os.path.join(WORK, 'reports'); os.makedirs(d, exist_ok=True); json.dump({'made': now(), 'dryRun': dry, 'results': rows}, open(os.path.join(d, 'validation.json'), 'w'), indent=2)
    out = ['# Artwork check', '', f"{now()}{' (dry run: nothing was changed)' if dry else ''}. {sum(r['result'] == 'passed' for r in rows)} of {len(rows)} passed.", '']
    for r in rows:
        out += [f"## {'PASSED' if r['result'] == 'passed' else 'REJECTED'}: {r['file']}", ''] + [f'- **Problem:** {p}' for p in r['problems']] + [f'- **Look at this:** {w}' for w in r['warnings']] + [f'- {k}: {v}' for k, v in r['facts'].items() if k != 'sha256'] + [f"- {f['path']}: {f['size'][0]} x {f['size'][1]}, {f['kb']} KB" for f in r.get('files', [])] + ['']
    open(os.path.join(d, 'validation.md'), 'w').write('\n'.join(out)); return d
def run(paths, dry):
    jobs, status, rows, reg = queue(), load_status(), [], read_registry()[1]; seen = {'names': set(), 'files': {e['source']: n for n, e in status.items() if e.get('source') and e['status'] in ('validated', 'approved')}, 'looks': {n: e['look'] for n, e in status.items() if e.get('look') and e['status'] in ('validated', 'approved')}}
    for path in collect(paths):
        row, made = examine(path, jobs, seen); rows.append(row); n = row['name']
        taken = in_game(jobs[n], status.get(n), reg) if n in jobs else None
        if made and taken and dry: row['warnings'].append(f'{taken} This picture could not replace it.')
        if made and taken and not dry: made = None; row.update(result='rejected', problems=[f'{taken} {NEVER}'])
        print(('PASS   ' if made else 'REJECT ') + row['file'], *['\n         ' + p for p in row['problems']], *['\n         Look: ' + w for w in row['warnings']])
        if dry: continue
        if not made:
            os.makedirs(os.path.join(WORK, 'rejected'), exist_ok=True); shutil.copyfile(path, os.path.join(WORK, 'rejected', re.sub(r'[^\w.-]', '_', os.path.basename(path))), follow_symlinks=True) if not os.path.islink(path) else None
            # A bad second try never throws away a painting that was already accepted.
            if n in jobs and not taken and status.get(n, {}).get('status') not in ('validated', 'approved'): status[n] = {'status': 'needs-correction', 'problems': row['problems'], 'at': now()}
            continue
        job, im, files, also, fp = made; stage = os.path.join(WORK, 'staging', n); shutil.rmtree(stage, ignore_errors=True); hashes = {}
        for rel, pic, kb in layers_of(job, files, also, stage): f = os.path.join(stage, 'art', rel); webp(pic, f, kb); hashes[rel] = sha(f)
        picture_sheet(job, im, files, os.path.join(stage, 'look.jpg')); status[n] = {'status': 'validated', 'source': row['facts']['sha256'], 'look': fp, 'warnings': row['warnings'], 'files': hashes, 'at': now()}
    d = write_report(rows, dry)
    if not dry: save_status(status)
    print(f'Report: {os.path.join(d, "validation.md")}'); return 0 if rows and all(r['result'] == 'passed' for r in rows) else 1
def staged(n, e):
    """The prepared files, exactly as they were checked."""
    for rel, h in e['files'].items():
        f = os.path.join(WORK, 'staging', n, 'art', rel)
        if not os.path.isfile(f) or os.path.islink(f) or sha(f) != h: sys.exit(f'{n}: the prepared files are missing or changed. Import the painting again.')
        yield rel, f
NEVER = 'Approved artwork is never overwritten, and nothing was changed. How to take a painting out first: docs/art-production/IMPORTER.md.'
def read_registry():
    """The text of equipped-list.ts, and the list in it."""
    text = open(REGISTRY).read(); m = re.search(r'export const EQUIPPED_LIST: EquippedArt = (\{.*\})\s*$', text, re.S)
    try: return text, {p: {**own, 'items': own['items']} for p, own in json.loads(m[1]).items()}
    except (TypeError, ValueError, KeyError, AttributeError): sys.exit('src/lib/art/stage/equipped-list.ts cannot be read, so nobody can tell what is in the game. Nothing was changed.')
def write_registry(text):
    with open(REGISTRY + '.new', 'w') as h: h.write(text)
    os.replace(REGISTRY + '.new', REGISTRY)
def in_game(job, e, reg):
    """Why this painting counts as being in the game, or None. The game itself is asked, because status.json can be missing or reset."""
    if (e or {}).get('integrated'): return 'This picture is already in the game.'
    if job['type'] == 'object':  # a planned seasonal picture has a preview of the same name; integrate refuses seasons by itself
        return None if job.get('season') else next((f'public/art/{r} is already in the game.' for r in (f"crawl/{job['name']}.webp", f"crawl/t/{job['name']}.webp") if os.path.lexists(os.path.join(PUBLIC, r))), None)
    for p in [job['portrait']] + (SPEC[job['portrait']]['also'] if job['slot'] == 'headwear' and job['portrait'] in SPEC else []):
        if job['item'] in reg.get(p, {}).get('items', {}): return f'equipped-list.ts already has this item for {p}.'
        for r in (f"equipped/{p}/{t}{job['item']}{b}.webp" for t in ('', 't/') for b in ('', '-back')):
            if os.path.lexists(os.path.join(PUBLIC, r)): return f'public/art/{r} is already in the game.'
def same_picture(a, b):
    """Two files of the character without a hat. Another version of Pillow may save the same picture with slightly different bytes."""
    if a == b: return True
    try: x, y = (np.asarray(Image.open(io.BytesIO(q)).convert('RGBA'), float) for q in (a, b))
    except Exception: return False
    if x.shape != y.shape: return False
    d = np.maximum(np.abs(x[..., 3] - y[..., 3]), np.abs(x[..., :3] * x[..., 3:] - y[..., :3] * y[..., 3:]).max(axis=2) / 255); return bool(d.mean() < 1.5 and (d > 32).mean() < .0005)
def approve(n, by, accept):
    status = load_status(); e = status.get(n) if n in queue() else None; why = in_game(queue()[n], e, read_registry()[1]) if e else None
    if why: sys.exit(f'{n}: {why} {NEVER}')
    if not e or e['status'] not in ('validated', 'approved'): sys.exit(f'{n}: only a painting that passed the check can be approved.')
    list(staged(n, e))
    if not by.strip(): sys.exit('Say who approved it: --by <name>')
    if e['warnings'] and not accept: sys.exit('\n'.join([f'{n}: look at these points first, then add --accept-warnings:'] + ['  - ' + w for w in e['warnings']]))
    e.update(status='approved', approvedBy=by.strip()[:40], at=now()); save_status(status); print(f'{n}: approved for integration')
def reject(n, why):
    status = load_status()
    if n not in queue(): sys.exit(f'{n}: not in the queue')
    taken = in_game(queue()[n], status.get(n), read_registry()[1])
    if taken: sys.exit(f'{n}: {taken} {NEVER}')
    shutil.rmtree(os.path.join(WORK, 'staging', n), ignore_errors=True); status[n] = {'status': 'needs-correction', 'problems': [why], 'at': now()}; save_status(status); print(f'{n}: needs correction')
def integrate(names):
    """Everything is checked before the first file is written, for the whole batch. If writing fails half way, all of it is taken back."""
    if not names: sys.exit('Nothing was named, or nothing is approved and waiting. The game was not changed.')
    if len(set(names)) != len(names): sys.exit('The same name was given twice. Nothing was changed.')
    jobs, status, (text, reg), new = queue(), load_status(), read_registry(), {}
    for n in names:
        e = status.get(n)
        if n not in jobs or not e or e['status'] != 'approved' or not e.get('approvedBy'): sys.exit(f'{n}: not approved by a person yet, so it stays out of the game.')
        if jobs[n].get('season'): sys.exit(f'{n}: belongs to a planned collection. Seasonal artwork is not integrated before that season is approved.')
        why = in_game(jobs[n], e, reg)
        if why: sys.exit(f'{n}: {why} {NEVER}')
        for rel, f in staged(n, e):
            data, to = open(f, 'rb').read(), os.path.join(PUBLIC, rel); shared = jobs[n]['type'] == 'equipped' and os.path.basename(rel) == 'body.webp'
            if hashlib.sha256(data).hexdigest() != e['files'][rel]: sys.exit(f'{n}: the prepared files changed while they were read. Nothing was changed.')
            if not os.path.realpath(to).startswith(os.path.realpath(PUBLIC) + os.sep) or os.path.islink(to): sys.exit(f'{n}: public/art/{rel} is a link. Nothing was changed.')
            old = new.get(rel) or (open(to, 'rb').read() if os.path.isfile(to) else None)
            if old is None and os.path.lexists(to): sys.exit(f'{n}: public/art/{rel} is in the way. Nothing was changed.')
            if old is None: new[rel] = data
            elif not shared: sys.exit(f'{n}: public/art/{rel} is already in the game. {NEVER}')
            elif not same_picture(old, data): sys.exit(f'{n}: the character without a hat (public/art/{rel}), which all hats of this character share, is different from the one in the game. {NEVER}')
        if jobs[n]['type'] == 'equipped':
            for rel in e['files']:
                m = re.match(r'equipped/([a-z0-9-]+)/([a-z0-9-]+)\.webp$', rel)
                if not m: continue
                own = reg.setdefault(m[1], {'items': {}})
                if m[2] == 'body': own['bare'] = True
                else: own['items'].setdefault(jobs[n]['item'], {})['back' if m[2].endswith('-back') else 'front'] = True
        e['integrated'] = True
    made, folders = [], []
    try:
        for rel, data in new.items():
            to = os.path.join(PUBLIC, rel); d = os.path.dirname(to); missing = []
            while not os.path.isdir(d): missing.append(d); d = os.path.dirname(d)
            for d in reversed(missing): os.mkdir(d); folders.append(d)
            with open(to, 'xb') as h: made.append(to); h.write(data)  # 'x': never opens a file that exists
        if open(REGISTRY).read() != text: raise OSError('equipped-list.ts was changed by something else at the same time')
        body = json.dumps(dict(sorted(reg.items())), indent=2) if reg else '{}'; write_registry(f"{text.split('export const')[0]}export const EQUIPPED_LIST: EquippedArt = {body}\n")
        try: save_status(status)
        except BaseException: write_registry(text); raise
    except BaseException as x:
        for f in reversed(made): os.remove(f)
        for f in (REGISTRY + '.new', os.path.join(WORK, 'status.json.new')):
            if os.path.exists(f): os.remove(f)
        for d in reversed(folders):
            if not os.listdir(d): os.rmdir(d)
        sys.exit(f'Not integrated: {x or type(x).__name__}. Everything was put back as it was.')
    for n in names: print(f'{n}: in the game files. Run npm test and look at it before you commit.')

# ---- Self-test
def pretend(pid, colour=(180, 60, 40)):
    """An invented hat (a plain oval) on the real character. For testing the checks only, never artwork."""
    want = portrait(pid); d = ImageDraw.Draw(want); r = SPEC[owner(pid)]['rim']; cx, cy, rx = r[0] + AT[0], r[1] + AT[1], r[2]; d.ellipse((cx - rx * 1.55, cy - rx * 1.7, cx + rx * 1.5, cy + rx * .9), fill=(*colour, 255)); z = zone(pid)[..., None]
    a, b = np.asarray(want, float), np.asarray(portrait(pid), float); return Image.fromarray((a * (z > .5) + b * (z <= .5)).astype('uint8'))
def place(im, s=1.0, dx=0, dy=0): return on_key(Image.fromarray(shift(zoom(np.asarray(im, float), s), dx, dy).round().astype('uint8')))
def self_test(only=None):
    jobs = queue(); HAT = '__item-viking-helmet-of-indoor-voice'
    def refused(im, job, word):
        try: equipped(im, job)
        except Bad as e: assert any(w in str(e) for w in word.split('|')), (word, str(e)); return
        raise AssertionError('should be refused: ' + word)
    for pid in [only] if only else SPEC:
        job = jobs[pid + HAT]; want = pretend(pid); files, also, _, f = equipped(place(want, 1, 3, -2), job); err = np.abs(np.asarray(on_key(rebuild(pid, files)), float) - np.asarray(on_key(want), float)).mean()
        assert f['moved'] == [-3, 2] and err < 1.2, (pid, f, err); keep = zone(pid) == 0; made = np.asarray(rebuild(pid, files)); orig = np.asarray(portrait(pid)); ok = keep & (orig[..., 3] > 0); assert (made[ok] == orig[ok]).all(), 'outside the repaint area every pixel is the original'
        _, _, _, g = equipped(place(want, .96, 10, -14), job); assert abs(g['resized'] * .96 - 1) < .012, g
        refused(on_key(portrait('race-ghost-boy')), job, 'same character|moved or resized|pose or body'); refused(on_key(portrait(pid)), job, 'No new equipment')
        face = want.copy(); x, y = np.array(SPEC[pid]['face']).mean(axis=0) + AT; ImageDraw.Draw(face).ellipse((x - 16, y - 16, x + 16, y + 16), fill=(250, 250, 250, 255)); refused(on_key(face), job, 'face')
        white = Image.new('RGBA', want.size, 'white'); white.alpha_composite(want); refused(white, job, 'transparen'); refused(place(want).resize((900, 900)), job, 'square')
        print(f'{pid}: shift undone, resize undone, original kept outside the repaint area ({err:.2f}); other character, missing hat, changed face, white background and small picture refused' + (f'; also fits {len(also)} evolution stages' if also else ''))
    # A real painting made earlier for this game: the same Slime in new clothes. It must be refused as a hat, for the clothes.
    try: equipped(on_key(portrait('race-slime-boy-champion')), jobs['race-slime-boy' + HAT]); raise AssertionError('changed clothes must be refused')
    except Bad as e: print('real painting with changed clothes refused:', e)
    print('PASS')

if __name__ == '__main__':
    if sys.argv[1:2] == ['--self-test']: self_test(*sys.argv[2:3]); sys.exit()
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); c = p.add_subparsers(dest='do', required=True)
    for k in ('check', 'import'): c.add_parser(k).add_argument('paths', nargs='+')
    q = c.add_parser('approve'); q.add_argument('name'); q.add_argument('--by', required=True); q.add_argument('--accept-warnings', action='store_true')
    q = c.add_parser('reject'); q.add_argument('name'); q.add_argument('--why', required=True); q = c.add_parser('integrate'); q.add_argument('names', nargs='*'); q.add_argument('--all', action='store_true'); c.add_parser('status'); o = p.parse_args()
    if o.do in ('check', 'import'): sys.exit(run(o.paths, o.do == 'check'))
    if o.do == 'approve': approve(o.name, o.by, o.accept_warnings)
    if o.do == 'reject': reject(o.name, o.why)
    if o.do == 'integrate': integrate([n for n, e in load_status().items() if e['status'] == 'approved' and not e.get('integrated')] if o.all else o.names)
    if o.do == 'status':
        jobs, saved, reg = queue(), load_status(), read_registry()[1]
        for n in [*saved, *(n for n in jobs if n not in saved and in_game(jobs[n], None, reg))]: print(f"{saved[n]['status'] if n in saved else 'no record':18} {n}{'  (in the game)' if n in jobs and in_game(jobs[n], saved.get(n), reg) else ''}")
