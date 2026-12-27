"""Normalize one Meshy Sphinx to an east-facing Giza landmark and author offline LODs."""
import bpy,bmesh,json,math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/egypt/landmarks';OUT.mkdir(parents=True,exist_ok=True)
SOURCE=ROOT/'assets-src/meshy/giza-sphinx-v1/model.glb';ARCHIVE=ROOT/'assets-src/blender/egypt/giza-sphinx-v1';ARCHIVE.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(SOURCE))
objects=[o for o in bpy.context.scene.objects if o.type=='MESH'];vertices=[o.matrix_world@v.co for o in objects for v in o.data.vertices]
lo=Vector(tuple(min(v[i]for v in vertices)for i in range(3)));hi=Vector(tuple(max(v[i]for v in vertices)for i in range(3)));axis=0 if hi.x-lo.x>hi.y-lo.y else 1
head=[v for v in vertices if v.z>lo.z+(hi.z-lo.z)*.76];signed=1 if sum(v[axis]for v in head)/len(head)>(lo[axis]+hi[axis])/2 else -1
angle=-math.atan2(signed if axis==1 else 0,signed if axis==0 else 0);c,s=math.cos(angle),math.sin(angle)
for o in objects:
 matrix=o.matrix_world.copy();o.parent=None;o.matrix_world.identity()
 for v in o.data.vertices:
  p=matrix@v.co;v.co=Vector((p.x*c-p.y*s,p.x*s+p.y*c,p.z))
vertices=[v.co for o in objects for v in o.data.vertices];lo=Vector(tuple(min(v[i]for v in vertices)for i in range(3)));hi=Vector(tuple(max(v[i]for v in vertices)for i in range(3)));size=hi-lo
for o in objects:
 for v in o.data.vertices:v.co=Vector(((v.co.x-(lo.x+hi.x)/2)*73/size.x,(v.co.y-(lo.y+hi.y)/2)*19/size.y,(v.co.z-lo.z)*20/size.z))
 o.select_set(True)
bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();obj=bpy.context.object;obj.name='EG Meshy Great Sphinx';
bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001);bm.to_mesh(obj.data);bm.free();obj.data.update()
for m in obj.data.materials:
 m.name='EG Meshy Sphinx '+m.name
 if m.use_nodes:
  for n in m.node_tree.nodes:
   if n.type=='BSDF_PRINCIPLED':n.inputs['Metallic'].default_value=0
bpy.ops.wm.save_as_mainfile(filepath=str(ARCHIVE/'sphinx-v1.blend'))
def triangles():return sum(len(p.vertices)-2 for p in obj.data.polygons)
rows=[]
for level,target in [('v1',60000),('lod1',18000),('lod2',5000)]:
 if triangles()>target:
  mod=obj.modifiers.new('Offline Sphinx LOD','DECIMATE');mod.ratio=target/triangles();bpy.ops.object.modifier_apply(modifier=mod.name)
 obj.name='EG Meshy Great Sphinx '+level
 dest=OUT/f'sphinx-meshy-{level}.glb';bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,use_selection=True,export_lights=False,export_cameras=False)
 rows.append({'file':str(dest.relative_to(ROOT)),'triangles':triangles(),'dimensionsM':[73,20,19],'frontAxis':'+X'})
(ROOT/'reports/GIZA_SPHINX_GEOMETRY.json').write_text(json.dumps({'source':str(SOURCE.relative_to(ROOT)),'orientation':{'originalAxis':axis,'originalHeadSign':signed,'rotationRadians':angle},'levels':rows},indent=2)+'\n')
# Keep a render scene in the archive; runtime exports above contain only the model.
bpy.ops.object.camera_add(location=(105,-84,38));cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,8))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=55;bpy.context.scene.camera=cam
world=bpy.data.worlds.new('neutral');world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.7,.75,1);world.node_tree.nodes['Background'].inputs[1].default_value=.5;bpy.context.scene.world=world
bpy.ops.object.light_add(type='AREA',location=(30,-45,65));bpy.context.object.data.energy=15000;bpy.context.object.data.shape='DISK';bpy.context.object.data.size=50
scene=bpy.context.scene;scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=1200;scene.render.resolution_y=700;scene.render.resolution_percentage=100;scene.render.filepath=str(ARCHIVE/'normalized-preview.png');bpy.ops.render.render(write_still=True)
