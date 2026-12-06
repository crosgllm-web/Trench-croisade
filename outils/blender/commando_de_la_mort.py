# Commando de la Mort — sculpté d'après la vidéo du modèle Meshy (vues face, profil, dos).
# blender -b -P bl_commando.py -- out.glb preview_prefix
# Unités : mm. Z vers le haut, la figurine regarde +Y (=> -Z dans le jeu), sa droite est +X.
import bpy, bmesh, math, sys, random
from mathutils import Vector as V, Matrix, Quaternion

a = sys.argv[sys.argv.index('--') + 1:]
OUT, PREV = a[0], a[1]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

PAL = {  # nom: (couleur, métal, rugosité)
    'bronze': ('#9b7444', 0.75, 0.38),
    'bronze2': ('#7a5530', 0.7, 0.45),
    'rivet': ('#c9a466', 0.85, 0.3),
    'iron': ('#4d4b47', 0.8, 0.45),
    'mail': ('#5d5a54', 0.85, 0.4),
    'leather': ('#4a3a2e', 0.0, 0.75),
    'claw': ('#8e2516', 0.2, 0.4),
    'bone': ('#b8ab8c', 0.0, 0.6),
}
BM = {}
def B(m): return BM.setdefault(m, bmesh.new())

def M(loc, q=None, s=(1, 1, 1)):
    return Matrix.LocRotScale(V(loc), q or Quaternion(), V(s))

def qz(d):  # quaternion qui amène +Z sur d
    return V((0, 0, 1)).rotation_difference(V(d).normalized())

def sph(m, loc, r, s=(1, 1, 1), q=None, u=18, v=12):
    bmesh.ops.create_uvsphere(B(m), u_segments=u, v_segments=v, radius=r, matrix=M(loc, q, s))

def tube(m, p0, p1, r0, r1, seg=16, caps=True):
    p0, p1 = V(p0), V(p1); d = p1 - p0
    bmesh.ops.create_cone(B(m), cap_ends=caps, cap_tris=False, segments=seg, radius1=r0, radius2=r1,
                          depth=d.length, matrix=M((p0 + p1) / 2, qz(d)))

def torus(m, c, n, R, r, seg=20, sides=7, s=(1, 1, 1)):
    b = B(m); mat = M(c, qz(n), s); ring = []
    for i in range(seg):
        t = 2 * math.pi * i / seg; row = []
        for j in range(sides):
            p = 2 * math.pi * j / sides
            row.append(b.verts.new(mat @ V(((R + r * math.cos(p)) * math.cos(t), (R + r * math.cos(p)) * math.sin(t), r * math.sin(p)))))
        ring.append(row)
    for i in range(seg):
        for j in range(sides):
            b.faces.new((ring[i][j], ring[(i + 1) % seg][j], ring[(i + 1) % seg][(j + 1) % sides], ring[i][(j + 1) % sides]))

def disc(m, c, n, r, th, seg=20):
    n = V(n).normalized(); tube(m, V(c) - n * th / 2, V(c) + n * th / 2, r, r * 0.92, seg)

def rivets_on(c, s, dirs, r=0.42):
    for d in dirs:
        d = V(d).normalized(); p = V(c) + V((d.x * s[0], d.y * s[1], d.z * s[2]))
        sph('rivet', p, r, u=8, v=6)

def curve_claw(m, base, d, bend, L, r0, n=4):
    p = V(base); d = V(d).normalized(); bend = V(bend).normalized(); r = r0
    for i in range(n):
        q = p + d * (L / n); r2 = r0 * (1 - (i + 1) / n) + 0.04
        tube(m, p, q, r, r2, seg=8); p = q; r = r2
        d = (d + bend * 0.35).normalized()

# ------------------------------------------------------------------ squelette
P = V((0, 0.2, 15.2)); S1 = V((0, 1.4, 19.6)); C = V((0, 2.6, 23.4)); N = V((0, 4.8, 26.0)); H = V((0, 6.6, 27.6))
RS = V((6.2, 2.0, 24.6)); RE = V((9.6, 2.4, 18.4)); RW = V((12.6, 4.6, 12.4))
LS = V((-6.2, 2.6, 24.6)); LE = V((-9.8, 4.8, 18.8)); LW = V((-10.8, 9.2, 13.6))
LH = V((-3.0, 0.8, 14.6)); LK = V((-4.4, 5.2, 8.6)); LA = V((-4.6, 4.4, 2.3)); LT = V((-4.6, 8.0, 0.8))
RH = V((3.0, -0.6, 14.6)); RK = V((4.4, -2.2, 8.2)); RA = V((4.8, -7.0, 2.6)); RT = V((4.8, -4.2, 0.7))

verts = [P, S1, C, N, RS, RE, RW, LS, LE, LW, LH, LK, LA, LT, RH, RK, RA, RT]
rad = [(3.6, 3.0), (4.4, 3.6), (5.4, 4.2), (1.9, 1.9), (2.8, 2.8), (2.0, 2.0), (1.6, 1.6), (2.8, 2.8), (2.0, 2.0), (1.6, 1.6),
       (2.5, 2.5), (1.9, 1.9), (1.5, 1.5), (1.2, 1.0), (2.5, 2.5), (1.9, 1.9), (1.5, 1.5), (1.2, 1.0)]
edges = [(0, 1), (1, 2), (2, 3), (2, 4), (4, 5), (5, 6), (2, 7), (7, 8), (8, 9), (0, 10), (10, 11), (11, 12), (12, 13),
         (0, 14), (14, 15), (15, 16), (16, 17)]
me = bpy.data.meshes.new('corps'); me.from_pydata([tuple(v) for v in verts], edges, [])
body = bpy.data.objects.new('corps', me); SC.collection.objects.link(body)
body.modifiers.new('skin', 'SKIN')
for i, r in enumerate(rad): me.skin_vertices[0].data[i].radius = r
me.skin_vertices[0].data[0].use_root = True
ss = body.modifiers.new('sub', 'SUBSURF'); ss.levels = 2; ss.render_levels = 2
bpy.context.view_layer.objects.active = body; body.select_set(True)
bpy.ops.object.modifier_apply(modifier='skin'); bpy.ops.object.modifier_apply(modifier='sub')
body.select_set(False)
body['mat'] = 'leather'

# ------------------------------------------------------------------ torse
# plastron en pointe et écailles du ventre
sph('bronze', C + V((0, 2.6, -0.2)), 1, s=(4.8, 2.0, 3.4))
tube('bronze', C + V((0, 3.3, -2.8)), C + V((0, 3.9, -5.4)), 1.9, 0.2, seg=4)   # pointe du plastron
rivets_on(C + V((0, 2.6, -0.2)), (4.8, 2.0, 3.4), [(x, 1, z) for x in (-0.7, -0.35, 0, 0.35, 0.7) for z in (0.45,)])
for row, z in enumerate((20.2, 18.8, 17.4)):
    for k in range(-2, 3):
        x = k * 2.0 + (row % 2) * 1.0 - 0.5
        if abs(x) > 3.6: continue
        y = S1.y + 3.6 * math.sqrt(max(0.05, 1 - (x / 4.6) ** 2)) + 0.2
        sph('bronze2', (x, y, z), 1.05, s=(1.0, 0.45, 0.8), q=Quaternion((1, 0, 0), -0.25))
# sac dorsal et tubes en V
bk = V((0, -2.8, 23.2)); sph('bronze', bk, 1, s=(4.2, 2.0, 3.6))
rivets_on(bk, (4.2, 2.0, 3.6), [(x, -1, z) for x in (-0.6, 0, 0.6) for z in (-0.3, 0.35)])
for sx in (1, -1):
    p0 = V((sx * 2.4, -3.8, 25.0)); p1 = p0 + V((sx * 2.0, -1.0, 5.8))
    tube('iron', p0, p1, 1.25, 1.25, seg=18)
    torus('bronze', p1 - (p1 - p0).normalized() * 0.4, p1 - p0, 1.25, 0.3)
    torus('bronze', p0 + (p1 - p0).normalized() * 1.8, p1 - p0, 1.25, 0.26)
# ceinture
torus('bronze2', P + V((0, 0.3, 1.2)), (0, 0.15, 1), 3.7, 0.6, s=(1, 0.86, 1))
for k in range(-3, 4):
    t = k * 0.42; p = P + V((3.8 * math.sin(t), 0.3 + 3.2 * math.cos(t), 1.2))
    sph('rivet', p, 0.55, u=8, v=6)

# ------------------------------------------------------------------ cotte de mailles (devant et dos)
def mail(x0, x1, z0, z1, y_of, normal_sign):
    zz = z0; row = 0
    while zz > z1:
        xx = x0 + (0.45 if row % 2 else 0)
        while xx < x1:
            y = y_of(xx, zz)
            torus('mail', (xx, y, zz), (0, normal_sign, 0.25), 0.5, 0.2, seg=10, sides=5)
            xx += 0.92
        zz -= 0.8; row += 1
mail(-2.6, 1.6, 16.0, 6.4, lambda x, z: 3.4 + (16.0 - z) * 0.14 + 0.15 * math.sin(x * 2.1), 1)
mail(-3.4, 3.4, 16.0, 5.6, lambda x, z: -3.2 - (16.0 - z) * 0.2 - 0.2 * math.cos(x * 0.9), -1)

# ------------------------------------------------------------------ jambes
def leg(H_, K, A, T, side):
    d = (K - H_)
    for i in range(5):  # lames de cuissard
        c = H_ + d * (0.2 + i * 0.14); r = 2.65 - i * 0.1
        torus('bronze', c, d, r, 0.42, seg=20, sides=6)
    pad_n = ((K - H_).normalized().cross(V((side, 0, 0))) * -1 + V((side * 0.5, 0, 0))).normalized()
    pad_n = V((side * 0.45, 1, 0.15)).normalized() if K.y > H_.y else V((side * 0.6, 0.7, 0.1)).normalized()
    pc = K + pad_n * 1.9
    disc('bronze', pc, pad_n, 2.2, 0.7)
    ax = pad_n.orthogonal().normalized(); ay = pad_n.cross(ax)
    for t in range(5):
        an = 2 * math.pi * t / 5
        sph('rivet', pc + pad_n * 0.45 + (ax * math.cos(an) + ay * math.sin(an)) * 1.5, 0.34, u=8, v=6)
    sph('rivet', pc + pad_n * 0.5, 0.55, u=8, v=6)
    tube('bronze', K + (A - K) * 0.12, A + (K - A) * 0.1, 2.15, 1.75, seg=18)       # jambière
    for f in (0.35, 0.7):
        torus('bronze2', K + (A - K) * f, A - K, 2.05 - f * 0.4, 0.26, seg=18, sides=5)
    torus('bronze', A + V((0, 0, 0.5)), (0, 0, 1), 1.75, 0.45)
    # pied griffu
    fwd = (T - A); fwd.z = 0; fwd.normalize()
    sph('iron', A + fwd * 1.2 + V((0, 0, -1.0)), 1, s=(1.8, 2.4, 1.2), q=qz(V((0, 0, 1))))
    for k in (-1, 0, 1):
        sideV = V((1, 0, 0)) * k * 0.95
        base = A + fwd * 2.4 + sideV + V((0, 0, -1.3))
        curve_claw('bone', base, fwd + sideV * 0.25, V((0, 0, -1)), 2.6, 0.55, n=3)
    curve_claw('bone', A - fwd * 1.3 + V((0, 0, -1.2)), -fwd, V((0, 0, -1)), 1.5, 0.45, n=2)

leg(LH, LK, LA, LT, -1)
leg(RH, RK, RA, RT, 1)

# ------------------------------------------------------------------ bras
def arm(S, E, W, side, open_hand):
    sph('bronze', S + V((side * 0.9, -0.2, 0.8)), 1, s=(3.8, 3.7, 3.3))           # spalière ronde
    rivets_on(S + V((side * 0.9, -0.2, 0.8)), (3.8, 3.7, 3.3),
              [(side * 0.6, 0.6, 0.55), (side * 0.9, -0.1, 0.4), (side * 0.5, -0.7, 0.5), (side * 0.2, 0.1, 1), (side * 0.95, 0.3, -0.1)], r=0.5)
    for f in (0.5, 0.72):
        torus('bronze2', S + (E - S) * f, E - S, 2.1, 0.36, seg=18, sides=6)
    sph('bronze', E, 1.45); sph('rivet', E + V((side * 1.35, 0, 0)), 0.42, u=8, v=6)
    tube('bronze', E + (W - E) * 0.1, W, 2.0, 1.65, seg=18)                        # canon d'avant-bras
    torus('bronze2', W + (E - W) * 0.1, W - E, 1.75, 0.34, seg=18, sides=6)
    sph('rivet', E + (W - E) * 0.5 + V((side * 1.9, 0, 0)), 0.4, u=8, v=6)
    d = (W - E).normalized()
    palm = W + d * 1.4
    sph('leather', palm, 1, s=(1.6, 1.6, 1.0), q=qz(d))
    # quatre longues griffes rouges, en éventail
    up = V((0, 0, 1)); lat = d.cross(up).normalized()
    for k in range(4):
        spread = (k - 1.5) * 0.42
        dd = (d + lat * spread * (1.4 if open_hand else 0.8) + up * (-0.15)).normalized()
        curve_claw('claw', palm + dd * 0.9 + lat * (k - 1.5) * 0.55, dd, -up + d * 0.3 if open_hand else -up, 5.4, 0.48)
    curve_claw('claw', palm - lat * 1.3 * side + up * 0.2, (d - lat * side * 0.6).normalized(), -up, 3.2, 0.42, n=3)

arm(RS, RE, RW, 1, True)
arm(LS, LE, LW, -1, False)

# ------------------------------------------------------------------ casque à grille
hc = H + V((0, 0.4, 0.8))
sph('bronze', hc, 1, s=(2.7, 3.2, 2.6))
torus('bronze2', hc + V((0, 0.1, -0.7)), (0, -0.25, 1), 2.8, 0.34, s=(1, 1.12, 1))
rivets_on(hc, (2.7, 3.2, 2.6), [(math.cos(t), math.sin(t), 0.25) for t in [i * math.pi / 5 for i in range(10)]], r=0.38)
rivets_on(hc, (2.7, 3.2, 2.6), [(0, 0.2, 1), (0, 0.75, 0.66)], r=0.45)
for i in range(11):  # barreaux de la grille (devant)
    t = math.pi * (0.12 + 0.76 * i / 10)
    top = hc + V((2.65 * math.cos(t), 3.1 * math.sin(t), -1.0))
    bot = top + V((0.1 * math.cos(t), 0.3, -2.4 - 0.4 * math.sin(t)))
    tube('iron', top, bot, 0.3, 0.24, seg=6)
    sph('iron', bot, 0.34, u=6, v=5)
for i in range(14):  # tentacules à l'arrière
    t = math.pi * (1.08 + 0.84 * i / 13)
    top = hc + V((2.45 * math.cos(t), 2.8 * math.sin(t), -0.6))
    curve_claw('leather', top, V((0.15 * math.cos(t), -0.35, -1)), V((0, -0.4, -1)), 4.2 + random.random() * 1.2, 0.42, n=4)

# ------------------------------------------------------------------ objets, matériaux
def make_mat(name):
    c, met, rough = PAL[name]
    h = c.lstrip('#'); rgb = [(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
    mat = bpy.data.materials.new(name)
    try: mat.use_nodes = True
    except Exception: pass
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Metallic'].default_value = met
    bsdf.inputs['Roughness'].default_value = rough
    mat.diffuse_color = (*rgb, 1); mat.metallic = met; mat.roughness = rough
    return mat
MATS = {k: make_mat(k) for k in PAL}
body.data.materials.append(MATS['leather'])
objs = [body]
for name, b in BM.items():
    mesh = bpy.data.meshes.new(name); b.to_mesh(mesh); b.free()
    ob = bpy.data.objects.new(name, mesh); SC.collection.objects.link(ob)
    mesh.materials.append(MATS[name]); objs.append(ob)
for ob in objs:
    for p in ob.data.polygons: p.use_smooth = True
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(50))
    ob.select_set(False)
tris = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in objs)
zmax = max((o.matrix_world @ V(bb)).z for o in objs for bb in o.bound_box)
print(f'RESULT tris {tris} hauteur {zmax:.1f} mm')

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True)

# ------------------------------------------------------------------ socle (aperçu seulement) et rendus
bpy.ops.mesh.primitive_cylinder_add(radius=16, depth=2.5, location=(0, 0, -1.25), vertices=64)
bpy.context.object.data.materials.append(make_mat('bone'))
SC.render.engine = 'BLENDER_WORKBENCH'
SC.display.shading.light = 'STUDIO'; SC.display.shading.color_type = 'MATERIAL'
SC.display.shading.show_cavity = True; SC.display.shading.show_specular_highlight = True
SC.render.resolution_x, SC.render.resolution_y = 560, 640
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); SC.collection.objects.link(cam); SC.camera = cam
cam.data.lens = 70
tgt = V((0, 0, 14))
for name, ang in (('face', 90), ('trois-quarts', 50), ('profil', 0), ('dos', 270)):
    r = math.radians(ang)
    cam.location = tgt + V((math.cos(r) * 95, math.sin(r) * 95, 38))
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    SC.render.filepath = f'{PREV}-{name}.png'
    bpy.ops.render.render(write_still=True)
