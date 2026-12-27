"""Models for four inventory pictures of lower rarity with a clear flaw (empty glass, flat paper, blank card, flat band).
Usage: python everyday3d.py monocle|envelope|visitor|rubberband <out.png> [size] [samples]"""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
exec(open(os.path.join(HERE, 'treasures3d.py')).read().split('\nwarm = 1.0\n')[0])   # the materials and small parts of the treasures, without their models
def nodes(nt):
    def M(op, *v):
        m = nt.nodes.new('ShaderNodeMath'); m.operation = op
        for i, x in enumerate(v): setattr(m.inputs[i], 'default_value', x) if isinstance(x, (int, float)) else nt.links.new(x, m.inputs[i])
        return m.outputs[0]
    return M
def ramp(nt, x, cols):
    r = nt.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(cols): e.new(.5)
    for q, (p, c) in zip(e, sorted(cols)): q.position = p; q.color = (*c, 1)
    nt.links.new(x, r.inputs[0]); return r.outputs[0]
def lathe(prof, m, n=144, wob=lambda a: 1): return mesh('lathe', [(r * wob(2 * math.pi * k / n) * math.cos(2 * math.pi * k / n), r * wob(2 * math.pi * k / n) * math.sin(2 * math.pi * k / n), z) for r, z in prof for k in range(n)], [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for i in range(len(prof) - 1) for k in range(n)], m)
def soft(poly, r, n=8):   # round the corners of a polygon
    o = []; k = len(poly)
    for i in range(k):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % k]); u, v = (a - p).normalized(), (b - p).normalized(); s, e = p + u * r, p + v * r
        o += [tuple(s.lerp(p, t).lerp(p.lerp(e, t), t)) for t in [j / n for j in range(n + 1)]]
    return o
def chain(P, pitch, wid, r, m):
    L = [0]
    for a, b in zip(P, P[1:]): L.append(L[-1] + (b - a).length)
    n = int(L[-1] / pitch)
    for k in range(n + 1):
        s = L[-1] * k / n; i = min(max(j for j in range(len(L)) if L[j] <= s + 1e-6), len(P) - 2); p = P[i].lerp(P[i + 1], (s - L[i]) / max(L[i + 1] - L[i], 1e-6)); t = (P[i + 1] - P[i]).normalized(); y = Vector((0, -1, 0)); x = t.cross(y).normalized(); q = math.radians(18 if k % 2 else 82); side = x * math.cos(q) + y * math.sin(q)
        ring([p + t * math.cos(a) * pitch * .72 + side * math.sin(a) * wid for a in [2 * math.pi * e / 26 for e in range(26)]], r, m, 9)
STEEL = mat('steel', (.34, .36, .40), .95, .26, (.62, .64, .68), .10, 7); warm = 1.0; cold = 560
if what == 'monocle':
    def dusk(nt, b, tc):
        M = nodes(nt); s = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], s.inputs[0]); nt.links.new(ramp(nt, M('ADD', M('MULTIPLY', M('SUBTRACT', s.outputs[1], s.outputs[0]), .24), .5), [(0, (.10, .035, .26)), (.45, (.010, .045, .13)), (1, (.016, .15, .24))]), b.inputs['Base Color']); nt.links.new(b.inputs['Base Color'].links[0].from_socket, b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .75; b.inputs['IOR'].default_value = 1.9; b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .02
    GLASS = mat('glass', (.02, .06, .12), 0, .05, extra=dusk); A = 1.16; q = math.radians(36); R = A / math.sin(q)
    objs = [lathe([(max(R * math.sin(q * k / 40), .0005), R * math.cos(q * k / 40) - R * math.cos(q) + .02) for k in range(41)], GLASS)]
    objs += [lathe([(1.12, .02), (1.13, .10), (1.17, .15), (1.22, .14), (1.25, .09), (1.27, .07), (1.40, .085), (1.52, .06), (1.54, .08), (1.57, .12), (1.62, .12), (1.65, .06), (1.65, -.06), (1.60, -.12), (1.12, -.12)], RICH)]
    v_ = lambda a, d=0: ((1.395 + .042 * math.sin(9 * a) + d) * math.cos(a), (1.395 + .042 * math.sin(9 * a) + d) * math.sin(a)); objs.append(ring([(*v_(2 * math.pi * k / 240), .092) for k in range(240)], .011, SATIN, 8))
    for k in range(18):   # a leaf vine on the band
        a = math.pi * 2 * (k + .5) / 18 - math.pi / 36; sg = -1 if k % 2 else 1; p = v_(a); q_ = math.atan2(p[1], p[0]) + math.radians(11.5); R_ = 1.395 - sg * .055; objs += [leaf(p, (R_ * math.cos(q_), R_ * math.sin(q_)), .044, .080, RICH, .050), leaf(p, ((1.395 + sg * .075) * math.cos(q_ - math.radians(6)), (1.395 + sg * .075) * math.sin(q_ - math.radians(6))), .024, .080, RICH, .034), ball(Vector((*v_(a - math.radians(7), -sg * .045), .092)), .017, RICH)]
    hx = 1.70; objs += [plate(rr(.26, .34, .06, c=(hx, 0)), -.09, .20, RICH, .025)] + gemcut((hx, 0), .085, .11, SAPP, 8, .85, .6)
    group(objs, stand(-.42, 0, .55, (0, 0, math.radians(-9)))); ex = -.42 + 1.98 * math.cos(math.radians(9)); ring([(ex + .16 * math.cos(a), -.32, .55 + .16 * math.sin(a)) for a in [2 * math.pi * k / 60 for k in range(60)]], .038, RICH)
    P = catmull([(ex + .02, -.33, .40), (ex + .06, -.34, -.10), (ex + .02, -.34, -.75), (ex - .26, -.34, -1.38), (ex - .86, -.34, -1.66), (ex - 1.42, -.34, -1.46)], 24); chain(P, .150, .066, .021, RICH)
    e = P[-1]; ring([(e.x - .10 + .085 * math.cos(a), e.y, e.z + .05 + .085 * math.sin(a)) for a in [2 * math.pi * k / 40 for k in range(40)]], .024, RICH); c = (e.x - .34, e.y, e.z + .16); group([lathe([(.0005, .07), (.10, .068), (.13, .05), (.15, .07), (.19, .07), (.205, .03), (.205, -.03), (.0005, -.03)], RICH, 72), facet((0, 0), .115, .42, .068, .035, SATIN, 5)], stand(*c))   # the chain ends at a small waistcoat button
    win = mat('win', (1, .74, .36), emit=5.5); W_, H_ = 1.30, 1.45; panes = [rr(W_, H_, .03, c=(sx * (W_ / 2 + .07), sy * (H_ / 2 + .07) - .25)) for sx in (-1, 1) for sy in (-1, 1)] + [[(sx * .07, H_ - .02)] + [(sx * (.07 + W_ * math.cos(a)), H_ + W_ * math.sin(a) - .02) for a in [math.pi / 2 * k / 12 for k in range(13)]] for sx in (-1, 1)]
    d = Vector((-.50, -.72, .52)).normalized() * 5.6; o_ = [mesh('pane', [(x, y, 0) for x, y in p], [tuple(range(len(p)))], win, smooth=False) for p in panes]; g = bpy.data.objects.new('w', None); scn.collection.objects.link(g); z = -d.normalized(); x = Vector((0, 0, 1)).cross(z).normalized(); g.matrix_world = Matrix.Translation(d + Vector((-.42, 0, .55))) @ Matrix((x, z.cross(x), z)).transposed().to_4x4()
    for o in o_: o.parent = g; o.visible_camera = False
    arc_ = [(k / 40, math.radians(-86 + 78 * k / 40)) for k in range(41)]; arc = [(math.cos(a), math.sin(a)) for t, a in arc_] + [((.88 + .115 * abs(2 * t - 1) ** 2) * math.cos(a), (.88 + .115 * abs(2 * t - 1) ** 2) * math.sin(a)) for t, a in arc_[::-1]]; m2 = 2 * math.radians(29); d2 = 5.0; soft_ = mat('softarc', (.62, .50, 1), emit=1.7)   # a thin crescent of light at the lower right of the glass
    o = mesh('arc', [(-.42 + d2 * math.tan(m2) * x, -d2, .55 + d2 * math.tan(m2) * y) for x, y in arc], [tuple(range(len(arc)))], soft_, smooth=False); o.visible_camera = False
    glass = objs[0]; warm = .72; at, scale, cam_el = Vector((-.04, 0, .06)), 4.40, 0
elif what == 'envelope':
    def laid(nt, b, tc):   # fine lines of laid paper and a few fibres
        w = N(nt, 'ShaderNodeTexWave', Scale=17, Distortion=.5, Detail=1); w.bands_direction = 'Y'; nt.links.new(tc.outputs['Object'], w.inputs['Vector']); f = N(nt, 'ShaderNodeTexNoise', Scale=26, Detail=5); nt.links.new(tc.outputs['Object'], f.inputs['Vector']); M = nodes(nt); q = N(nt, 'ShaderNodeBump', Strength=.24, Distance=.02); nt.links.new(M('ADD', M('MULTIPLY', w.outputs['Fac'], .22), f.outputs['Fac']), q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal']); b.inputs['Sheen Weight'].default_value = .2
    PAPER = mat('paper', (.78, .69, .50), 0, .80, (.90, .84, .68), 0, 2.2, extra=laid); EDGE = mat('edge', (.70, .40, .12), .8, .32, (.95, .62, .22), .1, 6); W, H = 3.35, 2.30; objs = [plate(soft([(-W / 2, -H / 2), (W / 2, -H / 2), (W / 2, H / 2), (-W / 2, H / 2)], .07), -.07, .11, PAPER, .02)]
    for sg in (-1, 1): objs.append(plate(soft([(sg * W / 2 * .995, H / 2 * .98), (sg * .10, .02), (sg * W / 2 * .995, -H / 2 * .98)][::-sg], .06), .045, .035, PAPER, .012))
    objs.append(plate(soft([(-W / 2 * .985, -H / 2 * .99), (W / 2 * .985, -H / 2 * .99), (0, .16)], .10), .095, .055, PAPER, .010)); al = math.radians(16)
    inner = plate(soft([(W / 2 * .88, H / 2 * .96), (-W / 2 * .88, H / 2 * .96), (0, -.08)], .1), .156, .004, mat('inside', (1, .60, .17), emit=11), .001); flap = [plate(soft([(W / 2 * .99, H / 2), (-W / 2 * .99, H / 2), (0, -.34)], .13), .165, .035, PAPER, .013)]
    rim = soft([(W / 2 * .90, H / 2 * .965), (-W / 2 * .90, H / 2 * .965), (0, -.20)], .12); flap.append(ring([(x, y, .202) for x, y in rim], .012, EDGE, 8))
    WAX = mat('wax', (.62, .27, .035), .45, .30, (.90, .50, .10), .20, 4); wob = lambda a: 1 + .050 * math.sin(8 * a + .4) + .028 * math.sin(3 * a + 1); seal = [lathe([(.56, .0), (.575, .05), (.55, .115), (.49, .15), (.43, .135), (.39, .085), (.375, .07)], WAX, 160, wob), lathe([(.40, .072), (.36, .040), (.0005, .040)], mat('field', (.30, .10, .012), .45, .36, (.46, .20, .03), .15, 4)), ring(circ((0, 0), .345, 90, .070), .014, WAX, 8), facet((0, 0), .315, .44, .040, .16, mat('shine2', (.96, .60, .16), .5, .34, emit=.32), 5)]
    for o in seal: o.location = (0, -.15, .195)
    T = Matrix.Translation((0, H / 2, .10)) @ Matrix.Rotation(-al, 4, 'X') @ Matrix.Translation((0, -H / 2, -.10)); fl = group(flap + seal, T); g = group(objs + [inner], stand(0, 0, 0, (0, math.radians(-12), 0))); fl.parent = g; fl.matrix_parent_inverse = Matrix.Identity(4); fl.matrix_basis = T
    for x, z, r in ((-1.80, 1.10, .055), (1.75, -1.35, .06), (-1.45, -1.55, .040), (1.95, 1.30, .035), (.2, 1.62, .045)): star(Vector((x, -.5, z)), Vector((0, -1, 0)), r, LIGHT, 4, .20, .01)
    at, scale, cam_el = Vector((0, 0, 0)), 4.35, -15; warm = .70; cold = 200
elif what == 'visitor':
    def weave(nt, b, tc):
        uv = nt.nodes.new('ShaderNodeUVMap'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs[0], s.inputs[0]); M = nodes(nt); u, v = s.outputs[0], s.outputs[1]; h = M('MAXIMUM', M('SINE', M('MULTIPLY', M('ADD', M('MULTIPLY', u, 230), M('MULTIPLY', v, 7)), 6.2832)), M('SINE', M('MULTIPLY', M('SUBTRACT', M('MULTIPLY', u, 230), M('MULTIPLY', v, 7)), 6.2832))); q = N(nt, 'ShaderNodeBump', Strength=.45, Distance=.018); nt.links.new(h, q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal'])
        e = M('ABSOLUTE', M('SUBTRACT', v, .5)); line = M('MULTIPLY', M('MULTIPLY', M('GREATER_THAN', e, .335), M('LESS_THAN', e, .375)), M('GREATER_THAN', M('FRACT', M('MULTIPLY', u, 78)), .38)); f = N(nt, 'ShaderNodeTexNoise', Scale=5, Detail=6); nt.links.new(tc.outputs['Object'], f.inputs['Vector']); worn = ramp(nt, M('ADD', M('MULTIPLY', f.outputs['Fac'], .7), M('MULTIPLY', M('ADD', h, 1.0), .12)), [(.30, (.010, .045, .20)), (.62, (.025, .125, .46)), (.85, (.10, .26, .60))]); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(line, mx.inputs[0]); nt.links.new(worn, mx.inputs[6]); mx.inputs[7].default_value = (.36, .52, .74, 1); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    BAND = mat('band', (.02, .10, .40), 0, .62, sheen=.35, extra=weave); P = catmull([(.03, -.02, .02), (.12, -.06, .36), (.52, -.16, .72), (1.02, -.12, 1.00), (1.42, .02, 1.40), (1.24, .16, 1.88), (.50, .20, 2.10), (-.40, .16, 2.02), (-1.18, .08, 1.74), (-1.46, -.02, 1.24), (-1.06, -.08, .86), (-.48, .06, .66), (-.13, .10, .34), (-.03, .03, .02)], 26); n = len(P); T, A = frame(P); vs, uv = [], []; wd = .150
    for i, p in enumerate(P):
        s = i / (n - 1); tw = .50 * math.sin(s * 2 * math.pi * 1.5 + .5) + .8 * math.exp(-((s - .33) / .07) ** 2) - .7 * math.exp(-((s - .68) / .07) ** 2); a = A[i]; b = T[i].cross(a); side = b * math.cos(tw) + a * math.sin(tw); no = a * math.cos(tw) - b * math.sin(tw)
        for k in range(13): v = k / 12; vs.append(p + side * (v - .5) * 2 * wd + no * (.012 * math.cos((v - .5) * math.pi))); uv.append((s, v))
    mesh('ribbon', vs, [(i * 13 + k, i * 13 + k + 1, (i + 1) * 13 + k + 1, (i + 1) * 13 + k) for i in range(n - 1) for k in range(12)], BAND, uv=uv, solid=.026)
    group([plate(rr(.50, .27, .03), -.13, .30, STEEL, .02), ball(Vector((-.17, 0, .172)), .028, STEEL, (1, 1, .5)), ball(Vector((.17, 0, .172)), .028, STEEL, (1, 1, .5))], stand(0, 0, .03)); ring([(.115 * math.cos(a), 0, -.19 + .10 * math.sin(a)) for a in [2 * math.pi * k / 50 for k in range(50)]], .024, STEEL); ball(Vector((0, 0, -.32)), .060, STEEL); group([plate(rr(.17, .40, .05), -.045, .09, STEEL, .02), ball(Vector((0, .07, .05)), .038, STEEL, (1, 1, .5)), plate(rr(.09, .13, .03, c=(0, -.09)), .045, .012, STEEL, .005)], stand(0, -.05, -.52))
    W_, H_ = 2.10, 1.46; SLEEVE = mat('sleeve', (.36, .45, .55), 0, .22, (.56, .65, .73), .05, 6, extra=coat)
    def scuff(nt, b, tc): coat(nt, b, tc); b.inputs['Coat Weight'].default_value = .5; b.inputs['Coat Roughness'].default_value = .22
    CARD = mat('card', (.60, .52, .38), 0, .55, (.80, .73, .58), .05, 2.6, extra=scuff); INK = mat('ink', (.012, .065, .26), 0, .5, (.03, .13, .40), .04, 9, extra=scuff); GREY = mat('grey', (.26, .25, .26), 0, .6, (.42, .40, .38), 0, 12); RED = mat('red', (.50, .045, .035), 0, .7, (.72, .30, .22), 0, 9); DOOR = mat('door', (.42, .17, .035), 0, .5, (.62, .30, .08), .15, 10); SKY = mat('sky', (.18, .36, .52), 0, .5, (.36, .56, .68), 0, 3)
    def foil(nt, b, tc):
        g = nt.nodes.new('ShaderNodeTexGradient'); g.gradient_type = 'RADIAL'; nt.links.new(tc.outputs['Object'], g.inputs['Vector']); M = nodes(nt); nt.links.new(ramp(nt, M('FRACT', M('MULTIPLY', g.outputs['Fac'], 3)), [(0, (.20, .75, .85)), (.25, (.45, .35, .95)), (.5, (.95, .40, .70)), (.75, (.95, .80, .35)), (1, (.20, .75, .85))]), b.inputs['Base Color'])
    FOIL = mat('foil', (.6, .7, .9), .75, .25, extra=foil)
    c = [plate(rr(W_, H_, .13), -.05, .08, SLEEVE, .02), ring([(x, y, .032) for x, y in rr(W_ - .07, H_ - .07, .10)], .022, SLEEVE, 8), plate(rr(W_ - .24, H_ - .36, .05, c=(0, -.07)), .030, .014, CARD, .006), plate(rr(W_ - .24, .22, .04, c=(0, H_ / 2 - .36)), .046, .006, INK, .003), plate(rr(.46, .10, .045, c=(0, H_ / 2 - .13)), .026, .010, DARK, .004), ring([(x, y, .036) for x, y in rr(.50, .14, .065, c=(0, H_ / 2 - .13))], .012, SLEEVE, 8)]
    c += [plate(rr(.60, .68, .04, c=(-.58, -.21)), .046, .006, SKY, .003), ring([(x, y, .053) for x, y in rr(.60, .68, .04, c=(-.58, -.21))], .011, INK, 6), plate([(-.58 + .175, -.52), (-.58 + .175, -.16)] + [(-.58 + .175 * math.cos(a), -.16 + .175 * math.sin(a)) for a in [math.pi * k / 14 for k in range(1, 14)]] + [(-.58 - .175, -.16), (-.58 - .175, -.52)][0:2], .053, .014, DOOR, .006), ball(Vector((-.47, -.30, .072)), .020, BRASS)]   # the photo shows only a door
    c += [plate(rr(l, .065, .03, c=(-.17 + l / 2, y)), .046, .005, GREY, .002) for l, y in ((.92, .03), (.66, -.13), (.78, -.29))]; H = [lathe([(.185, 0), (.180, .010), (.0005, .010)], FOIL, 20, lambda a: 1 + .05 * math.cos(20 * a)), facet((0, 0), .135, .45, .011, .018, FOIL, 6)]
    for o in H: o.location = (.62, -.42, .046)
    c += H; st = [ring(circ((0, 0), .185, 60, 0), .013, RED, 6), ring(circ((0, 0), .140, 60, 0), .006, RED, 6), facet((0, 0), .105, .44, -.004, .012, RED, 5)]
    for o in st: o.matrix_basis = Matrix.Translation((.10, -.46, .054)) @ Matrix.Rotation(math.radians(14), 4, 'Z')
    c += st; SCR = mat('scr', (.80, .78, .72), 0, .6); c += [tube('scratch', [Vector((x, y, .047)), Vector((x + dx / 2, y + dy / 2 + .006, .048)), Vector((x + dx, y + dy, .047))], .0035, SCR, seg=5) for x, y, dx, dy in ((.30, .34, .34, -.05), (.38, .30, .22, -.05), (-.78, .33, .16, .03), (.45, -.05, .30, .10))]
    group(c, stand(0, -.02, -1.36, (math.radians(-3), math.radians(5), 0))); at, scale, cam_el = Vector((0, 0, .06)), 4.60, 2; warm = .70
elif what == 'rubberband':
    def rubber(nt, b, tc):
        M = nodes(nt); s = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], s.inputs[0]); x, z = s.outputs[0], s.outputs[2]; f = N(nt, 'ShaderNodeTexNoise', Scale=3.2, Detail=8, Roughness=.65); nt.links.new(tc.outputs['Object'], f.inputs['Vector']); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (46, 46, 1.6); nt.links.new(tc.outputs['Object'], mp.inputs[0]); w = N(nt, 'ShaderNodeTexNoise', Scale=1.0, Detail=5, Roughness=.6); nt.links.new(mp.outputs[0], w.inputs['Vector'])
        st = M('MAXIMUM', M('SUBTRACT', 1.0, M('MULTIPLY', M('ABSOLUTE', x), 1.05)), 0.0); marks = M('MULTIPLY', M('MULTIPLY', st, 1.2), M('MAXIMUM', M('MULTIPLY', M('SUBTRACT', w.outputs['Fac'], .47), 6.0), 0.0)); tone = M('ADD', M('MULTIPLY', f.outputs['Fac'], .45), M('ADD', M('MULTIPLY', st, .26), M('MULTIPLY', M('MINIMUM', marks, 1.0), .17))); nt.links.new(ramp(nt, tone, [(.10, (.20, .006, .012)), (.32, (.46, .018, .020)), (.55, (.66, .070, .045)), (.95, (.93, .47, .33))]), b.inputs['Base Color'])
        ln = M('SINE', M('MULTIPLY', z, 58.0)); q = N(nt, 'ShaderNodeBump', Strength=.35, Distance=.02); nt.links.new(M('ADD', M('MULTIPLY', ln, .18), M('SUBTRACT', f.outputs['Fac'], M('MULTIPLY', marks, .5))), q.inputs['Height']); nt.links.new(q.outputs['Normal'], b.inputs['Normal']); b.inputs['Coat Weight'].default_value = .25; b.inputs['Coat Roughness'].default_value = .3; b.inputs['Subsurface Weight'].default_value = .12
    RUB = mat('rubber', (.5, .02, .02), 0, .42, extra=rubber); n = 260; sec = rr(.155, .56, .055, 5); q = len(sec); C = [Vector((2.05 * math.cos(a), math.sin(a) * (.40 + 1.22 * math.cos(a) ** 2), .07 * math.sin(2 * a + .6))) for a in [2 * math.pi * k / n for k in range(n)]]; vs = []
    for i, p in enumerate(C):
        t = (C[(i + 1) % n] - C[i - 1]).normalized(); no = Vector((t.y, -t.x, 0)).normalized(); k = .80 + .20 * min(abs(p.x) / 1.1, 1); lean = .10 * math.sin(math.pi * 2 * i / n * 3 + .8)
        for u, v in sec: vs.append(p + no * (u * (.80 + .20 * k) + lean * v * .8) + Vector((0, 0, v * k)))
    o = mesh('band', vs, [(i * q + e, ((i + 1) % n) * q + e, ((i + 1) % n) * q + (e + 1) % q, i * q + (e + 1) % q) for i in range(n) for e in range(q)], RUB); o.rotation_euler = (0, 0, math.radians(33)); at, scale, cam_el = Vector((0, 0, 0)), 4.35, 50; warm = .9; cold = 380
light((-3.2, -3.6, 3.2), 2.4, 400 * warm, (1, .76, .44), at); light((1.0, -5.5, 1.0), 5, 170 * warm, (1, .88, .76), at); light((-1.0, -5.0, -2.2), 5, 130 * warm, (1, .82, .56), at); light((3.6, 1.6, .8), 2, cold, (.52, .26, 1), at); light((3.0, -1.6, -1.6), 2, 80 if what != 'envelope' else 18, (.55, .30, 1), at); light((-2.6, 3.0, 2.4), 2, 240, (1, .6, .24), at)
if what == 'monocle':   # the glass mirrors only the window, not the lamps of the studio
    k = bpy.data.collections.new('noglass'); k.objects.link(glass); k.collection_objects[0].light_linking.link_state = 'EXCLUDE'
    for o in scn.objects:
        if o.type == 'LIGHT': o.light_linking.receiver_collection = k
render(out, SIZE, SIZE, at, cam_el, scale, SPP)
