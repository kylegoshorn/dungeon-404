"""How an accepted painting becomes game layers. Used by equip-import.py after all of its checks. Needs only NumPy and Pillow.

behind()     a cape goes on for a few pixels behind the body. Without that, both soft outlines meet and the page shines through as a thin line.
over_body()  the part of a cape that lies over the body, without holes where the cloth is as bright as what it covers.
hat_layer()  a hat painted on an approved headwear-ready head, cut out as the hat with the shaded hair under its rim, without skin. The head stays whole underneath: nothing looks cut flat while the
             hat is loading, and one hat fits every skin tone. The shadow of the hat on the skin is kept as transparent black.
ready_head() the approved head and its skin mask, listed with checksums in art-production/heads.json. No entry: the older way, with the head cut to fit."""
import hashlib, json, os
import numpy as np
from PIL import Image, ImageFilter
SIDES = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
def move(a, dy, dx):
    out = np.zeros_like(a); h, w = a.shape[:2]; out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = a[max(0, -dy):h + min(0, -dy), max(0, -dx):w + min(0, -dx)]; return out
def near(m, r): return np.asarray(Image.fromarray(m.astype('uint8') * 255).filter(ImageFilter.MaxFilter(2 * r + 1))) > 0
def behind(back, body, reach=4):
    """back, body: RGBA arrays on the canvas. Free cape stays as it is. Under the outline of the body the nearest free cape goes on, `reach` pixels deep; further in there is nothing."""
    covered = body[..., 3] >= 6; known = (back[..., 3] > 200) & ~covered; res = back.copy(); res[covered] = 0
    for _ in range(reach):
        total, n = np.zeros_like(res), np.zeros(known.shape)
        for i, (dy, dx) in enumerate(SIDES): k = move(known, dy, dx) * (1 if i < 4 else .7); total += move(res, dy, dx) * k[..., None]; n += k
        new = covered & ~known & (n > 0); res[new] = total[new] / n[new][..., None]; known |= new
    return res
def over_body(new, before, found, allowed, gap=8):
    """found: where the painting is clearly brighter or darker than the portrait. Gold cloth over a backpack of the same brightness is not found that way, and the backpack would show through.
    So gaps up to 2 * `gap` pixels wide between found places belong to the cape too, wherever the painting differs at all, and also on the soft outline of what the cape covers."""
    pre = lambda x: x[..., :3] * x[..., 3:] / 255; grow = lambda m, r, f: np.asarray(Image.fromarray(m.astype('uint8') * 255).filter(f(2 * r + 1))) > 0
    m = without_specks(found); inside = grow(grow(m, gap, ImageFilter.MaxFilter), gap, ImageFilter.MinFilter); other = np.abs(pre(new) - pre(before)).max(2) + np.abs(new[..., 3] - before[..., 3]) > 7
    soft = grow(inside | m, 3, ImageFilter.MaxFilter) & grow(before[..., 3] < 128, 2, ImageFilter.MaxFilter)   # without this, the outline of the backpack is a dashed line on the cape
    return m | ((inside | soft) & other & allowed & (before[..., 3] >= 6) & (new[..., 3] > 60))
def without_specks(m, least=40):
    """Groups of fewer than `least` connected pixels are noise of the painting, not part of the hat."""
    w = m.shape[1]; left = set(np.flatnonzero(m).tolist()); keep = np.zeros(m.size, bool); steps = [dy * w + dx for dy, dx in SIDES]
    while left:
        group = [left.pop()]
        for p in group:   # grows while it is read
            for s in steps:
                if p + s in left: left.remove(p + s); group.append(p + s)
        if len(group) >= least: keep[group] = True
    return keep.reshape(m.shape)
def hat_layer(new, head, skin):
    """new: the painting; head: the head it was painted on; skin: 0 to 1. Returns the hat alone, and where only its shadow falls on skin."""
    pre = lambda x: x[..., :3] * x[..., 3:] / 255
    m = without_specks(np.abs(pre(new) - pre(head)).max(2) + np.abs(new[..., 3] - head[..., 3]) > 7); m = np.asarray(Image.fromarray(m.astype('uint8') * 255).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))) > 0
    hat = new.copy(); hat[..., 3] *= m; r = (new[..., :3] + 4) / (head[..., :3] + 4); dark = np.median(r, 2); even = np.abs(r - dark[..., None]).max(2) / np.maximum(dark, .05)
    shade = (skin > .3) & m & (head[..., 3] > 200) & (new[..., 3] > 200) & (dark < 1.12) & (even < .38); hat[shade] = 0; hat[shade, 3] = np.clip(1 - dark[shade], 0, 1) * 255; return hat, shade
def painted_on(new, head, before, area):
    """Which head is this? Where the two heads differ, the painting shows one of them beside the hat."""
    d = lambda a, b: np.abs(a[..., :3] * a[..., 3:] / 255 - b[..., :3] * b[..., 3:] / 255).max(2) + np.abs(a[..., 3] - b[..., 3]); other = (d(head, before) > 40) & area; return ((d(new, head) < 12) & other).sum() > ((d(new, before) < 12) & other).sum()
def ready_head(work, pid):
    f = os.path.join(work, 'heads.json'); e = json.load(open(f)).get(pid) if os.path.exists(f) else None
    if not e: return None
    for k in ('head', 'skin'):
        if hashlib.sha256(open(os.path.join(work, e[k]), 'rb').read()).hexdigest() != e[k + 'Sha256']: raise ValueError(f'The approved {k} picture of {pid} was changed. See art-production/heads.json.')
    return np.asarray(Image.open(os.path.join(work, e['head'])).convert('RGBA'), float), np.asarray(Image.open(os.path.join(work, e['skin'])).convert('L'), float) / 255
