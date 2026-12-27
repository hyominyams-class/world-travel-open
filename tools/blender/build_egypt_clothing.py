"""Derive a light travel overshirt from the supplied avatar skin, without replacing the face."""
import bpy,bmesh,json,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/egypt/clothing';SRC=ROOT/'assets-src/blender/egypt';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
records=[]
for avatar,file in [('woman','player-cardigan-hair-v2.glb'),('man','player-man-combined.glb')]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/assets/characters'/file))
 mesh=max((o for o in bpy.context.scene.objects if o.type=='MESH'),key=lambda o:len(o.data.vertices));rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 if rig.animation_data:
  rig.animation_data.action=None
  for track in rig.animation_data.nla_tracks:track.mute=True
 for p in rig.pose.bones:p.location=(0,0,0);p.rotation_mode='QUATERNION';p.rotation_quaternion=(1,0,0,0);p.scale=(1,1,1)
 bpy.context.view_layer.update()
 shirt=mesh.copy();shirt.data=mesh.data.copy();shirt.name='EG '+avatar+' light travel shirt';bpy.context.collection.objects.link(shirt)
 allowed={'Hips','Spine','Spine1','Spine2','Spine01','Spine02','LeftShoulder','RightShoulder','LeftArm','RightArm','LeftForeArm','RightForeArm'}
 remove=[]
 for v in shirt.data.vertices:
  world=shirt.matrix_world@v.co
  dominant=max(v.groups,key=lambda g:g.weight,default=None)
  name=shirt.vertex_groups[dominant.group].name.replace('mixamorig:','')if dominant else ''
  if name not in allowed or world.z<.82 or world.z>1.47:remove.append(v.index)
 bm=bmesh.new();bm.from_mesh(shirt.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i]for i in remove],context='VERTS');bm.to_mesh(shirt.data);bm.free()
 # Avatar geometry is in centimetres below its existing 0.01 root.
 shirt.data.update()
 for v in shirt.data.vertices:v.co+=v.normal*.7
 m=bpy.data.materials.new('EG breathable ivory cloth');m.diffuse_color=(.86,.82,.70,1);m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=m.diffuse_color;p.inputs['Roughness'].default_value=.96;shirt.data.materials.clear();shirt.data.materials.append(m)
 for o in list(bpy.context.scene.objects):
  if o.type=='MESH'and o!=shirt:bpy.data.objects.remove(o,do_unlink=True)
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/f'{avatar}-travel-shirt-v1.blend'))
 bpy.ops.export_scene.gltf(filepath=str(OUT/f'{avatar}-shirt-v1.glb'),export_format='GLB',export_yup=True,export_skins=True,export_animations=False,export_lights=False,export_cameras=False,export_tangents=True)
 records.append({'avatar':avatar,'source':file,'vertices':len(shirt.data.vertices),'polygons':len(shirt.data.polygons),'originalFacePreserved':True})
(ROOT/'reports/EGYPT_CLOTHING.json').write_text(json.dumps(records,indent=2)+'\n')
