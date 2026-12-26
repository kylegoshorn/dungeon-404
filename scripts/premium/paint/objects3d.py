"""Models for the corrected collectibles. Usage: python objects3d.py cap|scarf|flag|goldstar|badge|laptop|mug <out.png> [size] [samples] [flag colors] [flag relief]"""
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
elif what in ('goldstar', 'badge'):
    def seg_d(p, a, b): ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.dot(ab))); return (p - a - ab * t).length
    def dist(p, P): return min(seg_d(p, P[i], P[(i + 1) % len(P)]) for i in range(len(P)))
    def star_pts(r, k, n=5, at=(0, 0)): return [Vector((at[0] + (r if i % 2 == 0 else r * k) * math.sin(math.pi * i / n), at[1] + (r if i % 2 == 0 else r * k) * math.cos(math.pi * i / n))) for i in range(2 * n)]
    def rounded(P, r, n=10):   # the outline with round corners, and evenly spaced points
        o = []
        for i in range(len(P)):
            a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]; u, w = (a - b).normalized(), (c - b).normalized(); half = math.acos(max(-1, min(1, u.dot(w)))) / 2; t = min(r / math.tan(half), .42 * (a - b).length); p0, p1 = b + u * t, b + w * t; o += [p0 * (1 - q) ** 2 + b * 2 * q * (1 - q) + p1 * q * q for q in [k / n for k in range(n + 1)]]
        L = [(o[(i + 1) % len(o)] - o[i]).length for i in range(len(o))]; T = sum(L); M = 720; res = []; i = 0; acc = 0
        for k in range(M):
            w = T * k / M
            while acc + L[i] < w: acc += L[i]; i += 1
            res.append(o[i].lerp(o[(i + 1) % len(o)], (w - acc) / max(L[i], 1e-9)))
        return res
    def relief(name, O, h, m, rings=110, c=(0, 0), y=0, back=.10):   # a plate whose front follows the height h(point, distance to the edge)
        c = Vector(c); k = len(O); C = O[::6]; vs, fs = [], []
        for j in range(rings):
            s = 1 - (j / (rings - 1)) ** 1.7 * .998
            for q in O: p = c + (q - c) * s; vs.append(Vector((p.x, y - h(p, dist(p, C) if j else 0), p.y)))
        vs += [Vector((q.x * .985 + c.x * .015, y + back, q.y * .985 + c.y * .015)) for q in O]; n = rings * k
        fs = [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for j in range(rings - 1) for i in range(k)] + [((i + 1) % k, i, n + i, n + (i + 1) % k) for i in range(k)]; return mesh(name, vs, fs, m)
    def gauge(p, P, c=(0, 0)):   # 0 in the middle, 1 on the sharp star: gives the straight facets
        d = p - Vector(c); a = math.atan2(d.x, d.y) % (2 * math.pi); i = int(a / (math.pi / 5)) % 10; A, B = P[i] - Vector(c), P[(i + 1) % 10] - Vector(c); D = A.x * B.y - A.y * B.x; return ((d.x * B.y - d.y * B.x) + (A.x * d.y - A.y * d.x)) / D
    def rim(d, w, h): return h * math.sqrt(max(0, 1 - (1 - min(1, d / (w * .42))) ** 2)) * (1 if d < w * .62 else max(0, math.cos((d - w * .62) / (w * .38) * math.pi / 2)) if d < w else 0)
    FOIL = mat('foil', (.70, .40, .10), .95, .24, (1, .70, .26), .10, 9); POLISH = mat('polish', (.60, .31, .07), .95, .17, (.95, .60, .20), .06, 5)
    if what == 'goldstar':
        P = star_pts(1.75, .56); O = rounded(P, .20); I = star_pts(1.30, .50); RI = rounded(I, .045)
        relief('rim', O, lambda p, d: .02 + rim(d, .27, .24) + (.03 if d >= .27 else 0), POLISH, 90)
        def face(p, d): g = min(1, gauge(p, I)); a = math.atan2(p.x, p.y); ray = .010 * abs(math.sin(a * 30)) ** .5 * min(1, g * 2.4) * min(1, max(0, d - .05) * 9); return .05 + .44 * (1 - g) + .05 * min(1, d / .04) - ray
        relief('face', RI, face, FOIL, 150, y=-.02); tube('bead', [Vector((q.x * 1.035, -.085, q.y * 1.035)) for q in RI], .020, GOLD, closed=True, seg=10); at, scale, cam_el = Vector((0, 0, -.02)), 3.72, 5
    else:
        W_, H_ = 1.62, 1.48; O = rounded([Vector((-W_, H_)), Vector((W_, H_)), Vector((W_, -H_)), Vector((-W_, -H_))], .30, 16); wi, hi = W_ - .20, H_ - .20; J = rounded([Vector((-wi, hi)), Vector((wi, hi)), Vector((wi, -hi)), Vector((-wi, -hi))], .16, 16)
        relief('rim', O, lambda p, d: .02 + rim(d, .24, .22), POLISH, 80)
        def enamel(nt, b, tc):   # clear red enamel over an engraved sunburst: the surface stays smooth, only the metal below is cut
            b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .06; sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], sep.inputs[0])
            def M(op, *v):
                m = nt.nodes.new('ShaderNodeMath'); m.operation = op
                for i, x in enumerate(v): setattr(m.inputs[i], 'default_value', x) if isinstance(x, (int, float)) else nt.links.new(x, m.inputs[i])
                return m.outputs[0]
            ang = M('ARCTAN2', sep.outputs[0], sep.outputs[2]); r = M('SQRT', M('ADD', M('MULTIPLY', sep.outputs[0], sep.outputs[0]), M('MULTIPLY', sep.outputs[2], sep.outputs[2]))); wave = M('MULTIPLY', M('COSINE', M('MULTIPLY', ang, 36)), M('MINIMUM', M('MULTIPLY', r, 1.2), 1.0))
            c = nt.nodes.new('ShaderNodeValToRGB'); c.color_ramp.elements[0].color = (.16, .003, .008, 1); c.color_ramp.elements[1].color = (.62, .022, .018, 1); nt.links.new(M('ADD', M('MULTIPLY', wave, .5), .5), c.inputs['Fac']); nt.links.new(c.outputs[0], b.inputs['Base Color']); q = N(nt, 'ShaderNodeBump', Strength=.30, Distance=.02); nt.links.new(wave, q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
        RED = mat('enamel', (.30, .006, .010), .35, .42, extra=enamel)
        relief('panel', J, lambda p, d: .035 + .05 * min(1, d / .06) ** .6 + .03 * max(0, 1 - p.length / 2.2), RED, 120); tube('bead', [Vector((q.x * .985, -.10, q.y * .985)) for q in J], .022, GOLD, closed=True, seg=10)
        for sx in (-.665, .665):
            Q = star_pts(.60, .44, at=(sx, -.03)); SO = rounded(Q, .030); relief('star', SO, lambda p, d, Q=Q, sx=sx: .02 + .05 * min(1, d / .03) + .20 * (1 - min(1, gauge(p, Q, (sx, -.03)))), FOIL, 70, c=(sx, -.03), y=-.135); B = star_pts(.70, .46, at=(sx, -.03)); relief('under', rounded(B, .04), lambda p, d: .02 + .02 * min(1, d / .02), POLISH, 24, c=(sx, -.03), y=-.115)
        for x in (-1, 1):
            for z in (-1, 1): ball(Vector((x * (wi - .19), -.10, z * (hi - .19))), .095, POLISH, (1, .75, 1)); tube('ring', [Vector((x * (wi - .19) + .115 * math.cos(q), -.10, z * (hi - .19) + .115 * math.sin(q))) for q in [2 * math.pi * i / 40 for i in range(40)]], .018, GOLD, closed=True, seg=8)
        at, scale, cam_el = Vector((0, 0, 0)), 3.52, 4
elif what == 'laptop':
    def lacquer(nt, b, tc): b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .08; b.inputs['Subsurface Weight'].default_value = .15
    IVORY = mat('ivory', (.46, .39, .30), 0, .38, (.58, .51, .42), 0, 3, extra=lacquer); INK = mat('ink', (.006, .030, .032), .2, .12, extra=lacquer); GREEN = mat('green', (.05, .85, .22), emit=1.6); GLOW = mat('glow', (.02, .38, .15), emit=.7); EMER = mat('emerald', (.02, .62, .20), 0, .06, emit=.9); PEARL = mat('pearl', (.62, .58, .55), .35, .22); FINE = mat('fine', (.92, .60, .20), .95, .22)
    def rr(w, h, r, n=8, c=(0, 0)): return [(c[0] + sx * (w / 2 - r) + r * math.cos(a), c[1] + sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in [math.pi / 2 * (a0 + k / n) for k in range(n + 1)]]
    def ngon(poly, z, th, m, bev=.01):   # a plate from z to z + th
        n = len(poly); o = mesh('p', [(x, y, z) for x, y in poly] + [(x, y, z + th) for x, y in poly], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, smooth=False); b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40); return o
    def corner(sx, sy, w, h, z, th, L=.34):   # gold guard around a corner, with a stepped inner edge and a rivet
        X, Y, r = w / 2 + .018, h / 2 + .018, .13; arc = [(X - r + r * math.cos(a), Y - r + r * math.sin(a)) for a in [math.pi / 2 * k / 8 for k in range(9)]]; q = [(X, Y - L)] + arc + [(X - L, Y), (X - L, Y - .07), (X - L + .10, Y - .10), (X - .17, Y - .17), (X - .10, Y - L + .10), (X - .07, Y - L)]; q = [(sx * x, sy * y) for x, y in q]; q = q[::-1] if sx * sy < 0 else q
        a = [ngon(q, z - .014, th + .028, FINE, .012)]; a.append(ball(Vector((sx * (X - .115), sy * (Y - .115), z + th + .012)), .026, GOLD, (1, 1, .5))); return a
    W_, D_, T_ = 2.30, 1.55, .13; base = [ngon(rr(W_, D_, .12), 0, T_, IVORY, .022), tube('trim', [Vector((x * 1.004, y * 1.004, T_ * .5)) for x, y in rr(W_, D_, .12, 14)], .014, FINE, closed=True, seg=8)]
    for sx in (-1, 1):
        for sy in (-1, 1): base += corner(sx, sy, W_, D_, 0, T_)
    base += [ngon(rr(1.86, .80, .05, c=(0, .20)), T_ - .012, .016, GLOW, .004), tube('kb', [Vector((x, y, T_ + .004)) for x, y in rr(1.90, .84, .06, 8, (0, .20))], .011, FINE, closed=True, seg=8)]
    for row in range(5):
        y = .20 + .31 - row * .155
        if row < 4:
            n = 12
            for k in range(n): base.append(ngon(rr(1.80 / n - .022, .131, .022, 4, (-.90 + 1.80 / n * (k + .5), y)), T_ + .004, .040, FINE, .011))
        else:
            for x, w in ((-.80, .20), (-.585, .19), (-.02, .90), (.585, .19), (.80, .20)): base.append(ngon(rr(w - .022, .131, .022, 4, (x, y)), T_ + .004, .040, FINE, .011))
    base += [ngon(rr(.62, .34, .04, c=(0, -.51)), T_ - .004, .012, PEARL, .004), tube('tp', [Vector((x, y, T_ + .006)) for x, y in rr(.65, .37, .05, 8, (0, -.51))], .009, FINE, closed=True, seg=8), ball(Vector((0, -D_ / 2 - .005, T_ * .5)), .052, EMER, (1.5, .6, .75)), tube('gemr', [Vector((.095 * math.cos(a), -D_ / 2 - .012, T_ * .5 + .052 * math.sin(a))) for a in [2 * math.pi * k / 40 for k in range(40)]], .012, FINE, closed=True, seg=8)]
    for k in range(3): base.append(ngon(rr(.15, .055, .012, 3, (0, 0)), 0, .02, INK, .004)); o = base[-1]; onto(o, Vector((W_ / 2 - .008, -.12 + k * .22, T_ * .5)), Vector((1, 0, 0)))
    HL, TL = 1.52, .085; lid = [ngon(rr(W_, HL, .12, c=(0, HL / 2)), -TL, TL, IVORY, .02), tube('trim', [Vector((x * 1.004, HL / 2 + (y - HL / 2) * 1.004, -TL * .5)) for x, y in rr(W_, HL, .12, 14, (0, HL / 2))], .012, FINE, closed=True, seg=8), ngon(rr(1.98, 1.20, .06, c=(0, .79)), -.004, .012, INK, .004), tube('sc', [Vector((x, y, .010)) for x, y in rr(2.00, 1.22, .07, 10, (0, .79))], .014, FINE, closed=True, seg=8)]
    up = []
    for sx in (-1, 1):
        for sy in (-1, 1): up += corner(sx, sy, W_, HL, -TL, TL)
    for o in up: o.location.y += HL / 2
    lid += up; C = Vector((0, .79, .15)); chk = [(-.30, .015), (-.21, .105), (-.085, -.02), (.21, .275), (.30, .185), (-.085, -.20)]; o = ngon([(x * 1.12, y * 1.12 - .04) for x, y in chk][::-1], 0, .055, GREEN, .014); o.location = C; lid.append(o)
    for r, w in ((.47, .0085), (.405, .004)): lid.append(tube('halo', [C + Vector((r * math.cos(a), r * math.sin(a), -.06)) for a in [2 * math.pi * k / 90 for k in range(90)]], w, GREEN, closed=True, seg=8))
    for k in range(24): a = 2 * math.pi * k / 24; l = .035 if k % 3 else .065; lid.append(tube('tick', [C + Vector((math.cos(a) * r, math.sin(a) * r, -.06)) for r in (.43 - l / 2, .43 + l / 2)], .0055, GREEN, seg=6))
    lid += [ngon([(-.30, -.05), (-.20, .055), (.20, .055), (.30, -.05), (.12, -.075), (-.12, -.075)][::-1], -TL - .012, TL + .034, FINE, .012), ball(Vector((0, 0, .026)), .036, EMER, (1, 1, .6))]
    for o in lid[-2:]: o.location.y += HL - .035
    lr = bpy.data.objects.new('lr', None); br = bpy.data.objects.new('br', None); root = bpy.data.objects.new('r', None); [scn.collection.objects.link(e) for e in (lr, br, root)]
    for o in lid: o.parent = lr
    for o in base: o.parent = br
    lr.rotation_euler = (math.radians(90 - 17), 0, 0); lr.location = (0, D_ / 2 - .05, T_ + .035); hinges = [tube('hinge', [Vector((x + d, D_ / 2 - .055, T_ + .028)) for d in (-.17, -.155, .155, .17)], lambda s: .055 if .05 < s < .95 else .040, FINE, seg=24) for x in (-.68, .68)]
    for o in hinges + [lr, br]: o.parent = root
    root.rotation_euler = (0, 0, math.radians(-27)); bpy.context.view_layer.update(); light((0, 0, 0), .8, 2.6, (.25, 1, .5), lr.matrix_world @ Vector((0, .79, .75))); at, scale, cam_el = Vector((.10, .22, .66)), 3.16, 25
elif what == 'mug':
    def glaze(col, col2):
        def f(nt, b, tc): b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .05; b.inputs['Subsurface Weight'].default_value = .08
        return f
    TEAL = mat('teal', (.010, .16, .165), 0, .30, (.022, .33, .31), .10, 2.6, extra=glaze(0, 0)); CREAM = mat('cream', (.66, .58, .46), 0, .28, (.80, .73, .62), .05, 3, extra=glaze(0, 0)); CLAY = mat('clay', (.20, .085, .045), 0, .85, (.42, .20, .11), .8, 22); SLIP = mat('slip', (.80, .72, .58), 0, .35, (.92, .86, .74), .06, 6, extra=glaze(0, 0)); BEAN = mat('bean', (.10, .035, .018), 0, .34, (.20, .075, .035), .08, 5, extra=glaze(0, 0)); S = 360
    def R(z): t = (z + 1.05) / 2.05; return .74 + .30 * (1 - (1 - max(0, min(1, t))) ** 2.1) - .10 * max(0, .12 - t) * 6
    def drip(q): return -.70 + .10 * math.sin(3 * q + 1) + .07 * math.sin(7 * q + 2) - .20 * max(0, math.sin(5 * q + .4)) ** 5 - .16 * max(0, math.sin(8 * q + 2.3)) ** 7
    def lathe(name, prof, m): n = len(prof); return mesh(name, [(r * math.cos(2 * math.pi * e / S), r * math.sin(2 * math.pi * e / S), z) for r, z in prof for e in range(S)], [(i * S + e, i * S + (e + 1) % S, (i + 1) * S + (e + 1) % S, (i + 1) * S + e) for i in range(n - 1) for e in range(S)], m)
    lathe('clay', [(0.01, -1.05), (.66, -1.05), (.70, -1.03)] + [(R(z) - .012, z) for z in [-1.0 + 1.9 * k / 60 for k in range(61)]], CLAY); M_ = 90; vs = []
    for i in range(M_ + 1):
        for e in range(S): q = 2 * math.pi * e / S; zb = drip(q); s = i / M_; z = 1.0 + (zb - 1.0) * s; near = (z - zb); off = .030 * min(1, math.sqrt(max(0, near) / .05)) + .022 * math.exp(-((near - .07) / .06) ** 2); r = R(z) + off; vs.append((r * math.cos(q), r * math.sin(q), z))
    mesh('glaze', vs, [(i * S + e, (i + 1) * S + e, (i + 1) * S + (e + 1) % S, i * S + (e + 1) % S) for i in range(M_) for e in range(S)], TEAL); r1 = R(1.0) + .03; lathe('lip', [(r1 - .062 + .064 * math.cos(a), 1.0 + .062 * math.sin(a)) for a in [-.25 + (math.pi + .4) * k / 20 for k in range(21)]] + [(R(z) - .105, z) for z in [.95 - 1.85 * k / 40 for k in range(41)]] + [(.5, -.955), (.01, -.965)], CREAM); tube('gold', [Vector(((r1 + .006) * math.cos(a), (r1 + .006) * math.sin(a), .925)) for a in [2 * math.pi * k / 240 for k in range(240)]], .017, GOLD, closed=True, seg=10)
    hp = catmull([(.95, 0, .66), (1.22, 0, .76), (1.52, 0, .62), (1.62, 0, .22), (1.46, 0, -.18), (1.16, 0, -.42), (.90, 0, -.50)], 16); h = tube('handle', hp, lambda s: .125 + .05 * (abs(2 * s - 1) ** 5), TEAL, seg=32, flat=1.25); g = tube('hg', [p + (p - Vector((1.02, 0, .1))).normalized() * .128 for p in hp[14:-16]], .012, GOLD, seg=8)
    piv = bpy.data.objects.new('piv', None); scn.collection.objects.link(piv); h.parent = piv; g.parent = piv; piv.rotation_euler = (0, 0, math.radians(-14)); Q0 = -math.pi / 2 - .16
    def on(u, v, d): z = .06 + v; r = R(z) + .030 + d; q = Q0 + u / 1.0; return Vector((r * math.cos(q), r * math.sin(q), z))
    ELL = [(a, k) for k in range(1) for a in [2 * math.pi * i / 72 for i in range(72)]]; rn = 26; vs = [on(0, 0, .02)]; c, si = math.cos(-.55), math.sin(-.55)
    disc = [on(.40 * math.cos(a) * k / 14, .40 * math.sin(a) * k / 14, .010) for k in range(15) for a in [2 * math.pi * i / 72 for i in range(72)]]; mesh('disc', disc, [(k * 72 + i, k * 72 + (i + 1) % 72, (k + 1) * 72 + (i + 1) % 72, (k + 1) * 72 + i) for k in range(14) for i in range(72)], SLIP)
    pts = []
    for k in range(rn + 1):
        for i in range(120): a = 2 * math.pi * i / 120; rho = k / rn; x, y = .155 * rho * math.cos(a), .235 * rho * math.sin(a); hgt = .012 + .095 * math.sqrt(max(0, 1 - rho ** 2)); w = x - .035 * math.sin(y * 13); hgt -= .055 * math.exp(-(w / .018) ** 2) * (1 - rho ** 4); pts.append(on(x * c - y * si, x * si + y * c, hgt))
    mesh('bean', pts, [(k * 120 + i, k * 120 + (i + 1) % 120, (k + 1) * 120 + (i + 1) % 120, (k + 1) * 120 + i) for k in range(rn) for i in range(120)], BEAN); RED = mat('red', (.55, .020, .020), 0, .25, (.72, .045, .03), .05, 6, extra=glaze(0, 0)); tube('ring', [on(.40 * math.cos(a), .40 * math.sin(a), .02) for a in [2 * math.pi * i / 90 for i in range(90)]], .042, RED, closed=True, seg=14); tube('slash', [on(-.285 + .57 * i / 24, .285 - .57 * i / 24, .025 + .105 * math.sin(math.pi * i / 24) ** .6) for i in range(25)], .036, RED, seg=14)
    at, scale, cam_el = Vector((.27, 0, .02)), 3.05, 27
light((-3.2, -3.6, 3.2), 2.4, 430, (1, .74, .40), at); light((1.0, -5.5, 1.0), 5, 150, (1, .88, .76), at); light((3.6, 1.6, .8), 2, 620, (.52, .26, 1), at); light((3.0, -1.4, -1.6), 2, 90, (.55, .30, 1), at); light((-2.6, 3.0, 2.4), 2, 260, (1, .6, .24), at)
render(out, SIZE, SIZE, at, cam_el, scale, SPP)
