"""One visible bite from the supplied pastry; no generated replacement art."""
import bpy,json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets-src/travel/models/bungeoppang-v1/model.glb'))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
coords=[o.matrix_world@Vector(p) for o in meshes for p in o.bound_box]
lo=Vector([min(v[a] for v in coords) for a in range(3)]);hi=Vector([max(v[a] for v in coords) for a in range(3)]);size=hi-lo;axis=max(range(3),key=lambda a:size[a]);center=(lo+hi)/2;center[axis]=lo[axis]+size[axis]*.035
bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=size[axis]*.18,location=center);cutter=bpy.context.object
crumb=bpy.data.materials.new('Fresh pastry crumb');crumb.diffuse_color=(.46,.22,.08,1);crumb.use_nodes=True;crumb.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.46,.22,.08,1)
for ob in meshes:
 ob.data.materials.append(crumb);cutter.data.materials.clear()
 for m in ob.data.materials:cutter.data.materials.append(m)
 for poly in cutter.data.polygons:poly.material_index=len(ob.data.materials)-1
 bpy.context.view_layer.objects.active=ob;mod=ob.modifiers.new('Actual bite','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter;bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.data.objects.remove(cutter,do_unlink=True)
out=ROOT/'assets-src/travel/models/bungeoppang-bitten';out.mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'pastry.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'pastry.glb'),export_format='GLB',export_animations=False)
coords=[o.matrix_world@Vector(p) for o in meshes for p in o.bound_box];newsize=max(max(v[a] for v in coords)-min(v[a] for v in coords) for a in range(3))
(out/'normalization.json').write_text(json.dumps({'length':.15*newsize/max(size),'source':'bungeoppang-v1/model.glb','operation':'sphere boolean bite'}))
