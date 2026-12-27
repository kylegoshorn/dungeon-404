"""A cape for one character: a long sheet behind the body and a mantle over the shoulders, rendered as two pictures of the whole 1024 canvas.
Usage: python cape.py <gold|violet> <human|humang|robot|raccoon|slime> <back.png> <front.png> [scale] [samples]
All curves are portrait pixels. L, R: left and right edge of the sheet from the shoulder down; H: its hem; NECK, HEM: upper and lower edge of the mantle; PIN: the clasp."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from b3d import *
kind, who, back, front = sys.argv[1:5]; SC = float(sys.argv[5]) if len(sys.argv) > 5 else 1; SPP = int(sys.argv[6]) if len(sys.argv) > 6 else 48
BODY = {
 'human':   dict(NECK=[(316, 189), (334, 195), (352, 204), (372, 215), (394, 229), (408, 234), (424, 226), (438, 213), (450, 208)], HEM=[(278, 262), (296, 272), (318, 274), (338, 263), (360, 255), (385, 250), (406, 248), (426, 253), (444, 262), (462, 278), (471, 285)], PIN=(407, 239), pack=(296, 250, 46)),
 'humang':  dict(NECK=[(322, 193), (339, 198), (356, 204), (376, 214), (399, 227), (414, 233), (428, 226), (440, 216), (450, 219)], HEM=[(286, 262), (304, 271), (324, 272), (344, 263), (366, 256), (390, 252), (412, 249), (431, 254), (447, 262), (460, 275), (466, 283)], PIN=(413, 239), pack=(301, 250, 46), COLLAR=[(320, 190), (450, 209)]),
 'robot':   dict(NECK=[(287, 223), (312, 219), (342, 223), (368, 231), (388, 236), (400, 238), (414, 234), (432, 222), (460, 226)], HEM=[(266, 295), (300, 281), (330, 269), (352, 260), (376, 255), (400, 250), (426, 255), (450, 261), (470, 281), (485, 297)], PIN=(400, 243), pack=None),
 'raccoon': dict(NECK=[(326, 244), (354, 258), (388, 271), (424, 280), (456, 285), (484, 283), (504, 276), (520, 268)], HEM=[(286, 312), (310, 294), (334, 282), (366, 287), (400, 296), (436, 313), (470, 329), (504, 341), (526, 347), (540, 350)], PIN=(462, 302), pack=(292, 280, 40)),
 'slime':   dict(NECK=[(216, 304), (270, 293), (330, 288), (390, 291), (440, 292), (490, 289), (524, 290), (548, 299)], HEM=[(153, 390), (195, 371), (240, 349), (290, 330), (330, 321), (430, 319), (500, 325), (540, 354), (570, 371), (598, 371)], PIN=(438, 305), pack=None),
}[who]
SHEET = {
 ('gold', 'human'):   dict(L=[(338, 197), (300, 184), (264, 204), (250, 290), (234, 400), (208, 520), (186, 606)], R=[(450, 207), (480, 250), (500, 330), (520, 430), (542, 530), (560, 600)], H=[(186, 606), (236, 634), (292, 612), (352, 640), (412, 616), (470, 640), (522, 612), (560, 600)]),
 ('gold', 'humang'):  dict(L=[(342, 199), (305, 187), (270, 206), (255, 290), (238, 400), (211, 520), (188, 606)], R=[(449, 214), (480, 254), (500, 332), (520, 430), (542, 530), (560, 600)], H=[(188, 606), (238, 634), (294, 612), (354, 640), (414, 616), (470, 640), (522, 612), (560, 600)]),
 ('gold', 'robot'):   dict(L=[(316, 218), (284, 226), (254, 300), (234, 420), (208, 540), (190, 618)], R=[(446, 220), (490, 246), (516, 340), (536, 440), (556, 540), (572, 612)], H=[(190, 618), (240, 644), (298, 622), (356, 650), (414, 626), (474, 650), (530, 622), (572, 612)]),
 ('gold', 'raccoon'): dict(L=[(328, 246), (288, 228), (240, 238), (206, 320), (168, 420), (120, 520), (84, 600)], R=[(520, 268), (556, 300), (584, 390), (604, 480), (628, 570), (646, 630)], H=[(84, 600), (150, 640), (230, 622), (310, 656), (400, 634), (490, 662), (580, 630), (646, 630)]),
 ('gold', 'slime'):   dict(L=[(216, 304), (160, 344), (92, 430), (44, 540), (6, 640), (-18, 700)], R=[(548, 299), (606, 350), (660, 450), (694, 560), (724, 640), (744, 700)], H=[(-18, 700), (70, 742), (180, 716), (290, 750), (400, 724), (520, 752), (640, 720), (744, 700)]),
 ('violet', 'human'):   dict(L=[(338, 197), (300, 184), (262, 206), (246, 290), (236, 390), (240, 490), (262, 590)], R=[(450, 207), (496, 232), (566, 290), (640, 330), (722, 336), (792, 300)], H=[(262, 590), (330, 634), (410, 640), (480, 606), (550, 596), (620, 530), (690, 480), (740, 390), (792, 300)]),
 ('violet', 'humang'):  dict(L=[(342, 199), (305, 187), (267, 208), (251, 290), (240, 390), (243, 490), (264, 590)], R=[(449, 214), (496, 236), (566, 292), (640, 331), (722, 336), (792, 300)], H=[(264, 590), (331, 634), (410, 640), (480, 606), (550, 596), (620, 530), (690, 480), (740, 390), (792, 300)]),
 ('violet', 'robot'):   dict(L=[(316, 218), (284, 224), (252, 300), (238, 400), (240, 500), (262, 602)], R=[(446, 220), (500, 236), (576, 296), (652, 338), (732, 344), (802, 310)], H=[(262, 602), (330, 644), (410, 650), (486, 616), (556, 604), (628, 540), (698, 488), (750, 400), (802, 310)]),
 ('violet', 'raccoon'): dict(L=[(328, 246), (288, 228), (238, 240), (206, 320), (180, 420), (170, 520), (186, 606)], R=[(520, 268), (570, 278), (640, 372), (710, 420), (772, 424), (828, 392)], H=[(186, 606), (270, 650), (370, 660), (460, 640), (550, 640), (640, 590), (712, 560), (772, 480), (828, 392)]),
 ('violet', 'slime'):   dict(L=[(216, 304), (160, 340), (92, 430), (50, 530), (34, 630), (52, 716)], R=[(548, 299), (610, 312), (680, 380), (738, 424), (796, 426), (844, 394)], H=[(52, 716), (160, 752), (280, 760), (400, 742), (520, 750), (640, 690), (724, 640), (788, 530), (844, 394)]),
}[kind, who]
def pt(p, d): return Vector((p[0] / 100, -d / 100, -p[1] / 100))   # d: towards the viewer, in pixels
def line(q, n=14): c = catmull([(x, y, 0) for x, y in q], n); return lambda t: c[-1] if t >= 1 else c[int(t * (len(c) - 1))].lerp(c[int(t * (len(c) - 1)) + 1], t * (len(c) - 1) % 1)
def weave(scale, k):
    def f(nt, b, tc): s = N(nt, 'ShaderNodeTexNoise', Scale=scale, Detail=4); nt.links.new(tc.outputs['Object'], s.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=k, Distance=.02); nt.links.new(s.outputs['Fac'], q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
    return f
if kind == 'gold':
    CLOTH = mat('satin', (.70, .43, .070), .30, .38, (.98, .74, .24), .28, 1.6, .30, extra=weave(26, .14)); LINING = mat('lining', (.105, .042, .008), .04, .54, (.215, .098, .020), .40, 1.6, .25, extra=weave(26, .16)); PLATE = CLOTH
else:
    CLOTH = mat('velvet', (.10, .012, .34), 0, .60, (.27, .045, .70), .55, 1.8, .45, extra=weave(16, .10)); LINING = mat('lining', (.024, .004, .085), 0, .62, (.070, .012, .21), .60, 1.6, .3, extra=weave(16, .10)); PLATE = CLOTH
TRIM = mat('trim', (.62, .30, .05), .55, .46, (.90, .52, .13), .2, 40) if kind == 'gold' else GOLD
GEM = mat('gem', (.34, .04, .95), 0, .06, (.62, .16, 1), .10, 5, emit=.9)
def grid(f, nu, nv, m, **kw): return mesh('g', [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)], [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)], m, **kw)
L, R, H = line(SHEET['L']), line(SHEET['R']), line(SHEET['H']); T0, T1, C0, C1 = L(0), R(0), H(0), H(1); W = abs(C1.x - C0.x); FOLDS = 5.5 if kind == 'gold' else 6.5
def torn(a):  # the loose ends of the violet cape
    if kind == 'gold': return 0
    u = a * 7.0 + .25 + .22 * math.sin(a * 11); t = u % 1; k = int(u); return ((1 - abs(t * 2 - 1.15) ** .8) * (20 + 34 * a) * (.55 + .75 * ((k * 37) % 10) / 10) + 5 * math.sin(a * 60)) - 10
def sheet(a, b, lift=0):
    p = L(b) * (1 - a) + R(b) * a + (T0 * (1 - a) + T1 * a) * (1 - b) + H(a) * b - (T0 * (1 - a) * (1 - b) + T1 * a * (1 - b) + C0 * (1 - a) * b + C1 * a * b)
    n_ = Vector((a * 3.1, b * 1.7, 4)); w = noise.noise(n_) * .5; ph = 2 * math.pi * (FOLDS * a + w + (.10 if kind == 'gold' else .30) * math.sin(b * 3 + a * 2)); g = b ** .75
    d = (W * (.070 if kind == 'gold' else .042) * math.sin(ph) + W * .016 * math.sin(ph * 2.3 + 1)) * g; s = W * .012 * math.cos(ph) * g; fl = torn(a) * b ** 10
    dirx, diry = (.35, 1) if kind == 'gold' else (.75, .66)
    edge = max(0, 1 - a / .11) + max(0, (a - .89) / .11); d += edge ** 1.5 * W * .045 * g + (W * .020 * min(1, edge * 3) * math.sin(2 * math.pi * (a * 19 + .35 * math.sin(b * 4))) * (.35 + .65 * g) if kind == 'gold' else 0) + lift - 60   # the edges turn towards the viewer
    if BODY['pack'] and b < .7: x, y, r = BODY['pack']; d += 46 * math.exp(-(((p.x - x) / r) ** 2 + ((p.y - y) / (r * 1.5)) ** 2))
    return pt((p.x + s + fl * dirx, p.y + fl * diry), d)
A = .150 if kind == 'gold' else .115
def build_back():
    grid(lambda a, b: sheet(A + (1 - 2 * A) * a, b), 260, 120, LINING, sub=0); grid(lambda a, b: sheet(A * a * 1.02, b, .4), 40, 120, CLOTH, solid=.02); grid(lambda a, b: sheet(1 - A * (1 - a) * 1.02, b, .4), 40, 120, CLOTH, solid=.02)
    tw = .030 if kind == 'gold' else .024
    for f in (lambda t: sheet(0, t, 1.5), lambda t: sheet(1, t, 1.5), lambda t: sheet(t, 1, 1.5)): tube('trim', [f(.02 + .98 * i / 220) if f is not None else 0 for i in range(221)], tw, TRIM, seg=8)
    if kind == 'gold': tube('line', [sheet(A + (1 - 2 * A) * i / 220, .955, 2) for i in range(221)], .010, TRIM, seg=6)
    else:
        for b_ in (.93,): tube('line', [sheet(i / 260, b_, 2) for i in range(261)], .013, GOLD, seg=6)
        for a_ in (.20, .50, .80):
            c = sheet(a_, .87, 4); d = .10; tube('mark', [c + Vector((-d * .7, 0, 0)), c + Vector((0, 0, d * 1.3)), c + Vector((d * .7, 0, 0)), c + Vector((0, 0, -d * 1.3))], .012, GOLD, closed=True, seg=6)
        # the high collar behind the head
        q0, q1 = BODY.get('COLLAR', (BODY['NECK'][0], BODY['NECK'][-1])); w_ = q1[0] - q0[0]
        def collar(a, b): x = q0[0] - 4 + (w_ + 8) * a; fx = (a - .5) * 2; return pt((x + fx * min(.22 * w_, 34) * b ** 1.2, q0[1] + (q1[1] - q0[1]) * a + 6 - (1 - .27 * (1 - abs(fx)) ** 2) * min(.44 * w_, 76) * b * (.62 + .38 * abs(fx) ** 2)), -30 + 34 * abs(fx) ** 2 - 20 * b)
        grid(collar, 60, 16, LINING, solid=.03); tube('ct', [collar(i / 80, 1) for i in range(81)], .026, GOLD, seg=8)
        for s in (0, 1): tube('cs', [collar(s, i / 20) for i in range(21)], .026, GOLD, seg=8)
K, M = line(BODY['NECK']), line(BODY['HEM']); hgt = abs(M(.5).y - K(.5).y); wid = abs(M(1).x - M(0).x)
def drape(s, v):   # satin laid in folds over both shoulders: they run along the mantle and gather at the clasp
    x, y = BODY['PIN']; c = min(range(201), key=lambda i: abs(((K(i / 200) + M(i / 200)) / 2).x - x)) / 200; q = min(1, abs(s - c) / .45); w = v + .16 * math.sin(s * 9 + 1) + .10 * noise.noise(Vector((s * 5, v * 2, 7)))
    return wid * (.030 * (.35 + .65 * q ** .6) * math.sin(2 * math.pi * (w * 2.6 + .15)) + .012 * math.sin(2 * math.pi * (w * 5.3 + s * 1.5)) * q) * math.sin(math.pi * min(1, v * .9 + .08)) ** .5
def mantle(s, v, lift=0):
    v *= .50 + .50 * min(1, min(s, 1 - s) / .16) ** .6   # rounded at both ends, not cut off straight
    p = K(s) * (1 - v) + M(s) * v; f = math.sin(math.pi * min(1, max(0, s * .94 + .03))); d = 30 + wid * .30 * f ** .7 + wid * .055 * math.sin(math.pi * min(1, v * .80 + .06)) + drape(s, v); return pt((p.x, p.y), d + lift)
def gem(p, a, b):
    o = mesh('gem', [(a, 0, 0), (0, b, 0), (-a, 0, 0), (0, -b, 0), (a * .5, b * .5, a * .6), (-a * .5, b * .5, a * .6), (-a * .5, -b * .5, a * .6), (a * .5, -b * .5, a * .6)], [(0, 1, 4), (1, 5, 4), (1, 2, 5), (2, 6, 5), (2, 3, 6), (3, 7, 6), (3, 0, 7), (0, 4, 7), (4, 5, 6, 7)], GEM, smooth=False); onto(o, p, Vector((0, -1, .12)))
    q = [Vector((a * 1.35, 0, 0)), Vector((0, b * 1.32, 0)), Vector((-a * 1.35, 0, 0)), Vector((0, -b * 1.32, 0))]; f = tube('bezel', [q[i].lerp(q[(i + 1) % 4], k / 8) for i in range(4) for k in range(8)], a * .26, GOLD, closed=True, seg=10); onto(f, p, Vector((0, -1, .12)))
def build_front():
    grid(lambda s, v: mantle(s, v), 260, 90, PLATE, solid=.03); t = .022 if who != 'slime' else .03
    tube('t1', [mantle(i / 200, 1, 1.5) for i in range(201)], t * 1.25, TRIM, seg=10); tube('t2', [mantle(i / 200, 0, 1.5) for i in range(201)], t, TRIM, seg=10)
    x, y = BODY['PIN']; s0 = min(range(201), key=lambda i: abs(((K(i / 200) + M(i / 200)) / 2).x - x)) / 200; g = max(.066, hgt / 100 * .37); c = mantle(s0, .5, 4) + Vector((0, -.05, 0)); gem(c, g, g * 1.45)
    for sg in (-1, 1):  # small wings of gold beside the clasp
        for k in range(3): u = [mantle(s0 + sg * (.026 + .050 * q / 8 * (1 - k * .22)) * (3.4 * hgt / wid + .35), .5 + (-.20 + .20 * k) * (1 + q / 14) , 3 + 2 * math.sin(q / 8 * math.pi)) for q in range(9)]; tube('leaf', u, lambda q: .024 * (1 - .75 * q), GOLD, seg=8)
        for q in ((.30,) if kind == 'gold' else (.20, .34)): s = s0 + sg * q; p = mantle(max(.03, min(.97, s)), .40, 2.5); ball(p, .024, GOLD)
def lights():
    at = Vector((3.9, 0, -3.6)); near = back == '-'   # the mantle lies closer to the lamps than the sheet, so it gets less light
    far = 1.9 if who == 'slime' else 1   # the Slime's cape is so wide that it would reach past the lamps: they stand further away
    def light(off, size, power, col, at): globals()['light'](tuple(c * far for c in off), size * far, power * far ** 2, col, at)
    light((.2, -7.5, .8), 3.2, (250 if kind == 'violet' else 460) if near else 560, (1, .68, .32), at); light((5.0, -10, -1.6), 8.0, 150, (1, .82, .66), at); light((9.2, 1.0, -1.5), 3.2, 640, (.50, .25, 1), at); light((8.6, -4.2, -6.0), 3.0, 130, (.52, .28, 1), at); light((-3.0, .6, -2.0), 3.0, 210, (1, .55, .16), at)
    if near: light((1.0, -9, -7.0), 5.0, 90 if kind == 'violet' else 200, (1, .76, .44), at)
n = int(1024 * SC); view = (Vector((3.84, 0, -2.88)), 0, 10.24)
(build_back if front == '-' else build_front)(); lights(); render(back if front == '-' else front, n, n, view[0], view[1], view[2], SPP)
