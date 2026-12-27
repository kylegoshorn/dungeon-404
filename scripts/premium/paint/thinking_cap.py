"""The Original Thinking Cap, built once and used twice: as the treasure (objects3d.py) and on the heads (headwear.py)."""
from b3d import *
def velvet(nt, b, tc):   # short pile: fine grain, and crushed places that catch the light
    s = N(nt, 'ShaderNodeTexNoise', Scale=75, Detail=4); nt.links.new(tc.outputs['Object'], s.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=.22, Distance=.012); nt.links.new(s.outputs['Fac'], q.inputs['Height']); w = N(nt, 'ShaderNodeTexNoise', Scale=5.5, Detail=5); nt.links.new(tc.outputs['Object'], w.inputs['Vector']); q2 = N(nt, 'ShaderNodeBump', Strength=.35, Distance=.07); nt.links.new(w.outputs['Fac'], q2.inputs['Height']); nt.links.new(q.outputs['Normal'], q2.inputs['Normal']); nt.links.new(q2.outputs['Normal'], b.inputs['Normal'])
VELVET = mat('velvet', (.0014, .0040, .050), 0, .72, (.0055, .017, .160), 0, 2.4, .62, extra=velvet); LINING = mat('lining', (.055, .02, .11), 0, .6, (.11, .045, .22), 0, 3, .4); THREAD = mat('thread', (.92, .58, .17), .75, .30, (1, .82, .42), .3, 30); ENAMEL = mat('enamel', (.004, .010, .085), .1, .12); SAPP = mat('sapphire', (.02, .10, .75), 0, .06, None, 0, 1, 0, .6)
sp = catmull([(0, 0, 0), (-.03, 0, .45), (-.10, 0, .92), (-.02, 0, 1.40), (.22, 0, 1.80), (.60, -.02, 1.98), (.95, -.04, 1.84), (1.10, -.05, 1.58)], 14); n = len(sp); T, A = frame(sp)
from heads import cap_size; SIZE_, BAND_ = cap_size()
def rad(s): return (.82 * (1 - s) ** .90 * (1 + .075 * math.sin(s * 27 + .8) * min(1, max(0, (s - .19) * 7))) + .045) * (1 + (BAND_ / SIZE_ - 1) * max(0, 1 - s / .42) ** 1.4)
seg = 160
def surf(s, q, off=0):
    x = s * (n - 1); i = min(n - 2, int(x)); f = x - i; p = sp[i].lerp(sp[i + 1], f); a = A[i].lerp(A[i + 1], f).normalized(); b = T[i].cross(a).normalized(); g = min(1, max(0, (s - .19) * 7)); c1 = Vector((math.cos(q) * 1.6, math.sin(q) * 1.6, s * 9))
    crease = abs(noise.noise(Vector((math.cos(q) * 1.3 + 5, math.sin(q) * 1.3, s * 13)))) ** .7; r = rad(s) * (1 + g * (.15 * noise.noise(c1) - .17 * max(0, .32 - crease) + .035 * math.sin(4 * q + s * 11))); d = a * math.cos(q) + b * math.sin(q); return p + d * (r + off), d
M_ = 260; vs = [surf(i / M_, 2 * math.pi * e / seg)[0] for i in range(M_ + 1) for e in range(seg)]; mesh('cone', vs, [(i * seg + e, i * seg + (e + 1) % seg, (i + 1) * seg + (e + 1) % seg, (i + 1) * seg + e) for i in range(M_) for e in range(seg)], VELVET)
# brim: soft waves, and tips on both sides that roll up into a curl
R0, R1 = 1.12, 1.56
def brim(r, q):
    w = max(0, abs(math.cos(q))) ** 22; rr = min(r, R0); z = -.05 + .10 * max(0, (rr - .75) / .85) ** 2 * (.55 * math.cos(2 * q) + .5 * math.sin(3 * q + .6)); t = max(0, r - R0) / (R1 - R0); L = (.36 + .92 * w) * t; k = .35 + 4.9 * w * (.55 + .75 * t); th = k * L
    dx, dz = math.sin(th) / k, (1 - math.cos(th)) / k; e = rr + dx; return Vector((e * math.cos(q) * 1.06, e * math.sin(q) * .98, z + dz + .035 * t * math.sin(5 * q + 1)))
nr = 60; E = 360; vs = [brim(.70 + (R1 - .70) * j / nr, 2 * math.pi * e / E) for j in range(nr + 1) for e in range(E)]; mesh('brim', vs, [(j * E + e, j * E + (e + 1) % E, (j + 1) * E + (e + 1) % E, (j + 1) * E + e) for j in range(nr) for e in range(E)], VELVET, solid=.045, sub=1)
def up(r, q): e = brim(r + .01, q) - brim(r - .01, q); f = brim(r, q + .01) - brim(r, q - .01); return e.cross(f).normalized()
tube('edge', [brim(R1 + .005, 2 * math.pi * e / 500) for e in range(500)], .036, GOLD, closed=True, seg=12); tube('edge2', [brim(R1 - .10, 2 * math.pi * e / 500) + up(R1 - .10, 2 * math.pi * e / 500) * .03 for e in range(500)], .012, THREAD, closed=True, seg=8)
# clockwork band: an open drum, two rails, a train of gears that rises above the rail, a clock without numerals in front
def bandring(z0, z1, off, m, name):
    vs = []; prof = [(z0, 0), (z0, off), (z1, off), (z1, 0)]
    for z, o in prof: vs += [surf(z, 2 * math.pi * e / seg, o)[0] for e in range(seg)]
    mesh(name, vs, [(i * seg + e, i * seg + (e + 1) % seg, ((i + 1) % 4) * seg + (e + 1) % seg, ((i + 1) % 4) * seg + e) for i in range(4) for e in range(seg)], m, bev=.008)
bandring(.022, .155, .035, mat('drum', (.050, .028, .020), .7, .45), 'band'); bandring(.010, .034, .082, GOLD, 'b1'); bandring(.146, .168, .078, GOLD, 'b2'); fr = -.05
for k, (q, h, r, t) in enumerate([(.44, .088, .185, 12), (-.44, .092, .195, 12), (.80, .070, .135, 9), (-.80, .108, .135, 9), (1.07, .100, .125, 9), (-1.06, .072, .125, 9), (1.33, .08, .12, 9), (-1.33, .10, .12, 9), (.62, .165, .10, 8), (-.65, .040, .09, 8)]):
    p, d = surf(h, fr + q, .080 + .020 * (k % 2)); gear(p, d + Vector((0, 0, .08)), r, t, GOLD if k % 2 == 0 else BRASS, .042, spin=k * .3, spokes=5 if r > .16 else 4); ball(p + d * .035, r * .17, SAPP if k in (0, 1) else GOLD)
p, d = surf(.092, fr, .115); d = (d + Vector((0, 0, .10))).normalized(); gear(p, d, .335, 18, GOLD, .05, spokes=8); X = Vector((0, 0, 1)).cross(d).normalized(); Y = d.cross(X).normalized(); at = lambda a, r, o=.05: p + X * math.sin(a) * r + Y * math.cos(a) * r + d * o
disc = mesh('dial', [at(2 * math.pi * i / 64, .225, .045) for i in range(64)], [tuple(range(63, -1, -1))], ENAMEL, smooth=False); tube('bez', [at(2 * math.pi * i / 80, .232, .050) for i in range(80)], .026, GOLD, closed=True, seg=12)
for i in range(12): tube('tick', [at(i * math.pi / 6, .190), at(i * math.pi / 6, .150 if i % 3 == 0 else .170)], .011 if i % 3 == 0 else .007, GOLD, seg=8)
for a, r in ((-.95, .105), (.62, .155)): tube('hand', [at(a, -.03, .062), at(a, r * .7, .062), at(a, r, .062)], lambda s: .013 * (1 - .75 * s), GOLD, seg=8)
ball(at(0, 0, .062), .030, SAPP)
# celestial embroidery: scrolls that grow out of the band, constellations, a sun, a moon, scattered stars
H = math.pi / 2 - .05
def thread(P, r=.010): tube('th', [surf(s, q + H, .012)[0] for s, q in P], r, THREAD, seg=8)
nA = 18   # a row of stitched arches above the band, a small star on each
for i in range(nA):
    q0 = 2 * math.pi * i / nA - math.pi / 2
    for hi, r in ((.062, .0125), (.036, .0085)): thread([(.176 + hi * math.sin(math.pi * k / 16) ** .75, q0 + 2 * math.pi / nA * k / 16) for k in range(17)], r)
    p, d = surf(.262, q0 + H + math.pi / nA, .010); star(p, d, .040, GOLD, 4, .34, .016)
C1 = [(.42, -2.50), (.48, -2.15), (.44, -1.80), (.50, -1.52), (.46, -1.15), (.55, -.85)]; C2 = [(.50, -1.52), (.62, -1.60), (.70, -1.25)]; C3 = [(.48, -2.15), (.59, -2.10), (.66, -2.40)]
for C in (C1, C2, C3):
    for a, b in zip(C, C[1:]): thread([(a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12) for i in range(13)], .008)
    for s, q in C: p, d = surf(s, q + H, .010); star(p, d, .072, GOLD, 4, .30, .024)
p, d = surf(.365, -1.00 + H, .015); star(p, d, .20, GOLD, 12, .56, .035); star(p + d * .02, d, .12, BRASS, 12, .7, .03); ball(p + d * .03, .060, GOLD, (1, 1, 1))
# the moon: a slim crescent with a carved ridge, laid onto the curve of the hat, a small star at each point
arc = lambda cx, r, a0, a1: [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / 28)), r * math.sin(math.radians(a0 + (a1 - a0) * i / 28))) for i in range(29)]; mo_o, mo_i = arc(0, .17, 48, 312), arc(.068, .1352, 70.8, 289.2)
sl = sum((b - a).length for a, b in zip(sp, sp[1:])); lay = lambda x, y, o: surf(.365 + y / sl, -2.02 + H + x / rad(.365), o)
rows = [[lay(*a, -.02)[0] for a in mo_o], [lay(*a, .020)[0] for a in mo_o], [lay((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .020 + .045 * math.sin(math.pi * i / 28) ** .5)[0] for i, (a, b) in enumerate(zip(mo_o, mo_i))], [lay(*b, .020)[0] for b in mo_i], [lay(*b, -.02)[0] for b in mo_i]]
mesh('moon', [v for r in rows for v in r], [(j * 29 + i, j * 29 + i + 1, (j + 1) * 29 + i + 1, (j + 1) * 29 + i) for j in range(4) for i in range(28)], GOLD, smooth=False)
for e in (0, -1): p, d = lay(*mo_o[e], .012); star(p, d, .046, GOLD, 4, .34, .018)
for i in range(60): s, q = rnd.uniform(.24, .86), rnd.uniform(-2.9, -.2); p, d = surf(s, q + H, .008); star(p, d, rnd.choice((.014, .018, .024, .034)), GOLD, 4, .36, .012)
for i in range(28):
    q = 2 * math.pi * i / 28; r = R1 - .28; star(brim(r, q) + up(r, q) * .032, up(r, q), .062 if i % 2 else .034, GOLD, 4 if i % 2 else 6, .36, .016)
    thread_ = [brim(r + .06 * math.sin(math.pi * j / 10), q + .035 + (.224 - .07) * j / 10) + up(r + .06 * math.sin(math.pi * j / 10), q + .035 + .154 * j / 10) * .030 for j in range(11)]; tube('gar', thread_, .007, THREAD, seg=6)
# an orbit around the cone with three small planets
PEARL = mat('pearl', (.55, .75, 1), .1, .18, (.85, .92, 1), .1, 3); RUBY = mat('ruby', (.45, .06, .75), 0, .08, None, 0, 1, 0, .6); Rm = Matrix.Rotation(math.radians(-15), 3, 'Y') @ Matrix.Rotation(math.radians(20), 3, 'X'); pt = lambda q: Vector((-.05, 0, 1.10)) + Rm @ Vector((1.0 * math.cos(q), 1.0 * math.sin(q), 0)); tube('orbit', [pt(2 * math.pi * i / 200) for i in range(200)], .016, GOLD, seg=10, closed=True)
for q, r_, m_ in ((-1.95, .090, PEARL), (-.62, .066, RUBY), (-2.75, .060, SAPP)): ball(pt(q), r_, m_); tube('pr', [pt(q) + Rm @ Vector((r_ * 1.55 * math.cos(a), r_ * 1.55 * math.sin(a), r_ * .4 * math.cos(a))) for a in [2 * math.pi * i / 40 for i in range(40)]], .010, GOLD, seg=8, closed=True)
# tip: brass fitting, bulb with a star as filament
tip = sp[-1]; tube('fit', [tip + Vector((0, 0, .07 - .22 * i / 16)) for i in range(17)], lambda s: .092 + .020 * math.sin(s * 34) + .035 * s, BRASS, seg=32); tube('fit2', [tip + Vector((0, 0, -.14 - .05 * i / 4)) for i in range(5)], .148, GOLD, seg=32); c = tip + Vector((0, 0, -.45))
GLASS = mat('glass', (1, .80, .40), 0, .04, trans=.92, emit=.16); ball(c, .275, GLASS, (1, 1, 1.10)); FIL = mat('fil', (1, .70, .24), emit=15); star(c + Vector((0, -.02, 0)), Vector((0, -1, 0)), .135, FIL, 5, .42, .04); star(c + Vector((0, .02, 0)), Vector((0, 1, 0)), .135, FIL, 5, .42, .04)
for q in range(4): a = math.pi / 4 + q * math.pi / 2; tube('cage', [c + Vector((math.cos(a) * math.sin(t) * .304, math.sin(a) * math.sin(t) * .304, math.cos(t) * .334)) for t in [math.pi * i / 24 for i in range(25)]], .012, GOLD, seg=8)
ball(c + Vector((0, 0, -.35)), .040, GOLD); pl = bpy.data.lights.new('bulb', 'POINT'); pl.energy = 42; pl.color = (1, .70, .30); pl.shadow_soft_size = .18; po = bpy.data.objects.new('bulb', pl); scn.collection.objects.link(po); po.location = c + Vector((-.10, -.48, 0))
at, scale, cam_el = Vector((.02, 0, .84)), 3.75, 14
