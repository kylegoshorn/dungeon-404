"""Models for the inventory pictures of high rarity that a light repaint could not improve enough.
Usage: python treasures3d.py lanyard|pencil|toaster|mahogany|lights <out.png> [size] [samples]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from b3d import *
what, out = sys.argv[1], sys.argv[2]; SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 1024; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 64
def coat(nt, b, tc): b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .06
RICH = mat('rich', (.66, .36, .08), .95, .20, (1, .68, .24), .06, 6); SATIN = mat('satin', (.60, .32, .08), .9, .36, (.92, .58, .20), .22, 9); SAPP = mat('sapp', (.02, .09, .80), 0, .05, None, 0, 1, emit=.35, extra=coat); AMETH = mat('ameth', (.30, .05, .85), 0, .05, None, 0, 1, emit=.7, extra=coat); LIGHT = mat('light', (1, .60, .16), emit=2.1)
def rr(w, h, r, n=10, c=(0, 0)): return [(c[0] + sx * (w / 2 - r) + r * math.cos(a), c[1] + sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in [math.pi / 2 * (a0 + k / n) for k in range(n + 1)]]
def plate(poly, z, th, m, bev=.01, seg=3): n = len(poly); o = mesh('p', [(x, y, z) for x, y in poly] + [(x, y, z + th) for x, y in poly], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, smooth=False); b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(40); return o
def ring(pts, r, m, seg=10): return tube('ring', [Vector(p) for p in pts], r, m, closed=True, seg=seg)
def circ(c, r, n=60, z=0): return [(c[0] + r * math.cos(2 * math.pi * k / n), c[1] + r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
def gemcut(c, r, z, m, n=8, sq=1.0, h=.5):   # a cut stone lying in the xy plane, seen from +z
    a = [(c[0] + r * sq * math.cos(2 * math.pi * (k + .5) / n), c[1] + r * math.sin(2 * math.pi * (k + .5) / n), z) for k in range(n)]; b = [(c[0] + r * .62 * sq * math.cos(2 * math.pi * k / n), c[1] + r * .62 * math.sin(2 * math.pi * k / n), z + r * h) for k in range(n)]; v = a + b; f = [(k, k + n, (k + 1) % n + n) for k in range(n)] + [((k + 1) % n + n, k + n, k) for k in range(0)]
    f = [(k, (k + 1) % n + n, k + n) for k in range(n)] + [(k, (k + 1) % n, (k + 1) % n + n) for k in range(n)] + [tuple(range(n, 2 * n))]; return [mesh('gem', v, f, m, smooth=False), ring([(c[0] + (x - c[0]) * 1.10, c[1] + (y - c[1]) * 1.10, z + .005) for x, y, _ in a], r * .13, RICH, 8)]
def starpoly(r, k, n=5, c=(0, 0), rot=0): return [(c[0] + (r if i % 2 == 0 else r * k) * math.sin(math.pi * i / n + rot), c[1] + (r if i % 2 == 0 else r * k) * math.cos(math.pi * i / n + rot)) for i in range(2 * n)][::-1]
def facet(c, r, k, z, h, m, n=5, rot=0): P = starpoly(r, k, n, c, rot); q = len(P); return mesh('fs', [(x, y, z) for x, y in P] + [(c[0], c[1], z + h)], [(i, (i + 1) % q, q) for i in range(q)], m, smooth=False)
def leaf(a, b, w, z, m, h=.020): a, b = Vector((*a, z)), Vector((*b, z)); d = b - a; s = Vector((-d.y, d.x, 0)).normalized() * w; q = [a, a + d * .25 + s * .75, a + d * .55 + s, a + d * .82 + s * .5, b, a + d * .82 - s * .5, a + d * .55 - s, a + d * .25 - s * .75]; r = [a + Vector((0, 0, h * .3)), a + d * .5 + Vector((0, 0, h)), b + Vector((0, 0, h * .15))]; v = q + r; return mesh('leaf', v, [(0, 9, 8)[::-1], (0, 1, 9)[::-1], (1, 2, 9)[::-1], (2, 3, 9)[::-1], (3, 4, 9)[::-1], (4, 5, 9)[::-1], (5, 6, 9)[::-1], (6, 7, 9)[::-1], (7, 0, 9)[::-1]], m, smooth=False)
def spiral(c, r, turns, a0, sg, z, rad, m): n = 70; return tube('sp', [Vector((c[0] + r * (1 - .86 * i / n) * math.cos(a0 + sg * turns * 2 * math.pi * i / n), c[1] + r * (1 - .86 * i / n) * math.sin(a0 + sg * turns * 2 * math.pi * i / n), z)) for i in range(n + 1)], lambda s: rad * (1 - .35 * s), m, seg=8)
def group(objs, M): e = bpy.data.objects.new('g', None); scn.collection.objects.link(e); [setattr(o, 'parent', e) for o in objs]; e.matrix_world = M; return e
def stand(x=0, y=0, z=0, tilt=(0, 0, 0)): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt[2], 4, 'Z') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Rotation(math.pi / 2 + tilt[0], 4, 'X')   # the xy plane stands up and looks at the camera
warm = 1.0
if what == 'lanyard':
    def weave(nt, b, tc):
        uv = nt.nodes.new('ShaderNodeUVMap'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs[0], sep.inputs[0])
        def M(op, *v):
            m = nt.nodes.new('ShaderNodeMath'); m.operation = op
            for i, x in enumerate(v): setattr(m.inputs[i], 'default_value', x) if isinstance(x, (int, float)) else nt.links.new(x, m.inputs[i])
            return m.outputs[0]
        u, v = sep.outputs[0], sep.outputs[1]; a = M('SINE', M('MULTIPLY', M('ADD', M('MULTIPLY', u, 300), M('MULTIPLY', v, 9)), 3.14159 * 2)); c = M('SINE', M('MULTIPLY', M('SUBTRACT', M('MULTIPLY', u, 300), M('MULTIPLY', v, 9)), 3.14159 * 2)); h = M('MAXIMUM', a, c); q = N(nt, 'ShaderNodeBump', Strength=.55, Distance=.02); nt.links.new(h, q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
        vv = M('ABSOLUTE', M('SUBTRACT', v, .5)); d = M('ABSOLUTE', M('SUBTRACT', M('FRACT', M('MULTIPLY', u, 34)), .5)); dia = M('ADD', M('MULTIPLY', d, .42), vv); inlay = M('ADD', M('MULTIPLY', M('LESS_THAN', dia, .20), M('GREATER_THAN', dia, .075)), M('MULTIPLY', M('GREATER_THAN', vv, .335), M('LESS_THAN', vv, .385))); g = M('SUBTRACT', 1.0, M('MINIMUM', inlay, 1.0))
        r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (.70, .34, .05, 1); r.color_ramp.elements[1].color = (1, .74, .27, 1); nt.links.new(M('ADD', M('MULTIPLY', h, .5), .5), r.inputs[0]); r2 = nt.nodes.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].color = (.030, .006, .11, 1); r2.color_ramp.elements[1].color = (.13, .035, .40, 1); nt.links.new(M('ADD', M('MULTIPLY', h, .5), .5), r2.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(g, mx.inputs[0]); nt.links.new(r2.outputs[0], mx.inputs[6]); nt.links.new(r.outputs[0], mx.inputs[7]); nt.links.new(mx.outputs[2], b.inputs['Base Color']); nt.links.new(M('MULTIPLY', g, .60), b.inputs['Metallic'])
    BAND = mat('band', (.7, .4, .1), .6, .36, extra=weave)
    P = catmull([(.03, -.02, .02), (.16, -.06, .34), (.58, -.16, .66), (1.10, -.12, .98), (1.38, .02, 1.42), (1.12, .16, 1.84), (.42, .20, 2.04), (-.42, .16, 1.98), (-1.12, .08, 1.66), (-1.36, -.02, 1.20), (-1.02, -.08, .84), (-.44, .06, .62), (-.12, .10, .32), (-.03, .03, .02)], 26); n = len(P); T, A = frame(P); vs, uv = [], []; wd = .155
    for i, p in enumerate(P):
        s = i / (n - 1); tw = .55 * math.sin(s * 2 * math.pi * 1.5 + .5) + .75 * math.exp(-((s - .33) / .07) ** 2) - .7 * math.exp(-((s - .68) / .07) ** 2); a = A[i]; b = T[i].cross(a); side = b * math.cos(tw) + a * math.sin(tw); no = a * math.cos(tw) - b * math.sin(tw)
        for k in range(13): v = k / 12; vs.append(p + side * (v - .5) * 2 * wd + no * (.018 * math.cos((v - .5) * math.pi))); uv.append((s, v))
    mesh('ribbon', vs, [(i * 13 + k, i * 13 + k + 1, (i + 1) * 13 + k + 1, (i + 1) * 13 + k) for i in range(n - 1) for k in range(12)], BAND, uv=uv, solid=.030)
    parts = [plate(rr(.40, .27, .05), -.07, .14, RICH, .025), plate(rr(.28, .15, .03), .065, .02, SATIN, .008)] + gemcut((0, 0), .055, .085, AMETH, 6); group(parts, stand(0, 0, .02)); ring([(.13 * math.cos(a), 0, -.21 + .11 * math.sin(a)) for a in [2 * math.pi * k / 50 for k in range(50)]], .030, RICH); tube('snap', catmull([(0, 0, -.30), (.085, 0, -.40), (.07, 0, -.54), (0, 0, -.60), (-.07, 0, -.54), (-.085, 0, -.40), (0, 0, -.30)], 10), .030, RICH, seg=12)
    W_, H_ = 1.90, 1.30; card = [plate(rr(W_, H_, .15), -.05, .10, RICH, .03), plate(rr(W_ - .20, H_ - .20, .09), .045, .012, mat('field', (.34, .15, .03), .9, .40, (.58, .30, .075), .30, 14), .005), ring([(x, y, .062) for x, y in rr(W_ - .20, H_ - .20, .09, 10)], .022, RICH), ring([(x, y, .062) for x, y in rr(W_ - .32, H_ - .32, .05, 10)], .008, RICH, 8)]
    NIGHT = mat('night', (.006, .006, .075), 0, .55, (.030, .012, .19), 0, 3); card += [plate([(x, y) for x, y, _ in circ((0, 0), .44, 72)], .055, .03, NIGHT, .006), ring(circ((0, 0), .45, 90, .085), .035, RICH), ring(circ((0, 0), .375, 90, .088), .009, RICH, 8)]
    for k in range(32): a = 2 * math.pi * k / 32; l = .60 if k % 2 == 0 else .55; card.append(tube('ray', [Vector((r * math.cos(a), r * math.sin(a), .064)) for r in (.49, .525, l)], lambda s: .015 * (1 - .8 * s), RICH, seg=6)) if abs(l * math.sin(a)) < .46 else None
    SHINE = mat('shine', (.96, .58, .14), .55, .36, emit=.12); card += [facet((0, 0), .345, .40, .092, .10, SHINE, 8), facet((0, 0), .24, .42, .115, .09, SHINE, 8, math.pi / 8)] + gemcut((0, 0), .115, .185, AMETH, 8, 1, .55)   # partly metal: a full mirror of the dark room made the star brown
    for sg in (-1, 1):
        for k in range(6): a = math.radians(-62 + k * 24); c = (sg * .655 * math.cos(a), .50 * math.sin(a)); t = (-math.sin(a) * sg, math.cos(a) * .8); card += [leaf((c[0], c[1]), (c[0] + sg * .11 + t[0] * .12, c[1] + t[1] * .14), .040, .064, SHINE), leaf((c[0], c[1]), (c[0] - sg * .03 + t[0] * .14, c[1] + t[1] * .16), .036, .064, SHINE), ball(Vector((c[0] + sg * .065, c[1] - .01, .075)), .016, SAPP if k % 2 else AMETH)]
        for sy in (-1, 1): c = (sg * (W_ / 2 - .215), sy * (H_ / 2 - .215)); card += [spiral(c, .085, 1.3, math.pi / 2 * (0 if sg > 0 else 2) , sg * sy, .064, .013, RICH), facet((sg * (W_ / 2 - .085), sy * (H_ / 2 - .085)), .045, .42, .055, .03, RICH, 4)]
    group(card, stand(0, 0, -1.22, (math.radians(-4), 0, math.radians(-7))))
    for x, z, r in ((-1.15, -.10, .05), (1.30, .28, .06), (-1.30, -1.55, .045), (1.32, -.95, .05), (-.72, .10, .032), (.95, -.18, .035), (1.18, -1.98, .035)): star(Vector((x, -.3, z)), Vector((0, -1, 0)), r, LIGHT, 4, .20, .01)
    at, scale, cam_el = Vector((0, 0, .08)), 4.35, 2
elif what == 'pencil':
    def lacq(nt, b, tc): coat(nt, b, tc); b.inputs['Coat Weight'].default_value = .25
    BODY = mat('body', (.42, .150, .001), .10, .50, (.58, .235, .002), .10, 3.2, extra=lacq); WOOD = mat('wood', (.46, .25, .075), 0, .62, (.74, .47, .17), .35, 7); TIP = mat('tip', (1, .62, .16), .2, .2, emit=2.6); PINK = mat('pink', (.55, .075, .12), 0, .48, (.74, .16, .20), .12, 9); S = 144; x0, x1 = -2.10, 1.32
    def hexr(q): a = (q + math.pi / 6) % (math.pi / 3) - math.pi / 6; return .40 * math.cos(math.pi / 6) / math.cos(a) * (1 - .025 * (abs(a) / (math.pi / 6)) ** 8)
    xs = [x0 + (x1 - x0) * (i / 260) for i in range(261)]; vs = []; kind = []
    for i, x in enumerate(xs):
        for e in range(S): q = 2 * math.pi * e / S; cone = .012 + (x - x0) * .435; h = hexr(q); r = min(h, cone); vs.append(Vector((x, -r * math.cos(q), r * math.sin(q)))); kind.append(0 if cone >= h else (2 if cone < .105 else 1))
    for k, m in enumerate((BODY, WOOD, TIP)): mesh('m', vs, [(i * S + e, i * S + (e + 1) % S, (i + 1) * S + (e + 1) % S, (i + 1) * S + e) for i in range(260) for e in range(S) if max(kind[i * S + e], kind[(i + 1) * S + e]) == k], m)
    # inlaid gold: a trail of dashes on the front face that ends at a star, a line along every edge
    R0 = .40 * math.cos(math.pi / 6)
    for j in range(6): q = math.pi / 6 + j * math.pi / 3; tube('edge', [Vector((x, -.402 * math.cos(q) * .995, .402 * math.sin(q) * .995)) for x in (-1.13, -.5, .5, 1.30)], .013, RICH, seg=8)
    def face(u, v, off=.0, j=0): q = j * math.pi / 3; n = Vector((0, -math.cos(q), math.sin(q))); t = Vector((0, math.sin(q), math.cos(q))); return Vector((u, 0, 0)) + n * (R0 + off) + t * v, n
    path = lambda s: (-.98 + 1.72 * s, .085 * math.sin(s * 11.5 + .6))
    for k in range(17):
        if k % 1 == 0: a, b = path(k / 17), path((k + .55) / 17); tube('dash', [face(*a, .004)[0], face((a[0] + b[0]) / 2, path((k + .28) / 17)[1], .010)[0], face(*b, .004)[0]], .016, LIGHT, seg=8)
    p, n = face(.98, 0, .012); star(p, n, .175, SATIN, 5, .44, .020, spin=0); o = ball(face(.98, 0, .055)[0], .040, SAPP)
    for j in (1, 5):
        for k in range(9): p, n = face(-.75 + k * .235, 0, .004, j); star(p, n, .050 if k % 2 else .075, RICH, 4, .30, .014, spin=0)
    # ferrule: a small compass with a blue stone
    prof = [(1.30, .405), (1.32, .44), (1.38, .455), (1.42, .425), (1.50, .420), (1.70, .420), (1.78, .425), (1.82, .455), (1.88, .44), (1.90, .40)]; Q = 96; mesh('ferrule', [(x, -r * math.cos(2 * math.pi * e / Q), r * math.sin(2 * math.pi * e / Q)) for x, r in prof for e in range(Q)], [(i * Q + e, i * Q + (e + 1) % Q, (i + 1) * Q + (e + 1) % Q, (i + 1) * Q + e) for i in range(len(prof) - 1) for e in range(Q)], RICH)
    for e in range(28): a = 2 * math.pi * e / 28; tube('rib', [Vector((x, -.424 * math.cos(a), .424 * math.sin(a))) for x in (1.47, 1.73)], .016, RICH, seg=6) if abs(math.sin(a)) > .5 or math.cos(a) < 0 else None
    M = Matrix.Translation((1.60, -.415, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(-math.radians(47), 4, 'Z'); NIGHT = mat('night', (.005, .008, .085), 0, .6); group([plate([(x, y) for x, y, _ in circ((0, 0), .20, 60)], -.03, .07, NIGHT, .01), ring(circ((0, 0), .205, 60, .045), .028, RICH), facet((0, 0), .175, .26, .045, .05, RICH, 4), facet((0, 0), .10, .34, .05, .035, SATIN, 4, math.pi / 4)] + gemcut((0, 0), .042, .092, SAPP, 6), M)
    ep = [(1.88, .385), (2.20, .388), (2.29, .365), (2.345, .30), (2.365, .20), (2.37, .02)]; mesh('eraser', [(x, -r * math.cos(2 * math.pi * e / Q), r * math.sin(2 * math.pi * e / Q)) for x, r in ep for e in range(Q)], [(i * Q + e, i * Q + (e + 1) % Q, (i + 1) * Q + (e + 1) % Q, (i + 1) * Q + e) for i in range(len(ep) - 1) for e in range(Q)], PINK)
    for x, z, r in ((-2.45, .34, .055), (-2.15, -.42, .07), (-1.75, .62, .04), (-1.55, -.60, .035), (-2.62, -.12, .035), (.2, .78, .04), (.9, -.75, .035)): star(Vector((x, -.3, z)), Vector((0, -1, 0)), r, LIGHT, 4, .20, .01, spin=math.pi / 2 + math.radians(47))
    light((-2.35, -.55, .05), .3, 5, (1, .62, .2), (0, 0, 0)); root = bpy.data.objects.new('root', None); scn.collection.objects.link(root)
    for o in list(scn.objects):
        if o is not root and o.parent is None: bpy.context.view_layer.update(); o.parent = root
    root.rotation_euler = (0, math.radians(-47), 0); at, scale, cam_el = Vector((-.05, 0, -.03)), 4.30, 0
elif what == 'toaster':
    STEEL = mat('steel', (.17, .30, .58), .94, .27, (.30, .46, .80), .10, 4); INK = mat('ink', (.004, .005, .045), 0, .6, (.022, .008, .11), 0, 2.2); HOT = mat('hot', (1, .36, .05), emit=3.4); TOAST = mat('toast', (.40, .16, .010), 0, .8, (.70, .36, .035), .5, 13); CRUST = mat('crust', (.15, .040, .004), 0, .75, (.26, .085, .010), .4, 14); STEELD = mat('steeld', (.02, .035, .08), .8, .35); W_, D_, H_ = 2.25, 1.20, 1.45
    bpy.ops.mesh.primitive_cube_add(size=1); b = bpy.context.object; b.scale = (W_, D_, H_); bpy.ops.object.transform_apply(scale=True); b.data.materials.append(STEEL); q = b.modifiers.new('b', 'BEVEL'); q.width = .27; q.segments = 12; b.data.polygons.foreach_set('use_smooth', [True] * 6); objs = [b]
    def skirt(z, g, r, m): return ring([(x, y, z) for x, y in rr(W_ + g, D_ + g, .27 + g / 2, 12)], r, m, 14)
    objs += [skirt(-H_ / 2 + .20, .02, .045, RICH), skirt(-H_ / 2 + .11, -.02, .075, STEELD), skirt(-H_ / 2 + .02, -.02, .040, RICH)]
    for sx in (-1, 1):
        for sy in (-1, 1): c = Vector((sx * (W_ / 2 - .24), sy * (D_ / 2 - .22), -H_ / 2 - .08)); objs += [ball(c, .125, RICH, (1, 1, .85))] + [ball(c + Vector((dx * .11, -.10 if sy < 0 else .10, -.03)), .055, RICH) for dx in (-1, 0, 1)]
    for y in (-.23, .23): objs += [plate(rr(1.50, .25, .10, c=(0, y)), H_ / 2 - .03, .036, HOT, .002), ring([(x, yy, H_ / 2 + .008) for x, yy in rr(1.56, .31, .13, 10, (0, y))], .036, RICH)]
    tp = [(-.50, 0), (.50, 0), (.50, .42), (.60, .50), (.62, .66), (.50, .78), (.25, .80), (0, .76), (-.25, .80), (-.50, .78), (-.62, .66), (-.60, .50), (-.50, .42)]; tq = [(p.x, p.y) for p in catmull([(x, y, 0) for x, y in tp], 5, True)]
    for y, h in ((.23, .04), (-.23, -.12)):
        M = Matrix.Translation((0, y + .055, H_ / 2 - .22 + h)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); sl = [plate(tq[::1], 0, .11, CRUST, .02), plate([(x * .90, .04 + y_ * .91) for x, y_ in tq], .104, .012, TOAST, .008)]
        if y < 0: sl += [facet((0, .55), .205, .56, .123, .02, LIGHT, 12), ring(circ((0, .55), .245, 60, .124), .008, LIGHT, 6)]   # a sun on one slice, a star on the other
        else: sl += [facet((0, .56), .14, .42, .123, .02, LIGHT, 5)]
        objs.append(group(sl, M))
    # the long side: a dark crystal window with a star map, under an arch with the phases of the moon
    def side(o): return group(o, Matrix.Translation((0, -D_ / 2 - .002, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    arch = [(-.80, -.42)] + [(-.80, y) for y in (-.2, .08)] + [(.80 * math.cos(a), .08 + .47 * math.sin(a)) for a in [math.pi - math.pi * k / 40 for k in range(1, 40)]] + [(.80, y) for y in (.08, -.2)] + [(.80, -.42)]; rot = arch[20:] + arch[:20]; s_ = [plate(arch[::-1], -.02, .035, INK, .004), ring([(x, y, .016) for x, y in rot], .040, RICH), ring([(x * .925, -.37 if y < -.4 else y * .925 - .005, .016) for x, y in rot], .010, RICH, 8)]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.30, location=(0, -.02, .03)); orb = bpy.context.object; orb.scale = (1, 1, .55); ORB = mat('orb', (.09, .035, .55), 0, .04, (.45, .12, .95), 0, 2.4, emit=.55, extra=coat); orb.data.materials.append(ORB); orb.data.polygons.foreach_set('use_smooth', [True] * len(orb.data.polygons)); s_ += [orb, ring(circ((0, -.02), .315, 80, .03), .034, RICH), facet((0, -.02), .15, .22, .185, .02, LIGHT, 4), facet((0, -.02), .07, .3, .186, .02, LIGHT, 4, math.pi / 4)]
    for k in range(5):
        a = math.radians(162 - 36 * k); c = (.60 * math.cos(a), .10 + .325 * math.sin(a) - .02); r = .062; s_.append(ring(circ(c, r + .012, 30, .020), .008, RICH, 6)); ph = (k - 2) / 2; L = [(c[0] + r * math.cos(t), c[1] + r * math.sin(t), .022) for t in [math.pi / 2 - math.pi * j / 20 for j in range(21)]]; sgn = -1 if k < 2 else 1; e = {0: .72, 1: 0, 2: -1, 3: 0, 4: .72}[k]
        s_.append(mesh('ph', [(c[0] + sgn * (x - c[0]), y, z) for x, y, z in L] + [(c[0] + sgn * e * (x - c[0]), y, z) for x, y, z in L], [(j, j + 1, 22 + j, 21 + j) for j in range(20)], LIGHT, smooth=False))
    for sg in (-1, 1):
        for x, y_, r in ((.46, -.26, .030), (.62, -.15, .052), (.50, .03, .026), (.69, -.30, .024), (.55, -.32, .018), (.70, -.02, .020)): s_.append(facet((sg * x, y_), r, .30, .018, .012, LIGHT, 4))   # stars without lines: lines would look like letters
    objs.append(side(s_))
    # the short side: lever with a gem, dial, two small stones
    e_ = [plate(rr(.10, .72, .045, c=(0, .12)), -.012, .02, STEELD, .003), ring([(x, y, .010) for x, y in rr(.15, .77, .07, 8, (0, .12))], .016, RICH, 8), plate(rr(.42, .13, .06, c=(0, .26)), .03, .13, RICH, .035)] + gemcut((0, .26), .045, .162, AMETH, 6) + [plate([(x, y) for x, y, _ in circ((0, -.36), .145, 60)], -.01, .10, RICH, .02), ring(circ((0, -.36), .19, 60, .008), .014, RICH, 8), tube('mark', [Vector((0, -.36, .095)), Vector((.055, -.27, .095))], .012, LIGHT, seg=6)] + gemcut((-.31, -.22), .042, .006, SAPP, 6) + gemcut((.31, -.22), .042, .006, mat('ruby', (.75, .02, .03), 0, .05, emit=.4, extra=coat), 6)
    objs.append(group(e_, Matrix.Translation((-W_ / 2 - .002, 0, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')))
    light((0, -.1, H_ / 2 + .25), .6, 16, (1, .45, .10), (0, 0, 3)); root = bpy.data.objects.new('root', None); scn.collection.objects.link(root); bpy.context.view_layer.update()
    for o in list(scn.objects):
        if o is not root and o.parent is None: o.parent = root
    root.rotation_euler = (0, 0, math.radians(33)); at, scale, cam_el = Vector((-.02, 0, .13)), 3.30, 22
elif what in ('mahogany', 'lights'):
    U = 1 / 100; half = {'mahogany': 236.5, 'lights': 239.5}[what] * U; hole = 170.6 * U; ro, ri = {'mahogany': (.06, .02), 'lights': (.37, .13)}[what]
    def contour(h, r, per=360):   # points all the way around, same parameter for the outer and the inner edge
        P = []
        for side_ in range(4):
            for k in range(per):   # each side ends on the diagonal, in the middle of the round corner
                t = -1 + 2 * k / per; x = t * (h - r + r * math.sqrt(.5)); ex = max(0, abs(x) - (h - r)); y = h - r + math.sqrt(max(0, r * r - ex * ex)); a = -side_ * math.pi / 2
                P.append((x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), side_, t))
        return P
    O, I = contour(half, ro), contour(hole, ri); n = len(O); V = 90
    if what == 'mahogany':
        def leafh(u, v):   # carved laurel along the middle of the bar: pairs of leaves that grow from a stem
            p = .26; k = math.floor(u / p); best = 0
            for j in (k - 1, k, k + 1):
                for sg in (-1, 1):
                    x, y = u - j * p, (v - .5) * .66; a = x * .80 + sg * y * .60; b = -x * .60 + sg * y * .80; L, w = .235, .055; s_ = a / L
                    if 0 < s_ < 1: ww = w * math.sin(math.pi * s_ ** .8); d = 1 - abs(b) / max(ww, 1e-4); best = max(best, .050 * min(1, max(0, d) * 2.2) * (1 - .3 * s_) + .014 * max(0, 1 - abs(b) / .010) if d > 0 else 0)
            st = abs((v - .5) * .66); return max(best, .040 * max(0, 1 - (st / .016) ** 2))
        def prof(v): return .30 * (.5 + .5 * math.sin(min(1, v / .13) * math.pi - math.pi / 2)) - .10 * math.exp(-((v - .19) / .035) ** 2) - .055 * (1 if .235 < v < .765 else 0) - .08 * math.exp(-((v - .82) / .03) ** 2) - .12 * max(0, (v - .88) / .12) ** 1.5
        def grain(nt, b, tc):
            uv = nt.nodes.new('ShaderNodeUVMap')   # satin wood without varnish: varnish reflects the lamps and turns the carving grey
            mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (4.5, 26, 1); nt.links.new(uv.outputs[0], mp.inputs[0]); t = N(nt, 'ShaderNodeTexNoise', Scale=1.0, Detail=8, Distortion=1.3); nt.links.new(mp.outputs[0], t.inputs['Vector']); r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .36; r.color_ramp.elements[1].position = .66; r.color_ramp.elements[0].color = (.060, .010, .005, 1); r.color_ramp.elements[1].color = (.33, .072, .028, 1); nt.links.new(t.outputs['Fac'], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs['Base Color'])
        SKIN = mat('mahog', (.2, .04, .02), 0, .50, extra=grain)
    else:
        def prof(v): return .22 * math.sqrt(max(0, 1 - (1 - min(1, v / .10)) ** 2)) - .11 * (.5 + .5 * math.tanh((v - .16) / .012)) + .10 * (.5 + .5 * math.tanh((v - .85) / .012)) - .10 * max(0, (v - .92) / .08) ** 2
        SKIN = mat('red', (.20, .0015, .003), 0, .44, (.34, .004, .006), .02, 3, extra=lambda nt, b, tc: (setattr(b.inputs['Coat Weight'], 'default_value', .35), setattr(b.inputs['Coat Roughness'], 'default_value', .22)))
    vs, uv = [], []
    for i in range(n):
        for j in range(V + 1):
            v = j / V; x = O[i][0] * (1 - v) + I[i][0] * v; y = O[i][1] * (1 - v) + I[i][1] * v; z = prof(v); u = O[i][3] * (half * (1 - v) + hole * v)
            if what == 'mahogany' and .235 < v < .765: z += leafh(abs(u), v) * min(1, max(0, (hole + .33 - abs(u)) / .05 + 1))
            vs.append((x, y, z)); uv.append((O[i][2] * 1.7 + (u / half * .5 + .5), v * .24 + O[i][2] * .31))
    objs = [mesh('skin', vs, [((i % n) * (V + 1) + j, (i % n) * (V + 1) + j + 1, ((i + 1) % n) * (V + 1) + j + 1, ((i + 1) % n) * (V + 1) + j) for i in range(n) for j in range(V)], SKIN, uv=uv)]
    def mid(v, z, step=1): return [(O[i][0] * (1 - v) + I[i][0] * v, O[i][1] * (1 - v) + I[i][1] * v, z) for i in range(0, n, step)]
    if what == 'mahogany':
        objs += [ring(mid(.235, .262, 4), .020, RICH), ring(mid(.765, .262, 4), .020, RICH), ring(mid(.955, .20, 4), .030, RICH)]
        for i in range(0, n, 12): objs.append(ball(Vector(mid(.09, .285)[i]), .020, RICH))
        EMER = mat('emerald', (.012, .42, .13), 0, .05, emit=.35, extra=coat)
        for sx in (-1, 1):   # sculpted corners: stepped plate, scrolls, one emerald
            for sy in (-1, 1):
                b_, e_ = half + .058, half - .005; q = [(b_ - .10, b_), (e_ - 1.02, b_), (e_ - 1.05, e_ - .13), (e_ - .92, e_ - .27), (e_ - .78, e_ - .33), (e_ - .70, e_ - .48), (e_ - .64, e_ - .64), (e_ - .48, e_ - .70), (e_ - .33, e_ - .78), (e_ - .27, e_ - .92), (e_ - .13, e_ - 1.05), (b_, e_ - 1.02), (b_, b_ - .10), (b_ - .03, b_ - .03)]; Q = [(sx * x, sy * y) for x, y in q]; Q = Q if sx * sy > 0 else Q[::-1]; objs += [plate(Q, .18, .16, SATIN, .035), ring([(x, y, .345) for x, y in [(sx * (b_ - .05 + (px - b_) * .93), sy * (b_ - .05 + (py - b_) * .93)) for px, py in q]], .013, RICH, 8)]   # the corners stick out a little, as on today's frame
                c = (sx * (half - .335), sy * (half - .335)); objs += gemcut(c, .135, .36, EMER, 8, 1, .45) + [ring(circ(c, .195, 48, .345), .014, RICH, 8), spiral((sx * (half - .74), sy * (half - .155)), .105, 1.4, 0 if sx < 0 else math.pi, sx * sy, .348, .020, RICH), spiral((sx * (half - .155), sy * (half - .74)), .105, 1.4, 0 if sx < 0 else math.pi, sx * sy, .348, .020, RICH)]
                for k in range(5): a = math.radians(-20 + 32.5 * k); d = (-sx * math.cos(a), -sy * math.sin(a)); objs.append(leaf((c[0] + d[0] * .20, c[1] + d[1] * .20), (c[0] + d[0] * .345, c[1] + d[1] * .345), .035, .34, RICH))
        c = (0, half - .335); objs += gemcut(c, .13, .33, EMER, 8, 1.35, .45)
        for sg in (-1, 1): objs += [spiral((sg * .33, half - .335), .12, 1.4, 0 if sg < 0 else math.pi, sg, .325, .022, RICH)] + [leaf((sg * (.20 + .02 * k), half - .335 + (k - 1) * .05), (sg * (.44 - .06 * abs(k - 1)), half - .335 + (k - 1) * .19), .035, .31, RICH) for k in (0, 2)]
    else:
        objs += [ring(mid(.055, .215, 3), .034, RICH, 12), ring(mid(.905, .195, 3), .034, RICH, 12), ring(mid(.17, .135, 3), .010, RICH, 8), ring(mid(.80, .135, 3), .010, RICH, 8)]; GLASS = mat('glass', (1, .50, .12), 0, .06, emit=1.5, extra=coat); STUD = mat('stud', (.96, .58, .14), .5, .36, emit=.22); CORE = mat('core', (1, .84, .46), emit=3.2); m_ = (half + hole) / 2 + .01; pos = [(x * .67, sy * m_) for sy in (-1, 1) for x in (-2, -1, 0, 1, 2)] + [(sx * m_, y * .67) for sx in (-1, 1) for y in (-2, -1, 0, 1, 2)] + [(sx * (m_ - .045), sy * (m_ - .045)) for sx in (-1, 1) for sy in (-1, 1)]
        for c in pos: objs += [plate([(c[0] + (.215 if (k // 2) % 2 else .188) * math.cos(math.pi * k / 16), c[1] + (.215 if (k // 2) % 2 else .188) * math.sin(math.pi * k / 16)) for k in range(32)], .10, .07, RICH, .012), ring(circ(c, .158, 48, .175), .024, SATIN, 10), ball(Vector((*c, .19)), .138, GLASS, (1, 1, .95)), ball(Vector((*c, .235)), .085, CORE)]
        for sg in (-1, 1):
            for k in (-1.5, -.5, .5, 1.5): objs += [facet((k * .67, sg * m_), .088, .42, .11, .045, STUD, 4), facet((sg * m_, k * .67), .088, .42, .11, .045, STUD, 4)]
    group(objs, stand(0, 0, 0)); at, scale, cam_el = Vector((0, 0, 0)), 5.12, 0; warm = .8 if what == 'mahogany' else .42
light((-3.2, -3.6, 3.2), 2.4, 400 * warm, (1, .76, .44), at); light((1.0, -5.5, 1.0), 5, 170 * warm, (1, .88, .76), at); light((-1.0, -5.0, -2.2), 5, 150 * warm, (1, .82, .56), at); frame = what in ('mahogany', 'lights'); light((5.4, 1.6, 2.6) if frame else (3.6, 1.6, .8), 2, 560 if not frame else 420 if what == 'mahogany' else 260, (.52, .26, 1), at); light((3.0, -1.6, -1.6), 2, 90, (.55, .30, 1), at); light((-2.6, 3.0, 2.4), 2, 240, (1, .6, .24), at)   # a frame reaches the edge of the picture: its purple lamp stands further away
render(out, SIZE, SIZE, at, cam_el, scale, SPP)
