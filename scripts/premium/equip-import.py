"""Turn an approved painting of an equipped character into game layers, and check that the character itself did not change.

  python3 scripts/premium/equip-import.py <painting> <portrait id> <item id> headwear|accessory|tool [--out folder]
  python3 scripts/premium/equip-import.py --self-test

The painting is the whole canvas from inputs/<portrait>-canvas.png with the item painted on it, on transparency or on the
same flat blue. Written files: <item>.webp, <item>-back.webp and, for headwear, body.webp, plus a picture to look at.
Nothing is shown to students until a line is added by hand in src/lib/art/stage/equipped.ts.
"""
import os, sys, tempfile
import numpy as np
from PIL import Image
from equip_common import AT, KEY, ROOT, SIZE, on_key, portrait, zone
LIMIT = 9.0  # Average colour difference (0-255) allowed on the parts of the character that had to stay the same.

def cut_out(im):
    """Remove the flat blue. A purple rim light is bluish too, so only clearly blue pixels become see-through."""
    im = im.convert('RGBA').resize((SIZE, SIZE), Image.LANCZOS); a = np.asarray(im, float)
    if (a[..., 3] < 20).mean() > .2: return a
    rgb, key = a[..., :3], np.array(KEY, float); k = (rgb[..., 2] - rgb[..., :2].max(axis=2)) / (key[2] - max(key[:2])); k = np.clip((k - .45) / .45, 0, 1)
    keep = 1 - k; rgb = np.where(keep[..., None] > .02, (rgb - k[..., None] * key) / np.maximum(keep[..., None], .02), 0)
    return np.dstack([np.clip(rgb, 0, 255), keep * 255])

def shift(a, dx, dy):
    out = np.zeros_like(a); h, w = a.shape[:2]
    out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = a[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]; return out

def process(path, pid, kind):
    before, new = np.asarray(portrait(pid), float), cut_out(Image.open(path)); solid = before[..., 3] > 200
    z = zone(pid) if kind == 'headwear' else np.zeros((SIZE, SIZE)); same = solid & (z < .01)
    if kind != 'headwear': same &= np.arange(SIZE)[:, None] < AT[1] + 160  # the head must be the same person
    far = lambda a, st=4: np.abs(a[::st, ::st, :3] - before[::st, ::st, :3])[same[::st, ::st]].mean()
    best = min(((far(shift(new, x, y)), x, y) for x in range(-12, 13, 2) for y in range(-12, 13, 2)))
    best = min((far(shift(new, x, y)), x, y) for x in range(best[1] - 1, best[1] + 2) for y in range(best[2] - 1, best[2] + 2))
    drift, dx, dy = best; new = shift(new, dx, dy); files = {}
    if kind == 'headwear':
        front = new.copy(); front[..., 3] *= z; body = before.copy(); body[..., 3] *= 1 - zone(pid, grow=3); files = {'front': front, 'body': body}
    else:
        changed = np.abs(new[..., :3] - before[..., :3]).max(axis=2) * (new[..., 3] / 255) > 46
        front, back = new.copy(), new.copy(); front[..., 3] *= changed & (before[..., 3] > 128); back[..., 3] *= before[..., 3] < 250; files = {'front': front, 'back': back}
    return drift, (dx, dy), {k: Image.fromarray(v.astype('uint8')) for k, v in files.items() if (v[..., 3] > 30).sum() > 400}

def rebuild(pid, files):
    c = Image.new('RGBA', (SIZE, SIZE))
    for layer in (files.get('back'), files.get('body') or portrait(pid), files.get('front')):
        if layer: c.alpha_composite(layer)
    return c

def self_test():
    """Invented red shapes, moved 3 px and put on the blue: the importer must undo the shift, keep the character and find the layers."""
    from PIL import ImageDraw
    for pid in ('race-human-boy', 'race-robot-boy', 'race-raccoonfolk-boy', 'race-slime-boy'):
        want = portrait(pid); ImageDraw.Draw(want).ellipse((430, 150, 650, 330), fill=(180, 60, 40, 255)); z = zone(pid)[..., None]
        want = Image.fromarray((np.asarray(want, float) * (z > .5) + np.asarray(portrait(pid), float) * (z <= .5)).astype('uint8'))
        moved = Image.fromarray(shift(np.asarray(on_key(want)), 3, -2)); q = np.asarray(moved).copy(); q[(q == 0).all(axis=2)] = KEY
        with tempfile.TemporaryDirectory() as t:
            f = os.path.join(t, 'p.png'); Image.fromarray(q).save(f); drift, d, files = process(f, pid, 'headwear')
            wrong = portrait('race-ghost-boy' if pid != 'race-ghost-boy' else 'race-human-boy'); on_key(wrong).save(f); other = process(f, pid, 'headwear')[0]
        a, b = (np.asarray(on_key(x), float) for x in (rebuild(pid, files), want)); err = np.abs(a - b).mean()
        assert d == (-3, 2) and drift < 3 and err < 1.2, (pid, d, drift, err); assert other > LIMIT, ('another character must be refused', other)
        print(f'{pid}: shift undone {d}, character unchanged ({drift:.1f}), rebuilt picture differs by {err:.2f}; a different character is refused ({other:.0f})')
    print('PASS')

if __name__ == '__main__':
    if sys.argv[1:] == ['--self-test']: self_test(); sys.exit()
    path, pid, item, kind = sys.argv[1:5]; assert kind in ('headwear', 'accessory', 'tool')
    out = sys.argv[6] if sys.argv[5:6] == ['--out'] else os.path.join(ROOT, 'public/art/equipped', pid); os.makedirs(out, exist_ok=True)
    drift, d, files = process(path, pid, kind); print(f'moved by {d}, character difference {drift:.1f} (limit {LIMIT:.0f})')
    if drift > LIMIT: sys.exit('REFUSED: the character itself changed. Ask for the painting again; do not raise the limit.')
    names = {'front': item + '.webp', 'back': item + '-back.webp', 'body': 'body.webp'}
    for k, im in files.items():
        if k == 'body': im = im.crop((*AT, AT[0] + 768, AT[1] + 768))
        im.save(os.path.join(out, names[k]), quality=86, method=6, alpha_quality=95); print(names[k], os.path.getsize(os.path.join(out, names[k])) // 1024, 'KB')
    check = Image.new('RGBA', (SIZE * 2, SIZE), '#2b2540'); check.alpha_composite(portrait(pid)); check.alpha_composite(rebuild(pid, files), (SIZE, 0)); check.save(os.path.join(tempfile.gettempdir(), item + '-check.png'))
    print('Look at', os.path.join(tempfile.gettempdir(), item + '-check.png'), '- then, if it is approved, add it to EQUIPPED in src/lib/art/stage/equipped.ts')
