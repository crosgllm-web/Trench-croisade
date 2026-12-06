# Usage : blender -b -P bl_prep.py -- in.stl out.glb preview.png [ratio] [couleur_hex]
import bpy, sys, math
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
src, out_glb, out_png = a[0], a[1], a[2]
ratio = float(a[3]) if len(a) > 3 else 0.5
color = a[4] if len(a) > 4 else '#8a857c'

bpy.ops.wm.read_factory_settings(use_empty=True)
if src.lower().endswith('.stl'):
    bpy.ops.wm.stl_import(filepath=src)
elif src.lower().endswith(('.glb', '.gltf')):
    bpy.ops.import_scene.gltf(filepath=src)
else:
    bpy.ops.wm.obj_import(filepath=src)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
tris0 = sum(len(p.vertices) - 2 for p in ob.data.polygons)

# Nettoyage : soudure des sommets, allègement, lissage des normales
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
if ratio < 1:
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio
    bpy.ops.object.modifier_apply(modifier='dec')
bpy.ops.object.shade_auto_smooth(angle=math.radians(40))

# Origine au pied, centré
bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
ob.location = (0, 0, 0); bpy.ops.object.transform_apply(location=True)
zmin = min((ob.matrix_world @ v.co).z for v in ob.data.vertices)
ob.location.z -= zmin; bpy.ops.object.transform_apply(location=True)
dims = ob.dimensions.copy()
tris1 = sum(len(p.vertices) - 2 for p in ob.data.polygons)

# Peinture de base
h = color.lstrip('#'); rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
mat = bpy.data.materials.new('peinture')
mat.diffuse_color = (*[c ** 2.2 for c in rgb], 1)
ob.data.materials.clear(); ob.data.materials.append(mat)

bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', use_selection=False)

# Rendu de contrôle
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_cavity = True
sc.render.resolution_x = sc.render.resolution_y = 640
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
size = max(dims); tgt = Vector((0, 0, dims.z / 2))
cam.location = tgt + Vector((size * 1.2, -size * 1.9, size * 0.6))
cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = out_png
bpy.ops.render.render(write_still=True)
print(f'RESULT tris {tris0} -> {tris1}, dims mm {dims.x:.1f} x {dims.y:.1f} x {dims.z:.1f}')
