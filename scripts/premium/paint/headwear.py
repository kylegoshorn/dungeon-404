"""Headwear for one character, in that character's measurements and light.
Usage: python headwear.py <crown|propeller|wizard|tophat|pirate|cap> <head> <out.png> [scale] [samples]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from b3d import *
from heads import POSE
item, who, out = sys.argv[1:4]; SC = float(sys.argv[4]) if len(sys.argv) > 4 else 3; SPP = int(sys.argv[5]) if len(sys.argv) > 5 else 64
C = dict(POSE[who]); C.update(yaw=3) if (item, who) == ('propeller', 'item') else None   # the treasure faces us, as on today's picture
n_, ry, TOP, TALL = C['n'], C['ry'], C['top'], C['tall']
# hats with a brim lean back a little, so the brim frames the face instead of covering it
PITCH = {'crown': 6, 'propeller': 6, 'wizard': -10, 'cap': -10, 'tophat': -4, 'pirate': 2}[item]
if who == 'item': PITCH = 13
def ring(t): c, s = math.cos(t), math.sin(t); r = (abs(c) ** n_ + abs(s) ** n_) ** (-1 / n_); return r * c, r * s * ry
def circle(t, k): x, y = ring(t); return x * (1 - k) + math.cos(t) * k, y * (1 - k) + math.sin(t) * ry * k   # from the shape of the head to a round hat
def grid(f, nu, nv, m, closed=True, **kw):
    w = nu if closed else nu + 1; return mesh('g', [f(i / nu, j / nv) for j in range(nv + 1) for i in range(w)], [(j * w + i, j * w + (i + 1) % w, (j + 1) * w + (i + 1) % w, (j + 1) * w + i) for j in range(nv) for i in range(nu)], m, **kw)
def loop(f, r, m, k=200, seg=12): return tube('loop', [Vector(f(2 * math.pi * i / k)) for i in range(k)], r, m, closed=True, seg=seg)
def octa(p, n, a, b, c, m):
    o = mesh('gem', [(a, 0, 0), (0, b, 0), (-a, 0, 0), (0, -b, 0), (a * .5, b * .5, c), (-a * .5, b * .5, c), (-a * .5, -b * .5, c), (a * .5, -b * .5, c)], [(0, 1, 4), (1, 5, 4), (1, 2, 5), (2, 6, 5), (2, 3, 6), (3, 7, 6), (3, 0, 7), (0, 4, 7), (4, 5, 6, 7)], m, smooth=False); onto(o, p, n)
    s = 1.28; q = [Vector((a * s, 0, 0)), Vector((0, b * s, 0)), Vector((-a * s, 0, 0)), Vector((0, -b * s, 0))]; P = [q[i].lerp(q[(i + 1) % 4], k / 8) for i in range(4) for k in range(8)]; f = tube('bezel', P, min(a, b) * .20, GOLD, closed=True, seg=8); onto(f, p, n)
AMBER = mat('amber', (.78, .150, .006), 0, .05, (1, .34, .030), 0, 3.2, emit=.26); VIOLET = mat('violet', (.38, .05, .95), 0, .07, None, 0, 1, emit=1.1); ROYAL = mat('royal', (.60, .32, .075), .92, .24, (.98, .64, .22), .10, 5); THREAD = mat('thread', (.90, .60, .20), .7, .34, (1, .80, .40), .3, 30)
F = -math.pi / 2   # front
def crown(peaks, base, high, front, flare, sharp):
    def T(t): u = (t - F) / (2 * math.pi) * peaks; k = round(u); d = abs(u - k) * 2; return base + ((front if k % peaks == 0 else high) - base) * (1 - d) ** sharp
    def wall(t, z, off=0): x, y = ring(t); r = 1 + flare * z + off; return Vector((x * r, y * r, z))
    grid(lambda a, v: wall(F + a * 2 * math.pi, v * T(F + a * 2 * math.pi)), peaks * 28, 24, ROYAL, solid=.055, sub=1)
    loop(lambda t: wall(t, .0, .02), .050, ROYAL); loop(lambda t: wall(t, .25, .022), .032, ROYAL); loop(lambda t: wall(t, .055, .03), .014, ROYAL)
    def nrm(t): e = .01; a, b = wall(t + e, .2), wall(t - e, .2); d = a - b; n = Vector((d.y, -d.x, 0)).normalized(); return n if n.dot(wall(t, .2) * Vector((1, 1, 0)) if False else Vector((*ring(t), 0))) > 0 else -n
    edge = [wall(F + 2 * math.pi * i / (peaks * 40), T(F + 2 * math.pi * i / (peaks * 40)), .0) for i in range(peaks * 40)]; tube('rim', edge, .022, GOLD, closed=True, seg=10)
    return T, wall, nrm
if item == 'crown':
    T, wall, nrm = crown(8, .36, .92, 1.16, .20, 1.75)
    for k in range(8):
        t = F + k * math.pi / 4; n = nrm(t); octa(wall(t, T(t) - .02, .02), n + Vector((0, 0, .1)), .075, .115, .05, AMBER); octa(wall(t, .47, .045), n, .10 if k else .125, .135 if k else .19, .06, AMBER); octa(wall(t, .135, .06), n, .105 if k % 2 == 0 else .06, .055 if k % 2 == 0 else .07, .045, AMBER)
        for o in (-.20, .20): ball(wall(t + o, .135, .06), .030, GOLD)
        t2 = t + math.pi / 8; octa(wall(t2, .135, .06), nrm(t2), .05, .065, .04, AMBER)
        for sg in (-1, 1):  # a small spiral on both sides of each stone, on the metal
            L = [(.30, .315), (.24, .318)] + [(.185 + .056 * (1 - i / 40 * .85) * math.cos(-math.pi / 2 - i / 40 * 9.4), .385 + .062 * (1 - i / 40 * .85) * math.sin(-math.pi / 2 - i / 40 * 9.4)) for i in range(41)]
            tube('scroll', [wall(t + sg * a, z, .035) for a, z in L], lambda q: .013 - .005 * q, GOLD, seg=8)
elif item == 'propeller':
    T, wall, nrm = crown(6, .34, .70, .80, .16, 1.35)
    for k in range(6):
        t = F + k * math.pi / 3; n = nrm(t); ball(wall(t, T(t) + .05, .01), .088, ROYAL); octa(wall(t, .40, .045), n, .085 if k else .11, .13 if k else .17, .055, AMBER)
        for o in (-.36, .36): ball(wall(t + o, .14, .05), .034, GOLD)
        octa(wall(t + math.pi / 6, .14, .055), nrm(t + math.pi / 6), .05, .07, .04, AMBER)
    A = max(.62, TOP + .20); UP, SPAN, BROAD = (.42, 1.04, 1) if who == 'item' else (1.35, 1.55, 1.80) if who == 'robot' else (.66, 1.34, 1.45)   # worn, the propeller is as commanding as on the inventory picture; the robot's sits on a tall mast like the antenna, so it cannot be mistaken for the other crown
    for k in range(4):
        a = F + math.pi / 4 + k * math.pi / 2; x, y = ring(a); tube('arch', catmull([(x * .93, y * .93, .20), (x * .95, y * .95, A * .62), (x * .66, y * .66, A * .96), (0, 0, A + .05)], 12), .042, ROYAL, seg=14)
    ball(Vector((0, 0, A + .10)), .135, ROYAL); tube('shaft', [Vector((0, 0, A + .1 + UP * i / 6)) for i in range(7)], .055, BRASS, seg=24); tube('hub', [Vector((0, 0, A + UP + .02 + .16 * i / 4)) for i in range(5)], .105, ROYAL, seg=28); ball(Vector((0, 0, A + UP + .24)), .085 * BROAD ** .5, ROYAL)
    def wide(u): return BROAD * (.050 + .165 * min(1, max(0, (u - .06) / .60)) ** .9 * (1.5 - .5 * min(1, max(0, (u - .06) / .60)))) * (math.sqrt(max(0, 1 - ((u - .72) / .28) ** 2)) if u > .72 else 1)   # slim at the hub, broad and round at the end
    LEAF = mat('leaf', (.62, .35, .095), .80, .30, (1, .70, .28), .12, 5)
    for sg in (-1, 1):
        def blade(u, v, up=0):
            w = wide(u) * (v - .5) * 2; tw = .62 - .22 * u; k = .20 * (wide(u) ** 2 - w * w) + up; return Vector((sg * (.06 + SPAN * u), (w * math.cos(tw) - k * math.sin(tw)) * sg, A + UP + .10 + w * math.sin(tw) + k * math.cos(tw)))   # twisted like a real propeller, and slightly arched
        grid(lambda u, v: blade(1 - (1 - u) ** 2 * .9999, v), 44, 10, LEAF, closed=False, solid=.030, sub=1)
        E_ = [blade(1 - (1 - i / 60) ** 2 * .9999, 1) for i in range(61)] + [blade(1 - (i / 60) ** 2 * .9999, 0) for i in range(1, 61)]; tube('edge', E_, .020, GOLD, seg=10)
        tube('rib', [blade(.10 + .62 * i / 40, .5, .022 * sg) for i in range(41)], lambda q: .020 * (1 - .75 * q), GOLD, seg=10)
elif item == 'wizard':   # today's hat: heavy violet velvet in deep folds, steel band with a crystal medallion, gold embroidery
    def nap(nt, b, tc): s = N(nt, 'ShaderNodeTexNoise', Scale=60, Detail=3); nt.links.new(tc.outputs['Object'], s.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=.14, Distance=.01); nt.links.new(s.outputs['Fac'], q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
    VELVET = mat('velvet', (.040, .0035, .140), 0, .66, (.110, .011, .33), 0, 1.8, .50, extra=nap); UNDER = mat('under', (.095, .008, .25), 0, .62, (.21, .020, .46), 0, 2.2, .3, extra=nap); STEEL = mat('steel', (.13, .125, .16), .88, .34, (.36, .34, .42), .22, 7); STITCH = mat('stitch', (.80, .39, .070), .72, .34, (1, .64, .20), .35, 34, 0, .07)
    k = TALL; sp = catmull([(0, 0, 0), (-.03, 0, .48 * k), (-.05, .02, .96 * k), (.03, .02, 1.42 * k), (.27, .01, 1.80 * k), (.60, -.01, 1.84 * k), (.86, -.04, 1.58 * k), (.90, -.07, 1.24 * k), (.76, -.10, 1.05 * k), (.62, -.12, 1.13 * k), (.64, -.13, 1.27 * k)], 14); n = len(sp); Tn, A = frame(sp)
    sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))
    yw = math.radians(C['yaw']); right = Vector((math.cos(yw), -math.sin(yw), 0)); PROF = [.90, .735, .545, .385, .270, .190, .135, .098, .070, .046, .016]   # slender, as on the item
    def rad(s): x = s * 10; i = min(9, int(x)); f = x - i; p = [PROF[max(0, min(10, i + o))] for o in (-1, 0, 1, 2)]; return .5 * (2 * p[1] + (p[2] - p[0]) * f + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * f ** 3)
    def fold(s, q, g):   # the cloth heaps up on the inside of the bend (g = 1) and is pulled tight on the outside (g = 0): round folds with sharp valleys
        w = sm(.105, .15, s); a = abs(math.sin(s * 37 + 1.1 * math.sin(q + .6) + .5 * math.sin(2 * q + 1.3))) ** .66; b = abs(math.sin(q * 2 + s * 13 + .9 * math.sin(s * 21))) ** .72
        return w * ((a - .62) * (.07 + .30 * g ** 1.4) * (1 - .55 * sm(.50, .80, s)) + (b - .60) * .17 * (1 - .6 * sm(.5, .8, s)) + .06 * noise.noise(Vector((math.cos(q) * 1.6, math.sin(q) * 1.6, s * 14 + 3))))
    def surf(s, q, off=0):
        x = s * (n - 1); i = min(n - 2, int(x)); f = x - i; p = sp[i].lerp(sp[i + 1], f); a = A[i].lerp(A[i + 1], f).normalized(); b = Tn[i].cross(a).normalized(); d = a * math.cos(q) + b * math.sin(q); return p + d * (rad(s) * (1 + fold(s, q, .5 + .5 * max(-1, min(1, d.dot(right))))) + off), d
    grid(lambda a, v: surf(.035 + .965 * v, a * 2 * math.pi)[0], 240, 420, VELVET)
    R1 = 1.62
    def brim(r, q): return Vector((r * math.cos(q) * 1.06, r * math.sin(q) * .96, -.02 + .34 * max(0, (r - .8) / .8) ** 1.7 * (.62 * math.cos(2 * q + .15) + .26 * math.sin(5 * q) + .22) + .022 * math.sin(11 * q + 1) * max(0, (r - .9) / .7) + .19 * max(0, (r - .8) / .8) ** 1.4 * max(0, math.cos(q - F + math.radians(C['yaw'] * .7))) ** 1.6))
    up_, dn = Vector((0, 0, .034)), Vector((0, 0, -.042))
    grid(lambda a, v: brim(.72 + (R1 - .72) * v, a * 2 * math.pi), 220, 28, VELVET, solid=.05, sub=1); grid(lambda a, v: brim(.001 + (R1 - .021) * v, a * 2 * math.pi) - Vector((0, 0, .032)), 220, 34, UNDER)
    loop(lambda q: brim(R1 + .01, q), .040, GOLD)
    for o in (up_, dn): grid(lambda a, v: brim(R1 - .125 + .125 * v, a * 2 * math.pi) + o, 260, 4, STITCH); loop(lambda q: brim(R1 - .125, q) + o, .017, GOLD, seg=8, k=260)
    def onbrim(r, q, o, f=1.25): return brim(r, q) + o * f
    def bstar(r, q, o, size):
        e = brim(r + .03, q) - brim(r - .03, q); f = brim(r, q + .03) - brim(r, q - .03); m = e.cross(f); m = m if m.z * o.z > 0 else -m; star(onbrim(r, q, o), m, size, STITCH, 4, .30, .020); star(onbrim(r, q, o, 1.8), m, size * .50, VELVET if o is up_ else UNDER, 4, .34, .016)
    for o in (up_, dn):   # one row of arches, a star under each
        loop(lambda q: onbrim(R1 - .15 - .30 * abs(math.sin(4.5 * q + .7)) ** .80, q, o), .015, STITCH, k=360, seg=8)
        for i in range(9): bstar(R1 - .335, (i + .5) * 2 * math.pi / 9 - .7 / 4.5, o, .100 if o is up_ else .082)
    def side(deg): v = Vector((math.sin(math.radians(deg)), -math.cos(math.radians(deg)), 0)); return max([i * math.pi / 360 for i in range(720)], key=lambda q: surf(.06, q)[1].dot(v))
    QV, QF = side(-C['yaw']), side(-C['yaw'] * .45)   # towards the viewer; towards the face, a little turned to the viewer
    turn = 1 if (surf(.06, QV + .4)[0] - surf(.06, QV)[0]).dot(right) > 0 else -1; at_ = lambda s, q, off=0: surf(s, QV + turn * q, off); of_ = lambda s, q, off=0: surf(s, QF + turn * q, off)   # q > 0: to the right in the picture
    BAND = .120; grid(lambda a, v: surf(.036 + (BAND - .036) * v, a * 2 * math.pi, .045)[0], 160, 6, STEEL, solid=.045)
    for z, r in ((.036, .026), (BAND, .026)): loop(lambda q: surf(z, q, .062)[0], r, BRASS)
    for z in (.052, BAND - .016): loop(lambda q: surf(z, q, .070)[0], .012, STEEL)
    for q in (.95, 1.75, -.95, -1.75, 2.7, -2.7):   # rivets and glowing slots
        p, d = of_(.080, q, .075); ball(p, .046, GOLD)
        L = [of_(.080, q + .17 + .36 * t / 8, .074)[0] for t in range(9)]; tube('slot', L, .024, VIOLET, seg=10); tube('slotrim', [of_(.080 + .0095 * math.sin(2 * math.pi * t / 48) , q + .35 - .235 * math.cos(2 * math.pi * t / 48), .076)[0] for t in range(48)], .011, STEEL, seg=8, closed=True)
    p, d = of_(.098, 0, .115); d = (d + Vector((0, 0, .05))).normalized()   # medallion
    def disc(r, h, m, o): c = [(r * math.cos(2 * math.pi * i / 64), r * math.sin(2 * math.pi * i / 64)) for i in range(64)]; onto(outline(c, h, m, .010), p + d * o, d)
    def rim(r, t, m, o): x = onto(tube('rim', [Vector((r * math.cos(2 * math.pi * i / 72), r * math.sin(2 * math.pi * i / 72), 0)) for i in range(72)], t, m, closed=True, seg=14), p + d * o, d)
    disc(.300, .05, STEEL, 0); rim(.300, .046, STEEL, .04); rim(.235, .020, GOLD, .055); disc(.225, .02, mat('glow', (.34, .035, .95), 0, .4, emit=.75), .035); star(p + d * .075, d, .385, GOLD, 4, .23, .050); star(p + d * .060, d, .24, STEEL, 4, .5, .04, spin=math.pi / 4); disc(.128, .03, DARK, .105); rim(.128, .018, GOLD, .125); octa(p + d * .125, d, .070, .125, .075, VIOLET)
    def vine(P, r=.021, gap=.0085):   # embroidered double line that follows the folds
        L = catmull([(a, b, 0) for a, b in P], 14); m = len(L)
        for g in (-gap, gap): tube('vine', [at_(L[i].x + g * math.sin(math.pi * min(1, i / (m - 1) * 1.02)), L[i].y, .016)[0] for i in range(m)], lambda u: r * (.55 + .45 * math.sin(math.pi * u)), STITCH, seg=8)
    vine([(.125, -1.35), (.165, -.85), (.225, -.35), (.255, .15), (.235, .70), (.195, 1.25)], .019, .007); vine([(.125, .92), (.165, .62), (.205, .36), (.248, .22)], .015, .006); vine([(.250, .02), (.315, -.32), (.385, -.40), (.445, -.05), (.480, .55)], .015, .006); vine([(.185, -.66), (.270, -.98), (.345, -.82), (.392, -.42)], .012, .005)
    for z, q, r in ((.178, -.12, .150), (.330, .16, .125), (.255, -1.10, .07), (.300, .85, .06), (.435, .45, .05), (.150, 1.15, .06)): p, d = at_(z, q, .030); star(p, d, r, STITCH, 4, .28, .026); star(p + d * .018, d, r * .50, VELVET, 4, .32, .018)
elif item == 'cap':   # The Original Thinking Cap: the design of objects3d.py on a brim that fits a head
    def nap(nt, b, tc): s = N(nt, 'ShaderNodeTexNoise', Scale=60, Detail=3); nt.links.new(tc.outputs['Object'], s.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=.12, Distance=.01); nt.links.new(s.outputs['Fac'], q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
    VELVET = mat('velvet', (.0030, .0110, .098), 0, .78, (.008, .028, .20), 0, 1.6, .28, extra=nap); UNDER = mat('under', (.020, .012, .085), 0, .7, (.04, .025, .15), 0, 3); SAPP = mat('sapphire', (.02, .10, .75), 0, .06, None, 0, 1, 0, .5); PEARL = mat('pearl', (.55, .75, 1), .1, .18, (.85, .92, 1), .1, 3)
    k = TALL; sp = catmull([(0, 0, 0), (-.03, 0, .5 * k), (-.02, .02, 1.02 * k), (.10, .02, 1.46 * k), (.40, .02, 1.76 * k), (.78, 0, 1.78 * k), (1.02, -.02, 1.58 * k), (1.06, -.04, 1.38 * k)], 14); n = len(sp); Tn, A = frame(sp)
    def rad(s): return .90 * (1 - s) ** .92 * (1 + .055 * math.sin(s * 24 + 1) * min(1, max(0, (s - .16) * 7))) + .045
    def surf(s, q, off=0):
        x = s * (n - 1); i = min(n - 2, int(x)); f = x - i; p = sp[i].lerp(sp[i + 1], f); a = A[i].lerp(A[i + 1], f).normalized(); b = Tn[i].cross(a).normalized(); r = rad(s) * (1 + .10 * min(1, max(0, (s - .16) * 7)) * noise.noise(Vector((math.cos(q) * 1.5, math.sin(q) * 1.5, s * 9 + 3)))); d = a * math.cos(q) + b * math.sin(q); return p + d * (r + off), d
    grid(lambda a, v: surf(v, a * 2 * math.pi)[0], 96, 150, VELVET); R1 = 1.56
    def brim(r, q): return Vector((r * math.cos(q) * 1.06, r * math.sin(q) * .96, -.02 + .32 * max(0, (r - .8) / .8) ** 1.7 * (.62 * math.cos(2 * q + .15) + .22 * math.sin(5 * q) + .22) + .25 * max(0, (r - .8) / .8) ** 1.4 * max(0, math.cos(q - F + math.radians(C['yaw'] * .7))) ** 1.6))
    grid(lambda a, v: brim(.72 + (R1 - .72) * v, a * 2 * math.pi), 180, 24, VELVET, solid=.05, sub=1); grid(lambda a, v: brim(.03 + (R1 - .05) * v, a * 2 * math.pi) - Vector((0, 0, .032)), 180, 30, UNDER)
    loop(lambda q: brim(R1 + .01, q), .038, GOLD); loop(lambda q: brim(R1 - .13, q) + Vector((0, 0, .03)), .013, THREAD, seg=8); loop(lambda q: brim(R1 - .13, q) - Vector((0, 0, .04)), .013, THREAD, seg=8)
    grid(lambda a, v: surf(.02 + .15 * v, a * 2 * math.pi, .040)[0], 96, 4, BRASS, solid=.04); loop(lambda q: surf(.020, q, .068)[0], .028, GOLD); loop(lambda q: surf(.170, q, .062)[0], .026, GOLD)
    Q0 = next(q for q in [i * math.pi / 180 for i in range(360)] if surf(.09, q)[1].dot(Vector((math.sin(math.radians(C['yaw'])), -math.cos(math.radians(C['yaw'])), 0))) > .998)   # the side that is seen
    for j, (q, r, t) in enumerate([(0, .27, 14), (.42, .18, 11), (-.46, .19, 11), (.74, .14, 9), (-.80, .14, 9), (1.02, .11, 9), (-1.08, .11, 9)]): p, d = surf(.094, Q0 + q, .075 + .012 * (j % 2)); gear(p, d + Vector((0, 0, .10)), r, t, GOLD if j % 2 == 0 else BRASS, .045, spin=j * .3, spokes=5 if r > .16 else 4)
    p, d = surf(.094, Q0, .14); ball(p, .080, SAPP)
    def th(P, r=.009): tube('th', [surf(s, Q0 + q, .012)[0] for s, q in P], r, THREAD, seg=8)
    C1 = [(.27, -.95), (.35, -.55), (.31, -.18), (.42, .10), (.38, .50), (.48, .85)]; C2 = [(.42, .10), (.55, .02), (.62, .42)]; C3 = [(.35, -.55), (.49, -.52), (.58, -.95)]
    for L in (C1, C2, C3):
        for a, b in zip(L, L[1:]): th([(a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12) for i in range(13)])
        for s, q in L: p, d = surf(s, Q0 + q, .010); star(p, d, .064, GOLD, 4, .30, .022)
    p, d = surf(.255, Q0 + .55, .012); star(p, d, .15, GOLD, 8, .50, .04)
    for i in range(22): s, q = rnd.uniform(.24, .8), rnd.uniform(-1.4, 1.4); p, d = surf(s, Q0 + q, .008); star(p, d, rnd.choice((.018, .024, .032)), GOLD, 4, .36, .012)
    Rm = Matrix.Rotation(math.radians(-12), 3, 'Y') @ Matrix.Rotation(math.radians(16), 3, 'X'); pt = lambda q: Vector((-.02, 0, 1.02 * k)) + Rm @ Vector((.98 * math.cos(q), .98 * math.sin(q), 0)); tube('orbit', [pt(2 * math.pi * i / 160) for i in range(160)], .017, GOLD, seg=10, closed=True)
    for q, r_, m_ in ((-2.2, .085, PEARL), (-.75, .062, VIOLET), (-2.95, .055, SAPP)): ball(pt(q), r_, m_); tube('pr', [pt(q) + Rm @ Vector((r_ * 1.5 * math.cos(a), r_ * 1.5 * math.sin(a), r_ * .4 * math.cos(a))) for a in [2 * math.pi * i / 40 for i in range(40)]], .009, GOLD, seg=8, closed=True)
    tip = sp[-1]; tube('fit', [tip + Vector((0, 0, .06 - .18 * i / 12)) for i in range(13)], lambda s: .085 + .018 * math.sin(s * 30) + .03 * s, BRASS, seg=32); tube('fit2', [tip + Vector((0, 0, -.11 - .05 * i / 4)) for i in range(5)], .13, GOLD, seg=32); c = tip + Vector((0, 0, -.36))
    GLASS = mat('glass', (1, .80, .40), 0, .04, trans=.92, emit=.22); ball(c, .215, GLASS, (1, 1, 1.08)); FIL = mat('fil', (1, .74, .30), emit=26); star(c + Vector((0, -.02, 0)), Vector((0, -1, 0)), .11, FIL, 5, .42, .04)
    for q in range(4): a = math.pi / 4 + q * math.pi / 2; tube('cage', [c + Vector((math.cos(a) * math.sin(t) * .24, math.sin(a) * math.sin(t) * .24, math.cos(t) * .26)) for t in [math.pi * i / 24 for i in range(25)]], .011, GOLD, seg=8)
    ball(c + Vector((0, 0, -.275)), .032, GOLD); pl = bpy.data.lights.new('bulb', 'POINT'); pl.energy = 26; pl.color = (1, .72, .32); pl.shadow_soft_size = .15; po = bpy.data.objects.new('bulb', pl); scn.collection.objects.link(po); po.location = c + Vector((-.05, -.40, 0))
elif item == 'tophat':
    def silk(nt, b, tc): s = N(nt, 'ShaderNodeTexNoise', Scale=9, Detail=5); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 9, .7); nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], s.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=.10, Distance=.02); nt.links.new(s.outputs['Fac'], q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal']); b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .22
    SILK = mat('silk', (.012, .011, .018), 0, .42, (.030, .026, .040), 0, 2, .25, extra=silk); SATIN = mat('satin', (.13, .018, .34), .1, .34, (.26, .05, .58), .06, 3, .3); UNDER = mat('under', (.022, .014, .035), 0, .55); h = 1.42 * TALL
    def rr(v): return .97 - .10 * math.sin(v * math.pi * .62) + .20 * v ** 3
    prof = [(rr(i / 30), h * i / 30) for i in range(31)] + [(rr(1) - .02, h + .028), (rr(1) - .07, h + .035), (rr(1) - .16, h + .005), (.45, h - .035), (.001, h - .04)]
    def side(a, v): i = v * (len(prof) - 1); j = min(len(prof) - 2, int(i)); f = i - j; r = prof[j][0] * (1 - f) + prof[j + 1][0] * f; z = prof[j][1] * (1 - f) + prof[j + 1][1] * f; q = a * 2 * math.pi; x, y = circle(q, 1); return Vector((x * r, y * r, z))
    grid(side, 128, len(prof) - 1, SILK); loop(lambda q: (*[c * (rr(1) - .01) for c in circle(q, 1)], h + .012), .018, SILK)
    def brim(r, q): return Vector((r * math.cos(q) * 1.04, r * math.sin(q) * .95, .30 * max(0, (r - 1) / .55) ** 1.8 * (math.cos(q) ** 2) - .06 * max(0, (r - 1) / .55) * math.sin(q) ** 2))
    R1 = 1.50; grid(lambda a, v: brim(.80 + (R1 - .80) * v, a * 2 * math.pi), 180, 20, SILK, solid=.045, sub=1); grid(lambda a, v: brim(.02 + (R1 - .04) * v, a * 2 * math.pi) - Vector((0, 0, .03)), 180, 30, UNDER); loop(lambda q: brim(R1, q), .036, SATIN)
    bw = .36
    grid(lambda a, v: Vector((*[c * (rr(v * bw / h) + .028 + .012 * math.sin(v * math.pi * 4 + math.sin(a * 40) * .3)) for c in circle(a * 2 * math.pi, 1)], .02 + bw * v)), 140, 14, SATIN, solid=.02); loop(lambda q: (*[c * (rr(.02) + .05) for c in circle(q, 1)], .035), .016, GOLD); loop(lambda q: (*[c * (rr(bw / h) + .045) for c in circle(q, 1)], bw + .02), .016, GOLD)
    qb = F + math.radians(-C['yaw'] + 34); n = Vector((math.cos(qb), math.sin(qb), 0)); p = n * (rr(.1) + .085) + Vector((0, 0, .125 + bw / 2)); X = Vector((-math.sin(qb), math.cos(qb), 0)); Z = Vector((0, 0, 1)); bwx, bh = .20, .235
    fr = [p + X * (bwx * sx) + Z * (bh * sz) - n * (.05 * (sx * sx)) for sx, sz in [(-1, -1), (-.4, -1.08), (0, -1), (.4, -1.08), (1, -1), (1.1, -.4), (1, 0), (1.1, .4), (1, 1), (.4, 1.08), (0, 1), (-.4, 1.08), (-1, 1), (-1.1, .4), (-1, 0), (-1.1, -.4)]]
    tube('buckle', catmull(fr, 6, True), .044, GOLD, closed=True, seg=14); tube('pin', [p + X * (bwx * s) + n * .02 for s in (-.9, -.3, .3, .95)], .024, GOLD, seg=10); octa(p + Z * bh * 1.08 + n * .03, n, .04, .05, .03, AMBER); octa(p - Z * bh * 1.05 + n * .05, n, .035, .04, .03, AMBER)
elif item == 'pirate':
    def hide(nt, b, tc): v = nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 26; nt.links.new(tc.outputs['Object'], v.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=.12, Distance=.012); nt.links.new(v.outputs['Distance'], q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
    HIDE = mat('hide', (.014, .012, .014), 0, .46, (.055, .038, .030), 0, 3, extra=hide); INNER = mat('inner', (.022, .013, .012), 0, .7); PLUME = mat('plume', (.105, .108, .135), 0, .50, (.30, .30, .37), .1, 14, .5)
    grid(lambda a, v: Vector((math.cos(a * 2 * math.pi) * .96 * math.cos(min(v, .9995) * math.pi / 2) ** .62, math.sin(a * 2 * math.pi) * ry * .96 * math.cos(min(v, .9995) * math.pi / 2) ** .62, 1.20 * math.sin(v * math.pi / 2))), 96, 48, HIDE)   # a round dome that only shows between the peaks
    def edge(q):
        a = math.atan2(math.sin(q), math.cos(q))
        if a <= 0: s = (a - F) / (math.pi / 2); return Vector((1.74 * math.sin(s * math.pi / 2) * (1 - .10 * (1 - abs(s))), -1.34 * math.cos(s * math.pi / 2) ** .8, 1.46 - .90 * math.exp(-(s / .23) ** 2) - 1.30 * abs(s) ** 2.1))
        s = (a - math.pi / 2) / (math.pi / 2); return Vector((-1.74 * math.sin(s * math.pi / 2), 1.62 * math.cos(s * math.pi / 2) ** .8, .12 + .55 * math.sin(abs(s) * math.pi) ** 2 * 1.0))
    def flap(a, v): q = a * 2 * math.pi - math.pi; b = Vector((math.cos(q) * .99, math.sin(q) * ry * .99, -.01)); e = edge(q); c = Vector((b.x * 1.42 + e.x * .22, b.y * 1.42 + e.y * .10, -.06 + .05 * e.z)); return b * (1 - v) ** 2 + c * 2 * v * (1 - v) + e * v * v
    grid(flap, 240, 26, HIDE, solid=.045, sub=1); B = [edge(-math.pi + 2 * math.pi * i / 260) for i in range(260)]; 
    def strand(k):   # a rope of three strands that really twist around each other
        P_ = []
        for i in range(260): d = (B[(i + 1) % 260] - B[i - 1]).normalized(); x_ = Vector((0, -1, 0)).cross(d).normalized(); y_ = d.cross(x_); t = 2 * math.pi * (i / 260 * 34 + k / 3); P_.append(B[i] + (x_ * math.cos(t) + y_ * math.sin(t)) * .036)
        return P_
    for k in range(3): tube('strand', strand(k), .040, GOLD, closed=True, seg=10)
    tube('line', [flap(i / 200, .84) + Vector((0, -.03, 0)) for i in range(8, 93)], .013, THREAD, seg=8)
    qa = .5 * (1 + .30) / 2 + .02; p = flap(.345, .72) + Vector((0, -.07, 0)); n = Vector((.25, -1, .12)).normalized(); ux = n.cross(Vector((0, 0, 1))).normalized(); uz = ux.cross(n).normalized(); disc = lambda r: [(r * math.cos(2 * math.pi * i / 36), r * math.sin(2 * math.pi * i / 36)) for i in range(36)]; around = lambda r, up: [p + n * up + (ux * math.cos(2 * math.pi * i / 48) + uz * math.sin(2 * math.pi * i / 48)) * r for i in range(48)]
    onto(outline(disc(.205), .05, GOLD, .015), p, n); tube('rim', around(.185, .055), .026, GOLD, closed=True, seg=10); tube('ring', around(.115, .055), .014, THREAD, closed=True, seg=8); ball(p + n * .035, .082, GOLD)   # a plain gold medallion with a ring and a boss
    # the slime's hat sits high: a shorter feather, so its tip stays in the picture
    hq = .88 if who.startswith('slime') else 1; Q = catmull([p + Vector((0, .02, 0)), p + Vector((.14, -.02, .42 * hq)), p + Vector((.42, -.02, .86 * hq)), p + Vector((.86, 0, 1.18 * hq))], 34); tube('quill', Q, lambda s: .022 * (1 - .8 * s), mat('quill', (.35, .30, .26), 0, .5), seg=8); m_ = len(Q)
    for i in range(10, m_ - 1):  # vane of the feather, from many thin barbs
        s = i / (m_ - 1); d = (Q[min(i + 1, m_ - 1)] - Q[i - 1]).normalized(); sd = Vector((d.z, 0, -d.x)); L = .33 * math.sin(min(1, .14 + s * .95) * math.pi * .93) ** .75 * (1 + .035 * math.sin(i * 1.9)) * (.62 if i in (44, 45, 71, 72) else 1); L = max(L, .03)
        for sg in (-1, 1): e = Q[i] + sd * sg * L + d * L * .95; c = Q[i] + sd * sg * L * .55 + d * L * .28; mesh('barb', [Q[i] - d * .03, Q[i] + d * .035, c + d * .05, e, c - d * .03], [(0, 1, 2, 4), (4, 2, 3)], PLUME, solid=.008)
if item in ('crown', 'propeller') and TOP > 0 and who != 'item':  # the head itself: invisible, but it hides what is behind it
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=(0, 0, 0)); o = bpy.context.object; o.scale = (.95, .95 * ry, TOP); o.is_holdout = True; bpy.context.view_layer.update()
root = bpy.data.objects.new('root', None); scn.collection.objects.link(root)
for o in list(scn.objects):
    if o is not root and o.parent is None: m = o.matrix_world.copy(); o.parent = root; o.matrix_basis = m if o.rotation_mode else m
root.matrix_world = Matrix.Rotation(math.radians(C['roll']), 4, 'Y') @ Matrix.Rotation(math.radians(PITCH), 4, 'X') @ Matrix.Rotation(math.radians(C['yaw']), 4, 'Z'); at = Vector((0, 0, .5))
light((-3.4, -2.8, 2.9), 2.2, 250, (1, .68, .30), at); light((1.2, -5.0, 1.2), 4.5, 95, (1, .82, .66), at)
if item in ('crown', 'propeller'): light((-.8, -5.5, -1.6), 6.5, 330, (1, .80, .50), at); light((-4.5, -4.5, .4), 3.5, 120, (1, .86, .60), at)   # gold needs something bright to mirror
if item == 'propeller': light((.5, 1.6, 5.4), 5.0, 190, (1, .82, .50), at)   # and the blades look up
light((1.2, -5.0, 1.2), 4.5, 1, (1, .82, .66), at); light((3.3, 2.0, 1.0), 1.6, 270, (.50, .25, 1), at); light((2.9, -.8, -1.0), 1.3, 42, (.52, .28, 1), at); light((-3.0, 2.8, 1.4), 1.5, 130, (1, .55, .16), at); light((-.6, -1.4, 4.6), 1.6, 60, (1, .86, .66), at)
r = C['rx']; x, y, w = C['crop']; ox, oy = C['cx'], C['cy'] - (4 if item in ('wizard', 'cap') and who.startswith('robot') else 0); cen = Vector(((x + w / 2 - ox) / r, 0, -(y + w / 2 - oy) / r)); render(out, int(w * SC), int(w * SC), cen, 0, w / r, SPP)
