"""Color and relief of the flag: crest with a dungeon gate, the diamond of the game, nine stars. No letters."""
import math, numpy as np; from PIL import Image, ImageDraw, ImageFilter
W, H = 2048, 1526; S = 2; g = Image.new('L', (W * S, H * S)); d = ImageDraw.Draw(g); dk = Image.new('L', g.size); e = ImageDraw.Draw(dk); vi = Image.new('L', g.size); v = ImageDraw.Draw(vi)
s = lambda P: [(x * S, y * S) for x, y in P]
def star(cx, cy, r, pts=5, k=.42, dr=d, rot=-math.pi / 2, fill=255): dr.polygon(s([(cx + (r if i % 2 == 0 else r * k) * math.cos(rot + math.pi * i / pts), cy + (r if i % 2 == 0 else r * k) * math.sin(rot + math.pi * i / pts)) for i in range(pts * 2)]), fill=fill)
def line(P, w, dr=d, fill=255): dr.line(s(P), fill=fill, width=int(w * S), joint='curve'); [dr.ellipse(((x - w / 2) * S, (y - w / 2) * S, (x + w / 2) * S, (y + w / 2) * S), fill=fill) for x, y in P]
def rect(m, w): line([(m, m), (W - m * .6, m), (W - m * .6, H - m), (m, H - m), (m, m)], w)
rect(70, 22); rect(112, 8)
for cx, cy, a in ((190, 190, 0), (190, H - 190, -90)):  # corner ornament
    for q in (0, 45, 90): t = math.radians(a + q); line([(cx - 40 * math.cos(math.radians(a + 45)), cy - 40 * math.sin(math.radians(a + 45))), (cx + 95 * math.cos(t), cy + 95 * math.sin(t))], 9); star(cx + 95 * math.cos(t), cy + 95 * math.sin(t), 24, 4, .4)
X, Y = 880, 775; Kc = 1.24; s0 = s
s = lambda P: s0([(X + (x - X) * Kc, Y + (y - Y) * Kc) for x, y in P])
line = lambda P, w, dr=d, fill=255: (dr.line(s(P), fill=fill, width=int(w * S * Kc), joint='curve'), [dr.ellipse(((x - w / 2 * Kc) * S, (y - w / 2 * Kc) * S, (x + w / 2 * Kc) * S, (y + w / 2 * Kc) * S), fill=fill) for x, y in [(X + (a - X) * Kc, Y + (b - Y) * Kc) for a, b in P]])
def shield(k): return [(X + k * x, Y + k * y) for x, y in [(-300, -300), (-150, -330), (0, -372), (150, -330), (300, -300), (300, 40), (268, 170), (200, 280), (110, 362), (0, 420), (-110, 362), (-200, 280), (-268, 170), (-300, 40)]]
d.polygon(s(shield(1.0)), fill=255); d.polygon(s(shield(.90)), fill=0); e.polygon(s(shield(.90)), fill=255); line(shield(.84) + [shield(.84)[0]], 7)
# gate: arch, bars, spikes, steps
def arch(w, h, y0): return [(X - w, y0)] + [(X - w * math.cos(t), y0 - h - w * math.sin(t)) for t in [math.pi * i / 40 for i in range(41)]] + [(X + w, y0)]
y0 = Y + 205; d.polygon(s(arch(172, 120, y0)), fill=255); d.polygon(s(arch(136, 120, y0)), fill=0)
for i in range(9): t = math.pi * (i + .5) / 9; x1, y1 = X - 138 * math.cos(t), y0 - 120 - 138 * math.sin(t); x2, y2 = X - 172 * math.cos(t), y0 - 120 - 172 * math.sin(t); line([(x1, y1), (x2, y2)], 7, fill=0)
for i in range(-2, 3): x = X + i * 50; top = y0 - 120 - math.sqrt(max(0, 136 ** 2 - (i * 50) ** 2)); line([(x, top), (x, y0 - 34)], 15); d.polygon(s([(x - 15, y0 - 40), (x + 15, y0 - 40), (x, y0 - 2)]), fill=255)
for y in (y0 - 175, y0 - 105): line([(X - 134, y), (X + 134, y)], 13)
for i, w in enumerate((205, 235)): d.rectangle(s([(X - w + i * 0, y0 + 8 + i * 30), (X + w, y0 + 28 + i * 30)]), fill=255)
d.polygon(s([(X, Y + 300), (X + 26, Y + 332), (X, Y + 366), (X - 26, Y + 332)]), fill=255)
# diamond of the game over the gate
c = Y - 218
for r, f in ((104, 255), (74, 0)): d.polygon(s([(X, c - r), (X + r, c), (X, c + r), (X - r, c)]), fill=f)
for r, f in ((56, 255), (40, 0)): d.polygon(s([(X, c - r), (X + r, c), (X, c + r), (X - r, c)]), fill=f)
v.ellipse(s([(X - 24, c - 24), (X + 24, c + 24)]), fill=255)
for sg in (-1, 1): x = X + sg * 222; line([(x, Y + 170), (x, Y + 40)], 16); d.polygon(s([(x - 26, Y + 40), (x + 26, Y + 40), (x + 16, Y + 8), (x - 16, Y + 8)]), fill=255); d.polygon(s([(x, Y - 78), (x + 26, Y - 26), (x + 16, Y + 2), (x - 16, Y + 2), (x - 26, Y - 26), (x - 8, Y - 40)]), fill=255)
n = 0
for i in range(9): t = math.radians(-198 + 216 * i / 8); star(X + 470 * math.cos(t), Y + 20 + 470 * math.sin(t), 74 if i == 4 else 62); n += 1
assert n == 9
for sg in (-1, 1):  # branches below the shield
    P = [(X + sg * (90 + 330 * math.sin(t)), Y + 470 - 250 * (1 - math.cos(t)) ) for t in [i * 1.25 / 14 for i in range(15)]]; line(P, 9)
    for i in range(2, 15, 2): x, y = P[i]; a = math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]); [d.polygon(s([(x, y), (x + 34 * math.cos(a + o * .75 - .2 * o), y + 34 * math.sin(a + o * .75 - .2 * o)), (x + 66 * math.cos(a + o * .55), y + 66 * math.sin(a + o * .55)), (x + 34 * math.cos(a + o * .2), y + 34 * math.sin(a + o * .2))]), fill=255) for o in (-1, 1)]
R = lambda im: np.asarray(im.resize((W, H), Image.LANCZOS), float) / 255
G, D, V = R(g), R(dk), R(vi); yy, xx = np.mgrid[0:H, 0:W]; rng = np.random.default_rng(3); weave = .5 + .25 * np.sin(xx * .9) + .25 * np.sin(yy * .9); stitch = .5 + .5 * np.sin((xx * .8 + yy * .55) * .62 + 1.4 * np.sin(yy * .021)); big = np.asarray(Image.fromarray((rng.random((24, 32)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC), float) / 255
purple = np.array([72, 18, 128]) * (.80 + .25 * big[..., None]) * (.90 + .16 * weave[..., None]); deep = np.array([30, 8, 62]); gold = np.array([246, 178, 70]) * (.62 + .50 * stitch[..., None]); col = purple * (1 - D[..., None] * .75) + deep * D[..., None] * .75; col = col * (1 - G[..., None]) + gold * G[..., None]; col = col * (1 - V[..., None]) + np.array([172, 92, 255]) * V[..., None]
Image.fromarray(col.clip(0, 255).astype('uint8')).save('flag_col.png')
soft = np.asarray(Image.fromarray(((G + V).clip(0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)), float) / 255; h = (.14 * weave + .52 * soft + .30 * (G + V).clip(0, 1) * (.45 + .55 * stitch)).clip(0, 1); Image.fromarray((np.dstack([h, G * .62, V]) * 255).astype('uint8')).save('flag_h.png')
