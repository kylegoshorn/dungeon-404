"""Models and renders the Viking helmet for one character, in that character's pose and light.
Canvas units are pixels of the 1024 canvas (portrait at 128,224). Usage: python helmet.py <who> <out.png> [scale] [samples]"""
import bpy, math, sys, json
from mathutils import Vector, Matrix, noise
who, out = sys.argv[1], sys.argv[2]; SC = float(sys.argv[3]) if len(sys.argv) > 3 else 3; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 96
AT = (128, 224)
C = {
 # cx, cy: centre of the opening in portrait pixels; rx: half width; h: dome height; n: 2 = round, 5 = box; v0: height of the horn sockets (0-1)
 # az: horns moved toward the front (degrees); sl, sr: how far the left and right horn spread; ll, lr: their length
 'human':   dict(cx=398, cy=103.5,  rx=61.5, ry=.98, h=58,  yaw=27, pitch=3.2, roll=1.6,   n=2.05, v0=.36, az=0,  sl=1.0, sr=1.0, ll=.95, lr=.92, crop=(280, -110, 250)),
 'robot':   dict(cx=381, cy=102.5,  rx=55.5, ry=.92, h=62,  yaw=21, pitch=1.5, roll=-4.8, n=5.2, v0=.50, az=0,  sl=.60, sr=.86, ll=1.1, lr=1.05, crop=(250, -110, 260)),
 'raccoon': dict(cx=393, cy=107, rx=59, ry=.98, h=62,  yaw=30, pitch=13, roll=-13, n=2.1,  v0=.46, az=16, sl=.78, sr=.34, ll=1.0, lr=1.05, crop=(260, -110, 260)),
 'humang':  dict(cx=396, cy=98.5, rx=60.5, ry=.98, h=57, yaw=27, pitch=3.2, roll=2.0, n=2.05, v0=.36, az=0, sl=1.0, sr=1.0, ll=.95, lr=.92, crop=(276, -115, 250)),
 'robotg':  dict(cx=391, cy=101, rx=57.5, ry=.92, h=62, yaw=21, pitch=1.5, roll=-3.4, n=5.2, v0=.50, az=0, sl=.60, sr=.86, ll=1.1, lr=1.05, crop=(258, -112, 266)),
 'raccoong':dict(cx=399, cy=103.5, rx=50, ry=.98, h=55, yaw=30, pitch=13, roll=-12, n=2.1, v0=.50, az=30, sl=.42, sr=.34, ll=1.0, lr=1.05, crop=(276, -100, 240)),
 'slimeg':  dict(cx=386, cy=124, rx=113, ry=.98, h=108, yaw=30, pitch=13, roll=-17, n=2.05, v0=.34, az=0, sl=.86, sr=.84, ll=.90, lr=.80, crop=(160, -190, 440)),
 'slime':   dict(cx=377, cy=126, rx=119, ry=.98, h=112, yaw=30, pitch=13, roll=-19, n=2.05, v0=.34, az=0,  sl=.86, sr=.84, ll=.90, lr=.80, crop=(150, -190, 440)),
}[{'humanfit': 'human', 'humanready': 'human', 'humangready': 'humang'}.get(who, who)]
if who == 'humanfit': import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from heads import pose; C.update(pose('viking', who)); C.setdefault('h', 58); C['h'] = C['h'] * C['rx'] / 61.5
READY = who in ('humanready', 'humangready')
if READY: import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from heads import pose; C.update({'h': .97 * pose('viking', who)['rx'], **pose('viking', who)})
rx, ry, H, N = C['rx'], C['rx'] * C['ry'], C['h'], C['n']
bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene

# ---------- materials
def mat(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); build(nt, b); return m
def tex(nt, scale, detail=6, rough=.6, dist=0.0):
    c = nt.nodes.new('ShaderNodeTexCoord'); t = nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = dist
    nt.links.new(c.outputs['Object'], t.inputs['Vector']); return t
def ramp(nt, src, stops):
    r = nt.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for q, (p, col) in zip(e, stops): q.position = p; q.color = (*col, 1) if len(col) == 3 else col
    nt.links.new(src, r.inputs['Fac']); return r
def bump(nt, b, src, strength, dist):
    n = nt.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist; nt.links.new(src, n.inputs['Height'])
    prev = b.inputs['Normal'].links
    if prev: nt.links.new(prev[0].from_socket, n.inputs['Normal'])
    nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
k = 1 / rx
def steel(nt, b):
    big = tex(nt, 2.6 * k, 7, .62, .6); col = ramp(nt, big.outputs['Fac'], [(.30, (.052, .046, .045)), (.47, (.155, .130, .112)), (.60, (.255, .205, .165)), (.74, (.30, .125, .045))])
    nt.links.new(col.outputs['Color'], b.inputs['Base Color']); b.inputs['Metallic'].default_value = .78
    r = ramp(nt, tex(nt, 6 * k, 5).outputs['Fac'], [(.35, (.34,) * 3), (.68, (.58,) * 3)]); nt.links.new(r.outputs['Color'], b.inputs['Roughness'])
    v = nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 5.2 * k; v.feature = 'SMOOTH_F1'; nt.links.new(nt.nodes.new('ShaderNodeTexCoord').outputs['Object'], v.inputs['Vector'])
    bump(nt, b, v.outputs['Distance'], .40, rx * .045); bump(nt, b, tex(nt, 13 * k, 6).outputs['Fac'], .22, rx * .02)
def bronze(nt, b):
    col = ramp(nt, tex(nt, 5 * k, 7, .62, .4).outputs['Fac'], [(.30, (.17, .058, .018)), (.46, (.46, .185, .055)), (.60, (.72, .335, .10)), (.78, (.86, .50, .19))])
    nt.links.new(col.outputs['Color'], b.inputs['Base Color']); b.inputs['Metallic'].default_value = .82
    r = ramp(nt, tex(nt, 9 * k, 5).outputs['Fac'], [(.35, (.30,) * 3), (.68, (.52,) * 3)]); nt.links.new(r.outputs['Color'], b.inputs['Roughness'])
    bump(nt, b, tex(nt, 9 * k, 6).outputs['Fac'], .30, rx * .022)
def trim(nt, b): b.inputs['Base Color'].default_value = (.86, .50, .17, 1); b.inputs['Metallic'].default_value = .85; b.inputs['Roughness'].default_value = .30; bump(nt, b, tex(nt, 14 * k, 4).outputs['Fac'], .18, rx * .012)
def gold(nt, b): b.inputs['Base Color'].default_value = (.80, .56, .28, 1); b.inputs['Metallic'].default_value = .85; b.inputs['Roughness'].default_value = .28; bump(nt, b, tex(nt, 16 * k, 3).outputs['Fac'], .15, rx * .01)
def lining(nt, b): b.inputs['Base Color'].default_value = (.030, .016, .010, 1); b.inputs['Roughness'].default_value = .9
def ivory(nt, b):
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 't'; sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a.outputs['Color'], sep.inputs['Color'])
    mix = nt.nodes.new('ShaderNodeMath'); mix.operation = 'ADD'; n = tex(nt, 4.5 * k, 6, .6, 1.2); sc = nt.nodes.new('ShaderNodeMath'); sc.operation = 'MULTIPLY_ADD'; sc.inputs[1].default_value = .30; sc.inputs[2].default_value = -.15
    nt.links.new(n.outputs['Fac'], sc.inputs[0]); nt.links.new(sep.outputs['Red'], mix.inputs[0]); nt.links.new(sc.outputs[0], mix.inputs[1])
    col = ramp(nt, mix.outputs[0], [(.0, (.34, .20, .085)), (.16, (.66, .47, .25)), (.52, (.86, .72, .47)), (.76, (.62, .44, .25)), (.98, (.13, .068, .034))])
    nt.links.new(col.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .40; b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (rx * .09, rx * .05, rx * .025)
    bump(nt, b, sep.outputs['Green'], .60, rx * .040); bump(nt, b, tex(nt, 12 * k, 6, .6, 2.0).outputs['Fac'], .22, rx * .02)
M = {n: mat(n, f) for n, f in (('steel', steel), ('bronze', bronze), ('trim', trim), ('gold', gold), ('lining', lining), ('ivory', ivory))}
root = bpy.data.objects.new('helmet', None); scn.collection.objects.link(root)
def add(name, verts, faces, m, col=None, smooth=True, sub=0, bev=0):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.validate(); me.update()
    if col:
        a = me.color_attributes.new('t', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(col): a.data[i].color = (*c, 1)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); scn.collection.objects.link(o); o.parent = root; me.materials.append(M[m])
    if bev: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 3; q.limit_method = 'ANGLE'; q.angle_limit = math.radians(40)
    if sub: q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
    return o
# ---------- shape of the helmet: superellipse opening, domed profile
def ring(t):
    c, s = math.cos(t), math.sin(t); r = (abs(c) ** N + abs(s) ** N) ** (-1 / N); return r * c, r * s
def dome(t, v, grow=0.0):
    """v 0 (rim) to 1 (top). The wall first rises almost straight, then rounds over."""
    p = v * math.pi / 2; w = math.cos(p) ** (.80 if N < 3 else .60); z = math.sin(p) ** (1.0 if N < 3 else .92); x, y = ring(t)
    if N > 3: b = v ** 1.6; x = x * (1 - b) + math.cos(t) * b; y = y * (1 - b) + math.sin(t) * b
    return Vector((x * rx * w, y * ry * w, z * H)) * 1.0 + Vector((x * w, y * w, z)) * grow
def grid(f, nu, nv, closed=True):
    vs = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu if closed else nu + 1)]; w = nu if closed else nu + 1
    fs = [(j * w + i, j * w + (i + 1) % w, (j + 1) * w + (i + 1) % w, (j + 1) * w + i) for j in range(nv) for i in range(nu)]; return vs, fs
add('dome', *grid(lambda u, v: dome(u * 2 * math.pi, min(v, .9995)), 128, 48), 'steel')
bh = H * .27   # band height
def band_profile(t, z0, z1, off, thick):
    """closed rounded cross-section swept round the rim"""
def sweep(name, prof, m, nu=160, tilt=None):
    def f(u, w):
        t = u * 2 * math.pi; x, y = ring(t); r, z = prof[int(round(w * len(prof))) % len(prof)]
        return Vector((x * (rx + r), y * (ry + r), z))
    n = len(prof); vs = [f(i / nu, j / n) for j in range(n) for i in range(nu)]; fs = [(j * nu + i, j * nu + (i + 1) % nu, ((j + 1) % n) * nu + (i + 1) % nu, ((j + 1) % n) * nu + i) for j in range(n) for i in range(nu)]
    return add(name, vs, fs, m, sub=1)
T = rx * .062
sweep('band', [(-T * .6, -bh * .10), (T * .55, -bh * .10), (T, -bh * .02), (T * 1.05, bh * .35), (T * .9, bh * .78), (T * .45, bh * .90), (-T * .9, bh * .90)], 'bronze')
def roll_ring(name, r0, z0, rad, m): sweep(name, [(r0 + rad * math.cos(a), z0 + rad * math.sin(a)) for a in [i * math.pi / 5 for i in range(10)]], m)
roll_ring('lip', T * .55, -bh * .10, rx * .040, 'trim'); roll_ring('lip2', T * .30, bh * .92, rx * .028, 'trim')
sweep('inside', [(-T * .5, -bh * .12), (-rx * .16, -bh * .05), (-rx * .16, bh * .6), (-T * .5, bh * .6)], 'lining')
def surf(t, v, off):
    a = dome(t, v); e = 1e-3; du = dome(t + e, v) - dome(t - e, v); dv = dome(t, min(v + e, .9999)) - dome(t, v - e); n = du.cross(dv); n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
    if n.dot(a - Vector((0, 0, H * .2))) < 0: n = -n
    return a + n * off, n
# crest: a bronze strip from the front of the rim over the top to the back, with raised edges
def strip(name, w0, w1, off, m, edge=False, base=-math.pi / 2):
    ny, nx = 90, 10; vs = []; W = lambda s: w0 + (w1 - w0) * math.sin(s * math.pi)
    A0 = .165
    for j in range(ny + 1):
        s = j / ny; ang = A0 * math.pi / 2 + s * (math.pi - A0 * math.pi); y = -math.cos(ang); z = math.sin(ang)
        for i in range(nx + 1):
            x = (i / nx - .5) * 2 * W(s)
            # closest point of the dome for this direction
            v = max(.02, min(.9995, math.asin(min(1, z)) / (math.pi / 2))); t = -math.pi / 2 if y < 0 else math.pi / 2
            p = dome(t, v); rad = max(abs(p.y), 1e-3); drop = 0
            q = Vector((x, p.y, p.z));
            e = 1 - (x / rx) ** 2; q.y *= math.sqrt(max(.0, e)) if N < 3 else 1; q.z = p.z * (1 - .5 * (x / rx) ** 2 * (1 if N < 3 else .5))
            nrm = Vector((x / rx ** 2, q.y / ry ** 2, max(q.z, .05) / H ** 2)).normalized(); vs.append(q + nrm * off)
    w = nx + 1; fs = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(ny) for i in range(nx)]
    o = add(name, vs, fs, m); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = rx * .06; s.offset = -1; b = o.modifiers.new('b', 'BEVEL'); b.width = rx * .014; b.segments = 3; b.limit_method = 'ANGLE'; return o, vs, w, nx, ny
cw = rx * .185
o, vs, w, nx, ny = strip('crest', cw, cw * .86, rx * .055, 'bronze')
def tube(name, pts, rad, m, seg=10):
    vs, fs = [], []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = d.cross(Vector((0, 0, 1))); a = a.normalized() if a.length > 1e-4 else Vector((1, 0, 0)); b = d.cross(a)
        r = rad(i / (len(pts) - 1)) if callable(rad) else rad
        vs += [p + (a * math.cos(q) + b * math.sin(q)) * r for q in [2 * math.pi * e / seg for e in range(seg)]]
    fs = [(i * seg + e, i * seg + (e + 1) % seg, (i + 1) * seg + (e + 1) % seg, (i + 1) * seg + e) for i in range(len(pts) - 1) for e in range(seg)]; return add(name, vs, fs, m, sub=1)
for side in (0, nx): tube(f'edge{side}', [vs[j * w + side] for j in range(ny + 1)], rx * .022, 'trim')
def rivet(p, n, r, m='gold'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=r); o = bpy.context.object; o.parent = root; o.matrix_local = Matrix.Translation(p) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, .72, 1)); o.data.materials.append(M[m]); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
def bandpt(t):
    x, y = ring(t); e = .01; a, b = ring(t + e), ring(t - e); d = Vector(((a[0] - b[0]) * rx, (a[1] - b[1]) * ry, 0)); n = Vector((d.y, -d.x, 0)).normalized(); n = n if n.dot(Vector((x, y, 0))) > 0 else -n
    return Vector((x * (rx + T), y * (ry + T), bh * .40)), n
for i in range(14):
    t = -math.pi / 2 + i * 2 * math.pi / 14; p, n = bandpt(t); rivet(p, n, rx * (.072 if i else .092))
mid = lambda j: vs[j * w + nx // 2]
for s in (.20, .32, .44):
    j = int(s * ny); p = mid(j); d = (mid(j + 1) - mid(j - 1)).normalized(); n = Vector((0, d.z, -d.y)).normalized(); n = n if n.dot(p) > 0 else -n
    rivet(p, n, rx * .066); jb = ny - j; p2 = mid(jb); rivet(p2, Vector((n.x, -n.y, n.z)), rx * .066)
# spike
def cone(p, r, h, m):
    prof = [(1.25, 0), (1.25, .10), (1.0, .16), (.62, .42), (.30, .74), (.05, 1.0)]; seg = 32; vsx = [p + Vector((r * a * math.cos(q), r * a * math.sin(q), h * b)) for a, b in prof for q in [2 * math.pi * e / seg for e in range(seg)]]
    add('spike', vsx, [(i * seg + e, i * seg + (e + 1) % seg, (i + 1) * seg + (e + 1) % seg, (i + 1) * seg + e) for i in range(len(prof) - 1) for e in range(seg)] + [tuple(range((len(prof) - 1) * seg, len(prof) * seg))], m)
cone(Vector((0, 0, H * 1.02 + rx * .02)), rx * .115, rx * .27, 'gold')
# horns
def bez(P, s): a = [p.copy() for p in P];
def curve(P, s):
    a = [p.copy() for p in P]
    while len(a) > 1: a = [a[i].lerp(a[i + 1], s) for i in range(len(a) - 1)]
    return a[0]
for sg in (-1, 1):
    L, S = (C['ll'], C['sl']) if sg < 0 else (C['lr'], C['sr']); az = math.radians(C['az']); v0 = C['v0']; base, nrm = surf(-az if sg > 0 else math.pi + az, v0, 0); b = Vector((base.x * .93, base.y * .93, base.z)); R = rx * .235
    P = [b, b + Vector((sg * rx * .52 * S, -rx * .02, rx * .02)), b + Vector((sg * rx * 1.02 * S, -rx * .06, rx * .42 * L)), b + Vector((sg * rx * .86 * S, -rx * .10, rx * 1.02 * L)), b + Vector((sg * rx * .50 * S, -rx * .10, rx * 1.42 * L))]
    n, seg = 90, 32; pts = [curve(P, i / n) for i in range(n + 1)]; vsx, cols, fs = [], [], []; up = Vector((0, -1, 0))
    for i, p in enumerate(pts):
        s = i / n; d = (pts[min(i + 1, n)] - pts[max(i - 1, 0)]).normalized(); a = (up - d * up.dot(d)).normalized(); bb = d.cross(a)
        groove = (math.sin(s * 58 + 2.6 * math.sin(s * 7) + 1.1 * math.sin(s * 23)) * (.35 + .65 * noise.noise(Vector((s * 6, sg * 3, 0))) ** 2 * 3)) * (1 - s) ** 1.1; r = R * max(.012, (1 - s ** 1.55) ** .92) * (1 + .012 * groove)
        for e in range(seg): q = 2 * math.pi * e / seg; vsx.append(p + (a * math.cos(q) + bb * math.sin(q)) * r); cols.append((s, .5 + .22 * groove + .5 * noise.noise(Vector((math.cos(q) * 5, math.sin(q) * 5, s * 1.6 + sg * 9))) + .25 * noise.noise(Vector((math.cos(q) * 13, math.sin(q) * 13, s * 3))), 0))
    fs = [(i * seg + e, i * seg + (e + 1) % seg, (i + 1) * seg + (e + 1) % seg, (i + 1) * seg + e) for i in range(n) for e in range(seg)]
    add('horn', vsx, fs, 'ivory', cols)
    # bronze collar round the root of the horn, following the horn's own direction
    def collar(name, s0, s1, k0, k1, m, thick):
        idx = [s0 + (s1 - s0) * q / 6 for q in range(7)]; vv = []
        for q, s in enumerate(idx):
            p = curve(P, s); d = (curve(P, s + .01) - curve(P, max(0, s - .01))).normalized(); a = (up - d * up.dot(d)).normalized(); bb = d.cross(a); rr = R * (k0 + (k1 - k0) * q / 6)
            vv += [p + (a * math.cos(z) + bb * math.sin(z)) * rr for z in [2 * math.pi * e / 48 for e in range(48)]]
        o = add(name, vv, [(i * 48 + e, i * 48 + (e + 1) % 48, (i + 1) * 48 + (e + 1) % 48, (i + 1) * 48 + e) for i in range(6) for e in range(48)], m); z = o.modifiers.new('t', 'SOLIDIFY'); z.thickness = thick; z.offset = 1; y = o.modifiers.new('b', 'BEVEL'); y.width = rx * .012; y.segments = 3; y.limit_method = 'ANGLE'
    collar('collar', .0, .150, 1.16, 1.03, 'bronze', rx * .040); collar('collar2', .140, .170, 1.03, 1.00, 'trim', rx * .062)
    for e in range(8):
        q = 2 * math.pi * e / 8 + .35; s = .085; p = curve(P, s); d = (curve(P, s + .01) - curve(P, s - .01)).normalized(); a = (up - d * up.dot(d)).normalized(); bb = d.cross(a); nn = a * math.cos(q) + bb * math.sin(q); rivet(p + nn * (R * 1.085 + rx * .040), nn, rx * .036)
if READY:   # the head inside the helmet: invisible, but it hides the back of the rim, so the helmet goes round it
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1); o = bpy.context.object; o.scale = (rx * .93, ry * .93, H * .9); o.is_holdout = True; o.parent = root
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1, depth=2 * rx, location=(0, 0, -rx)); o = bpy.context.object; o.scale = (rx * 1.03, ry * 1.03, 1); o.is_holdout = True; o.parent = root
# ---------- pose, camera, light
root.matrix_world = Matrix.Translation((C['cx'] + AT[0], 0, -(C['cy'] + AT[1]))) @ Matrix.Rotation(math.radians(C['roll']), 4, 'Y') @ Matrix.Rotation(math.radians(C['pitch']), 4, 'X') @ Matrix.Rotation(math.radians(C['yaw']), 4, 'Z')
cen = Vector((C['cx'] + AT[0], 0, -(C['cy'] + AT[1]) + H * .5))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1024; cam.data.clip_end = 20000; cam.location = (512, -4000, -512); cam.rotation_euler = (math.pi / 2, 0, 0)
def light(name, off, size, power, col):
    l = bpy.data.lights.new(name, 'AREA'); l.size = size * rx; l.energy = power * rx * rx; l.color = col; o = bpy.data.objects.new(name, l); scn.collection.objects.link(o); o.location = cen + Vector(off) * rx; o.rotation_euler = (cen - o.location).to_track_quat('-Z', 'Y').to_euler()
light('key', (-3.4, -2.6, 2.9), 2.2, 185, (1, .66, .27)); light('fill', (1.2, -5.0, 1.2), 4.5, 62, (1, .80, .62)); light('rim', (3.3, 2.2, 1.0), 1.5, 235, (.50, .25, 1)); light('rim2', (2.9, -.6, -1.0), 1.2, 34, (.52, .28, 1)); light('back', (-3.0, 2.8, 1.2), 1.4, 120, (1, .55, .16)); light('top', (-.6, -1.4, 4.6), 1.6, 50, (1, .86, .66))
if who == 'slime': light('glow', (.5, -2.0, -2.2), 1.8, 30, (.25, 1, .45))
if who == 'robot': light('screen', (.6, -2.4, -2.0), 1.4, 7, (.55, 1, .25))
wd = bpy.data.worlds.new('w'); scn.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); g = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Generated'], sx.inputs[0]); mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1; nt.links.new(sx.outputs[0], mp.inputs[0])
r = ramp(nt, mp.outputs[0], [(.05, (.62, .34, .11)), (.42, (.10, .065, .055)), (.62, (.055, .04, .06)), (.95, (.21, .10, .46))]); nt.links.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 1.0
x, y, wdt = C['crop']; R_ = scn.render; R_.engine = 'CYCLES'; scn.cycles.samples = SPP; scn.cycles.use_denoising = True; scn.cycles.device = 'CPU'; R_.film_transparent = True; R_.resolution_x = R_.resolution_y = 1024; R_.resolution_percentage = int(SC * 100)
# render only the helmet's own square
R_.use_border = True; R_.use_crop_to_border = True; X0, Y0 = x + AT[0], y + AT[1]; R_.border_min_x = X0 / 1024; R_.border_max_x = (X0 + wdt) / 1024; R_.border_min_y = 1 - (Y0 + wdt) / 1024; R_.border_max_y = 1 - Y0 / 1024
scn.view_settings.view_transform = 'Standard'; scn.view_settings.look = 'None'; scn.view_settings.exposure = float(sys.argv[5]) if len(sys.argv) > 5 else 0
R_.image_settings.file_format = 'PNG'; R_.image_settings.color_mode = 'RGBA'; R_.filepath = out; bpy.ops.render.render(write_still=True); print(json.dumps({'box': [X0, Y0, wdt], 'scale': SC}))
