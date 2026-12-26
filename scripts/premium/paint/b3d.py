"""Shared helpers for the 3D models (Blender): materials, meshes, tubes, gears, stars."""
import bpy, math, random
from mathutils import Vector, Matrix, noise
rnd = random.Random(4); bpy.ops.wm.read_factory_settings(use_empty=True); scn = bpy.context.scene
def N(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items(): n.inputs[k.replace('_', ' ')].default_value = v
    return n
def mat(name, col, metal=0, rough=.5, noisy=None, bump=0, scale=4, sheen=0, emit=0, trans=0, extra=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); c4 = (*col, 1); b.inputs['Base Color'].default_value = c4; b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    t = N(nt, 'ShaderNodeTexNoise', Scale=scale, Detail=7, Roughness=.62); tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], t.inputs['Vector'])
    if noisy:
        r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .70; r.color_ramp.elements[0].color = c4; r.color_ramp.elements[1].color = (*noisy, 1); nt.links.new(t.outputs['Fac'], r.inputs['Fac']); nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    if bump: q = N(nt, 'ShaderNodeBump', Strength=bump, Distance=.05); nt.links.new(t.outputs['Fac'], q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .35; b.inputs['Sheen Tint'].default_value = (.45, .55, 1, 1)
    if emit: b.inputs['Emission Color'].default_value = c4; b.inputs['Emission Strength'].default_value = emit
    if trans: b.inputs['Transmission Weight'].default_value = trans
    if extra: extra(nt, b, tc)
    return m
GOLD = mat('gold', (.62, .34, .09), .9, .28, (.95, .62, .22), .18, 6); BRASS = mat('brass', (.36, .19, .06), .9, .34, (.80, .48, .17), .22, 7); DARK = mat('dark', (.05, .035, .05), .6, .5)
def mesh(name, vs, fs, m, smooth=True, sub=0, solid=0, bev=0, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in vs], [], fs); me.validate(); me.update()
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if uv:
        l = me.uv_layers.new(name='uv')
        for i, lp in enumerate(me.loops): l.data[i].uv = uv[lp.vertex_index]
    o = bpy.data.objects.new(name, me); scn.collection.objects.link(o); me.materials.append(m)
    if solid: q = o.modifiers.new('t', 'SOLIDIFY'); q.thickness = solid; q.offset = 0
    if bev: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 3; q.limit_method = 'ANGLE'; q.angle_limit = math.radians(35)
    if sub: q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
    return o
def frame(pts, up=Vector((0, -1, 0))):
    n = len(pts); T = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]; A = []
    a = (up - T[0] * up.dot(T[0])).normalized()
    for t in T: a = (a - t * a.dot(t)).normalized(); A.append(a)
    return T, A
def tube(name, pts, rad, m, seg=16, closed=False, flat=1.0, sub=0):
    T, A = frame(pts); vs = []; n = len(pts)
    for i, p in enumerate(pts):
        a, b = A[i], T[i].cross(A[i]); r = rad(i / (n - 1)) if callable(rad) else rad
        vs += [p + (a * math.cos(q) * flat + b * math.sin(q)) * r for q in [2 * math.pi * e / seg for e in range(seg)]]
    fs = [(i * seg + e, i * seg + (e + 1) % seg, ((i + 1) % n) * seg + (e + 1) % seg, ((i + 1) % n) * seg + e) for i in range(n if closed else n - 1) for e in range(seg)]
    if not closed: fs += [tuple(range(seg))[::-1], tuple(range((n - 1) * seg, n * seg))]
    return mesh(name, vs, fs, m, sub=sub)
def ball(p, r, m, sc=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=r, location=p); o = bpy.context.object; o.scale = sc; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o
def onto(o, p, n, up=Vector((0, 0, 1)), spin=0):
    z = n.normalized(); x = up.cross(z); x = x.normalized() if x.length > 1e-4 else Vector((1, 0, 0)); y = z.cross(x); o.matrix_world = Matrix.Translation(p) @ Matrix((x, y, z)).transposed().to_4x4() @ Matrix.Rotation(spin, 4, 'Z')
def outline(poly, th, m, bev=.008, hole=None):
    """a flat plate of some outline (list of x,y), lying in the xy plane; hole: radius of a round hole"""
    n = len(poly)
    if hole: inner = [(hole * math.cos(2 * math.pi * i / n + math.atan2(poly[0][1], poly[0][0])), hole * math.sin(2 * math.pi * i / n + math.atan2(poly[0][1], poly[0][0]))) for i in range(n)]
    else: inner = [(0, 0)] * n
    vs, fs = [], []
    for z in (th, 0): vs += [(x, y, z) for x, y in poly] + [(x, y, z) for x, y in inner]
    for i in range(n): j = (i + 1) % n; fs += [(i, j, n + j, n + i), (3 * n + i, 3 * n + j, 2 * n + j, 2 * n + i), (2 * n + i, 2 * n + j, j, i)] + ([(n + i, n + j, 3 * n + j, 3 * n + i)] if hole else [])
    o = mesh('plate', vs, fs, m, smooth=False); w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-5; b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(30); return o
def gear(p, n, r, teeth, m, th=.05, spin=0, spokes=5):
    poly = []
    for i in range(teeth):
        for a, k in ((-.30, .86), (-.18, 1.0), (.18, 1.0), (.30, .86)): q = 2 * math.pi * (i + a * .9) / teeth; poly.append((r * k * math.cos(q), r * k * math.sin(q)))
    parts = [(outline(poly, th, m, r * .03, r * .62), 0)]
    hub = [(r * .22 * math.cos(q), r * .22 * math.sin(q)) for q in [2 * math.pi * i / 24 for i in range(24)]]; parts.append((outline(hub, th * 1.5, m, r * .03), 0))
    for i in range(spokes): parts.append((outline([(r * .1, -r * .06), (r * .7, -r * .05), (r * .7, r * .05), (r * .1, r * .06)], th * .8, m, r * .02), 2 * math.pi * i / spokes))
    for o, s in parts: onto(o, p, n, spin=spin + s)
def star(p, n, r, m, pts=5, ratio=.42, th=.03, spin=math.pi / 2):
    poly = [((r if i % 2 == 0 else r * ratio) * math.cos(math.pi * i / pts), (r if i % 2 == 0 else r * ratio) * math.sin(math.pi * i / pts)) for i in range(pts * 2)]
    k = len(poly); o = mesh('star', [(x, y, 0) for x, y in poly] + [(0, 0, th * 1.8)], [(i, (i + 1) % k, k) for i in range(k)] + [tuple(range(k))[::-1]], m, smooth=False); onto(o, p + n.normalized() * .004, n, spin=spin)
def bez(P, s):
    a = [Vector(p) for p in P]
    while len(a) > 1: a = [a[i].lerp(a[i + 1], s) for i in range(len(a) - 1)]
    return a[0]
def catmull(P, n, closed=False):
    P = [Vector(p) for p in P]; k = len(P); o = []
    for i in range(k if closed else k - 1):
        g = lambda j: P[j % k] if closed else P[max(0, min(k - 1, j))]; a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for e in range(n): t = e / n; o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return o if closed else o + [P[-1]]
def light(off, size, power, col, at=(0, 0, 0)):
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); scn.collection.objects.link(o); o.location = Vector(at) + Vector(off); o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()

def render(out, w, h, cam_at, el, scale, spp, border=None):
    wd = bpy.data.worlds.new('w'); scn.world = wd; wd.use_nodes = True; bg = next(n for n in wd.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.16, .11, .20, 1); bg.inputs[1].default_value = .8
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scn.collection.objects.link(cam); scn.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = scale; e = math.radians(el); cam.location = Vector(cam_at) + Vector((0, -20 * math.cos(e), 20 * math.sin(e))); cam.rotation_euler = (math.pi / 2 - e, 0, 0)
    R = scn.render; R.engine = 'CYCLES'; scn.cycles.samples = spp; scn.cycles.use_denoising = True; scn.cycles.device = 'CPU'; R.film_transparent = True; R.resolution_x, R.resolution_y = w, h; scn.view_settings.view_transform = 'Standard'; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; R.filepath = out
    if border: R.use_border = R.use_crop_to_border = True; R.border_min_x, R.border_min_y, R.border_max_x, R.border_max_y = border
    bpy.ops.render.render(write_still=True)
