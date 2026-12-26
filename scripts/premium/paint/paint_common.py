import sys, os, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from equip_common import *
BG = (43, 37, 64)
# who: portrait, region of the 1024 canvas that is painted at 1024 px (portrait pixels x, y, width)
W = {'human': ('race-human-boy', (243, -112, 320)), 'robot': ('race-robot-boy', (226, -122, 320)), 'raccoon': ('race-raccoonfolk-boy', (214, -92, 330)), 'slime': ('race-slime-boy', (150, -168, 440))}
def region(who): p, (x, y, w) = W[who]; return p, (x + AT[0], y + AT[1], x + AT[0] + w, y + AT[1] + w), 1024 / w
def up(im, box): return im.crop(box).resize((1024, 1024), Image.LANCZOS)
def over(im, bg=BG): b = Image.new('RGBA', im.size, bg + (255,)); b.alpha_composite(im); return b.convert('RGB')
