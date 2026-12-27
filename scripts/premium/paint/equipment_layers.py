"""Called by skin.py equipment <out folder>: tone-free equipment layers for the human characters, with measurements. Prototype, not part of the game."""
import glob, json, os
import numpy as np, skin
from skin import ROOT, over, picture, pre, rgba
BEFORE = os.path.join(ROOT, 'art-production/backups')   # the capes as they were when Kyle approved this prototype. The importer now prepares hats and capes without skin itself (scripts/premium/layers.py)
def hats(who):
    """Hats painted on the headwear-ready head: {name: picture on the canvas}. The Thinking Cap has three sizes, waiting for a choice."""
    r = {os.path.basename(f).split('__')[1][:-4]: f for f in glob.glob(os.path.join(skin.PILOT, 'inbox', who + '__*.png'))}
    for s in 'ABC':
        f = os.path.join(ROOT, f'art-production/pilots/thinking-cap-sizes/{s}/inbox/{who}__item-the-thinking-cap.png')
        if os.path.exists(f): r[f'item-the-thinking-cap {s}'] = f
    return {k: rgba(v) for k, v in sorted(r.items())}
def capes(who): return {f.split('__')[1].split('/')[0]: os.path.join(f, 'art/equipped', who) for f in sorted(glob.glob(os.path.join(BEFORE, who + '__item-cape-*', '2026-12-27-approved')))}
def layers(who):
    b, m = skin.body(who, skin.OWN, True); o, om = skin.body(who, skin.OWN, False); res = {}
    for n, d in hats(who).items(): front, shade = skin.hat_layer(d, b, m); res[n] = dict(hat=front, shade=shade, painted=d)
    for n, at in capes(who).items(): back = rgba(os.path.join(at, n + '-back.webp')); res[n] = dict(back=skin.cape_back(back, o), front=rgba(os.path.join(at, n + '.webp')), old=back)
    return b, m, o, om, res
def orange(x, where):
    """Pixels in a layer that look like the skin of the painting, only where the body underneath is skin."""
    s = np.zeros(x.shape[:2]); s[skin.SPOT] = skin.mask(x[skin.SPOT], where); return s > .5
def main(out):
    facts = {}
    for who in skin.AREA:
        b, m, o, om, res = layers(who)
        for n, l in res.items():
            k = who + '__' + n.replace(' ', '-')
            if 'hat' in l:
                e = np.abs(pre(over(l['hat'], b)) - pre(l['painted'])).max(2); left = orange(l['hat'], who) & (m > .5) & ~l['shade']; f = dict(shadow_on_skin=int(l['shade'].sum()), skin_color_in_layer=int(left.sum()), rebuild_error_mean=round(float(e.mean()), 3), rebuild_pixels_over_24=int((e > 24).sum())); picture(l['hat']).save(os.path.join(out, k + '.webp'), quality=86, method=6, alpha_quality=95)
            else:
                edge = (o[..., 3] > 0) & (o[..., 3] < 250) & (l['old'][..., 3] > 0); f = dict(skin_color_behind_before=int((orange(np.where(edge[..., None], l['old'], 0), who) & (om > .3)).sum()), gap_before=int(gap(l['old'], o)), gap_now=int(gap(l['back'], o)))
                for part in ('back', 'front'): picture(l[part]).save(os.path.join(out, k + ('-back' if part == 'back' else '') + '.webp'), quality=86, method=6, alpha_quality=95)
            facts[k] = f; print(k, f)
    json.dump(facts, open(os.path.join(out, 'layers.json'), 'w'), indent=1)
def gap(back, o):
    """Pixels between body and cape where the background shines through."""
    a = over(o, back)[..., 3]; import cv2; near = lambda x: cv2.dilate(x.astype('uint8'), np.ones((5, 5))) > 0; return ((a < 225) & near((back[..., 3] > 240) & (o[..., 3] < 6)) & near(o[..., 3] > 250)).sum()
