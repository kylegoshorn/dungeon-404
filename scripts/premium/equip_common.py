"""Shared measurements for equipped paintings. The canvas is 1024 x 1024 with the 768 px portrait at (128, 224); see src/lib/art/stage/equipped.ts."""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
ART = os.path.join(ROOT, 'public/art/crawl'); SIZE, AT, KEY = 1024, (128, 224), (0, 60, 255)
PILOT = json.load(open(os.path.join(ROOT, 'scripts/premium/equip-pilot.json')))
SPEC = {c['portrait']: c for c in PILOT['characters']}
def portrait(pid):
    c = Image.new('RGBA', (SIZE, SIZE)); c.paste(Image.open(os.path.join(ART, pid + '.webp')).convert('RGBA'), AT); return c
def on_key(im): b = Image.new('RGBA', im.size, KEY + (255,)); b.alpha_composite(im); return b.convert('RGB')
def owner(pid):
    """The character whose measurements a portrait uses: itself, or the one that lists it under "also"."""
    return pid if pid in SPEC else next((p for p, c in SPEC.items() if pid in c['also']), None)
def area(pts, soft=0):
    m = Image.new('L', (SIZE, SIZE), 0); ImageDraw.Draw(m).polygon([(x + AT[0], y + AT[1]) for x, y in pts], fill=255)
    a = np.asarray(m.filter(ImageFilter.GaussianBlur(soft)) if soft else m, float) / 255; return np.where(a < .02, 0, a)
def zone(pid, soft=2, grow=0):
    """The part of the canvas that painted headwear may change: everything above the line in equip-pilot.json. grow > 0 moves the line up."""
    pts = [(x, y - grow) for x, y in SPEC[owner(pid)]['zone']]
    return area([(-AT[0], -AT[1]), (-AT[0], pts[0][1])] + pts + [(SIZE, pts[-1][1]), (SIZE, -AT[1])], soft)
def repaint(pid, slot):
    """Where a painting for this slot may change the picture (0 to 1), or None: nobody has drawn that boundary, so nothing can be ordered."""
    if owner(pid) is None: return None
    if slot == 'headwear': return zone(pid)
    if slot == 'back': return np.maximum(area(SPEC[owner(pid)]['back'], 2), np.asarray(portrait(pid))[..., 3] < 60)
    return None
