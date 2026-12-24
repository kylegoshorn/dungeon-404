"""Shared measurements for equipped paintings. The canvas is 1024 x 1024 with the 768 px portrait at (128, 224); see src/lib/art/stage/equipped.ts."""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
ART = os.path.join(ROOT, 'public/art/crawl'); SIZE, AT, KEY = 1024, (128, 224), (0, 60, 255)
PILOT = json.load(open(os.path.join(ROOT, 'scripts/premium/equip-pilot.json')))
def portrait(pid):
    c = Image.new('RGBA', (SIZE, SIZE)); c.paste(Image.open(os.path.join(ART, pid + '.webp')).convert('RGBA'), AT); return c
def on_key(im): b = Image.new('RGBA', im.size, KEY + (255,)); b.alpha_composite(im); return b.convert('RGB')
def zone(pid, soft=2, grow=0):
    """The part of the canvas that painted headwear may change: everything above the line in equip-pilot.json. grow > 0 moves the line up."""
    pts = [(x + AT[0], y + AT[1] - grow) for x, y in next(c for c in PILOT['characters'] if c['portrait'] == pid)['zone']]
    m = Image.new('L', (SIZE, SIZE), 0); ImageDraw.Draw(m).polygon([(0, 0), (0, pts[0][1])] + pts + [(SIZE, pts[-1][1]), (SIZE, 0)], fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(soft)), float) / 255
