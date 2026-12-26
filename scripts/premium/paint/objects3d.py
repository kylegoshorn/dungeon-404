"""Models for the corrected collectibles. Usage: python objects3d.py cap|scarf|flag <out.png> [size] [samples] [flag colors] [flag relief]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from b3d import *
what, out = sys.argv[1], sys.argv[2]; SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 1024; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 64
if what == 'cap':
    def velvet(nt, b, tc):   # short pile: fine grain, and crushed places that catch the light
        s = N(nt, 'ShaderNodeTexNoise', Scale=75, Detail=4); nt.links.new(tc.outputs['Object'], s.inputs['Vector']); q = N(nt, 'ShaderNodeBump', Strength=.22, Distance=.012); nt.links.new(s.outputs['Fac'], q.inputs['Height']); w = N(nt, 'ShaderNodeTexNoise', Scale=5.5, Detail=5); nt.links.new(tc.outputs['Object'], w.inputs['Vector']); q2 = N(nt, 'ShaderNodeBump', Strength=.35, Distance=.07); nt.links.new(w.outputs['Fac'], q2.inputs['Height']); nt.links.new(q.outputs['Normal'], q2.inputs['Normal']); nt.links.new(q2.outputs['Normal'], b.inputs['Normal'])
    VELVET = mat('velvet', (.0014, .0040, .050), 0, .72, (.0055, .017, .160), 0, 2.4, .62, extra=velvet); LINING = mat('lining', (.055, .02, .11), 0, .6, (.11, .045, .22), 0, 3, .4); THREAD = mat('thread', (.92, .58, .17), .75, .30, (1, .82, .42), .3, 30); ENAMEL = mat('enamel', (.004, .010, .085), .1, .12); SAPP = mat('sapphire', (.02, .10, .75), 0, .06, None, 0, 1, 0, .6)
    sp = catmull([(0, 0, 0), (-.03, 0, .45), (-.10, 0, .92), (-.02, 0, 1.40), (.22, 0, 1.80), (.60, -.02, 1.98), (.95, -.04, 1.84), (1.10, -.05, 1.58)], 14); n = len(sp); T, A = frame(sp)
    def rad(s): return .82 * (1 - s) ** .90 * (1 + .075 * math.sin(s * 27 + .8) * min(1, max(0, (s - .19) * 7))) + .045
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
    p, d = surf(.365, -1.00 + H, .015); star(p, d, .20, GOLD, 12, .56, .035); star(p + d * .02, d, .12, BRASS, 12, .7, .03); ball(p + d * .03, .060, GOLD, (1, 1, 1)); p, d = surf(.365, -2.02 + H, .014); mo = [(.17 * math.cos(q), .17 * math.sin(q)) for q in [math.radians(60 + 240 * i / 24) for i in range(25)]] + [(.06 + .120 * math.cos(q), .120 * math.sin(q)) for q in [math.radians(285 - 210 * i / 24) for i in range(25)]]
    k = len(mo); o = mesh('moon', [(x, y, .035) for x, y in mo] + [(x, y, 0) for x, y in mo], [tuple(range(k))] + [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)], GOLD, smooth=False); onto(o, p, d)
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
elif what == 'scarf':
    # one closed band in the shape of an infinity sign, crossing over itself in the middle
    def knit(nt, b, tc):
        uv = nt.nodes.new('ShaderNodeUVMap'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs[0], sep.inputs[0])
        def M(op, a, c=None): m = nt.nodes.new('ShaderNodeMath'); m.operation = op; [nt.links.new(v, m.inputs[i]) if hasattr(v, 'node') or not isinstance(v, (int, float)) else setattr(m.inputs[i], 'default_value', v) for i, v in enumerate((a, c)) if v is not None]; return m.outputs[0]
        # V-shaped stitches: columns along the band, each with two slanted loops
        COL, ROW = 11, 168; u = M('MULTIPLY', sep.outputs[0], ROW); v = M('MULTIPLY', sep.outputs[1], COL); fv = M('SUBTRACT', M('FRACT', v), .5); av = M('ABSOLUTE', fv); ph = M('FRACT', M('SUBTRACT', u, M('MULTIPLY', av, 1.7))); row = M('SINE', M('MULTIPLY', ph, math.pi)); side = M('SINE', M('MULTIPLY', av, math.pi * 2)); h = M('MULTIPLY', M('POWER', M('MAXIMUM', row, .0001), .55), M('POWER', M('MAXIMUM', side, .0001), .5))
        fz = N(nt, 'ShaderNodeTexNoise', Scale=70, Detail=4); nt.links.new(tc.outputs['Object'], fz.inputs['Vector']); hh = M('ADD', h, M('MULTIPLY', fz.outputs['Fac'], .35)); q = N(nt, 'ShaderNodeBump', Strength=1.0, Distance=.075); nt.links.new(hh, q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
        # gold geometric embroidery: diamonds along the middle, a line on both sides
        vv = M('ABSOLUTE', M('SUBTRACT', sep.outputs[1], .5)); d = M('ABSOLUTE', M('SUBTRACT', M('FRACT', M('MULTIPLY', sep.outputs[0], 26)), .5)); dia = M('ADD', M('MULTIPLY', d, .36), vv); ring = M('MULTIPLY', M('LESS_THAN', dia, .185), M('GREATER_THAN', dia, .125)); dot = M('LESS_THAN', dia, .055); line = M('MULTIPLY', M('LESS_THAN', vv, .345), M('GREATER_THAN', vv, .295)); line2 = M('MULTIPLY', M('LESS_THAN', vv, .425), M('GREATER_THAN', vv, .395)); g = M('MINIMUM', M('ADD', M('ADD', ring, dot), M('ADD', line, line2)), 1.0)
        r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (.045, .008, .13, 1); r.color_ramp.elements[1].color = (.24, .055, .56, 1); r.color_ramp.elements[0].position = .15; r.color_ramp.elements[1].position = .85; nt.links.new(h, r.inputs['Fac']); r2 = nt.nodes.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].color = (.30, .13, .03, 1); r2.color_ramp.elements[1].color = (1, .66, .22, 1); nt.links.new(h, r2.inputs['Fac'])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(g, mx.inputs[0]); nt.links.new(r.outputs[0], mx.inputs[6]); nt.links.new(r2.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color']); nt.links.new(M('MULTIPLY', g, .55), b.inputs['Metallic'])
    WOOL = mat('wool', (.12, .03, .35), 0, .62, None, 0, 1, .35, extra=knit); n = 420; vs, uv, fs = [], [], []; W = .60
    P = []
    for i in range(n): t = 2 * math.pi * i / n; k = 1 / (1 + .55 * math.sin(t) ** 2); P.append(Vector((1.62 * math.cos(t) * k, -.30 * math.sin(t) * 1.0 * (1 if True else 0), 1.30 * math.sin(2 * t) * .5 * k * 1.55)))
    seg = 40
    for i in range(n + 1):
        j = i % n; p = P[j]; t = (P[(j + 1) % n] - P[(j - 1) % n]).normalized(); face = Vector((.10 * math.sin(2 * math.pi * i / n * 3), -1, .30 * math.cos(2 * math.pi * i / n))); face = (face - t * face.dot(t)).normalized(); side = t.cross(face); u_ = 2 * math.pi * i / n; wob = 1 + .07 * math.sin(u_ * 7) + .05 * math.sin(u_ * 3 + 1) + .03 * math.sin(u_ * 13)
        for e in range(seg):  # flat, rounded cross-section with soft folds along the band
            q = 2 * math.pi * e / seg; x = math.cos(q); y = math.sin(q); w = W * .62 * wob * (abs(x) ** .72) * (1 if x > 0 else -1); h = .15 * (abs(y) ** .8) * (1 if y > 0 else -1); fold = (.075 + .03 * math.sin(u_ * 5)) * math.cos(w * 13 + math.sin(u_ * 4) * 1.4) * (1 if y > 0 else -.6) * abs(y) ** .5
            vs.append(p + side * w + face * (h + fold)); uv.append((i / n, .5 + .5 * w / (W * .62 * wob) if y >= 0 else .5 + .5 * w / (W * .62 * wob)))
    fs = [(i * seg + e, i * seg + (e + 1) % seg, (i + 1) * seg + (e + 1) % seg, (i + 1) * seg + e) for i in range(n) for e in range(seg)]; mesh('band', vs, fs, WOOL, uv=uv)
    for i in range(16):  # small lights that travel along the endless band
        t = 2 * math.pi * (i + .3) / 16; j = int(t / (2 * math.pi) * n); p = P[j]; star(p + Vector((rnd.uniform(-.1, .1), -.36, rnd.uniform(-.3, .3))), Vector((0, -1, 0)), rnd.choice((.022, .032, .045)), mat(f's{i}', (1, .74, .32), emit=9), 4, .22, .01)
    at, scale, cam_el = Vector((0, 0, 0)), 4.35, 6
elif what == 'flag':
    import numpy as np
    img = bpy.data.images.load(sys.argv[5]); hei = bpy.data.images.load(sys.argv[6]); hei.colorspace_settings.name = 'Non-Color'
    def cloth(nt, b, tc):
        uv = nt.nodes.new('ShaderNodeUVMap'); a = nt.nodes.new('ShaderNodeTexImage'); a.image = img; h = nt.nodes.new('ShaderNodeTexImage'); h.image = hei; nt.links.new(uv.outputs[0], a.inputs[0]); nt.links.new(uv.outputs[0], h.inputs[0]); nt.links.new(a.outputs[0], b.inputs['Base Color']); s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(h.outputs[0], s.inputs[0]); nt.links.new(s.outputs['Green'], b.inputs['Metallic'])
        fz = N(nt, 'ShaderNodeTexNoise', Scale=26, Detail=6); nt.links.new(tc.outputs['Object'], fz.inputs['Vector']); q0 = N(nt, 'ShaderNodeBump', Strength=.25, Distance=.02); nt.links.new(fz.outputs['Fac'], q0.inputs['Height']); q = N(nt, 'ShaderNodeBump', Strength=1.0, Distance=.055); nt.links.new(s.outputs['Red'], q.inputs['Height']); nt.links.new(q0.outputs['Normal'], q.inputs['Normal']); nt.links.new(q.outputs['Normal'], b.inputs['Normal']); b.inputs['Sheen Weight'].default_value = .35
    CLOTH = mat('cloth', (.2, .04, .4), 0, .55, extra=cloth); nx, nz = 150, 110; L, Hh = 2.55, 1.90; tilt = math.radians(-13)
    def pos(u, v):
        # u along the cloth, v from the bottom to the top; two long folds that grow toward the free end, a swallow tail
        tail = .55 * (1 - abs(2 * v - 1)); x = u * (L - tail * u ** 3); d = x / L; z = (v - .5) * Hh * (1 - .06 * d) - .30 * d ** 1.6 + .10 * math.sin(d * 6.2 + v * 1.3) * d; y = (.30 * math.sin(d * 7.4 + v * 1.9) * (.25 + d) + .09 * math.sin(d * 17 + v * 4) * d) ; return Vector((x * (1 - .10 * d), y, z))
    vs = [pos(i / nx, j / nz) for j in range(nz + 1) for i in range(nx + 1)]; uv = [(i / nx, j / nz) for j in range(nz + 1) for i in range(nx + 1)]; w = nx + 1; fs = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nz) for i in range(nx)]
    objs = [mesh('cloth', vs, fs, CLOTH, uv=uv, solid=.025)]
    edge = [pos(i / nx, 1) for i in range(nx + 1)] + [pos(1, 1 - j / nz) for j in range(1, nz + 1)] + [pos(1 - i / nx, 0) for i in range(1, nx + 1)]; objs.append(tube('cord', edge, .026, GOLD, seg=10)); FR = mat('fringe', (.55, .30, .07), .75, .4, (.95, .62, .22), .2, 20)
    for k in range(0, nx, 2):  # fringe on the lower edge and on the tail
        p = pos(1 - k / nx, 0); l = .15 + .03 * rnd.random(); objs.append(tube('fr', [p, p + Vector((rnd.uniform(-.015, .015), -.01, -l * .5)), p + Vector((rnd.uniform(-.03, .03), rnd.uniform(-.02, .02), -l))], lambda s: .017 * (1 - .4 * s), FR, seg=7))
    POLE = mat('pole', (.10, .045, .03), .1, .4, (.24, .11, .06), .25, 9); x0 = -.09; objs += [tube('pole', [Vector((x0, 0, 1.12 - 2.95 * i / 30)) for i in range(31)], .062, POLE, seg=28)]
    for z in (1.10, .98, -.98, -1.62, -1.74): objs.append(tube('ring', [Vector((x0, 0, z + .035)), Vector((x0, 0, z + .02)), Vector((x0, 0, z - .02)), Vector((x0, 0, z - .035))], lambda s: .088 if .1 < s < .9 else .074, GOLD, seg=28))
    for z in (.80, 0, -.80): objs.append(tube('strap', [Vector((x0 + .085 * math.cos(q) + .02, .085 * math.sin(q), z)) for q in [2 * math.pi * i / 24 for i in range(24)]], .03, GOLD, seg=10, closed=True))
    blade = [(0, .62), (.17, .17), (.10, .05), (.045, 0), (-.045, 0), (-.10, .05), (-.17, .17)]; k = len(blade); z0 = 1.18; vs = [(x0 + x, 0, z0 + z) for x, z in blade] + [(x0, -.075, z0 + .20), (x0, .075, z0 + .20)]; objs.append(mesh('blade', vs, [((i + 1) % k, i, k) for i in range(k)] + [(i, (i + 1) % k, k + 1) for i in range(k)], GOLD, smooth=False)); objs.append(ball(Vector((x0, 0, 1.15)), .085, GOLD)); objs.append(ball(Vector((x0, 0, -1.86)), .085, GOLD)); AM = mat('gem', (.35, .06, .85), 0, .05, emit=.8); objs.append(ball(Vector((x0, -.085, 1.15)), .040, AM))
    root = bpy.data.objects.new('r', None); scn.collection.objects.link(root)
    for o in objs: o.parent = root
    root.rotation_euler = (0, tilt, 0); at, scale, cam_el = Vector((1.00, 0, -.02)), 3.72, 4
light((-3.2, -3.6, 3.2), 2.4, 430, (1, .74, .40), at); light((1.0, -5.5, 1.0), 5, 150, (1, .88, .76), at); light((3.6, 1.6, .8), 2, 620, (.52, .26, 1), at); light((3.0, -1.4, -1.6), 2, 90, (.55, .30, 1), at); light((-2.6, 3.0, 2.4), 2, 260, (1, .6, .24), at)
render(out, SIZE, SIZE, at, cam_el, scale, SPP)
