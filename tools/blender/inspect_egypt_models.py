"""Render and measure source models before normalization/rigging."""
import bpy,json,math,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
args=sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else ['camel']
for slug in args:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 source=ROOT/f'assets-src/meshy/egypt-v1/{slug}/model.glb'
 bpy.ops.import_scene.gltf(filepath=str(source))
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 verts=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
 low=Vector(tuple(min(v[i]for v in verts)for i in range(3)));high=Vector(tuple(max(v[i]for v in verts)for i in range(3)))
 centre=(low+high)*.5;span=high-low
 out=ROOT/f'output/egypt/models/{slug}';out.mkdir(parents=True,exist_ok=True)
 report={'source':str(source.relative_to(ROOT)),'boundsMin':list(low),'boundsMax':list(high),'span':list(span),'meshes':[{'name':o.name,'vertices':len(o.data.vertices),'polygons':len(o.data.polygons),'materials':[m.name for m in o.data.materials if m]}for o in meshes]}
 (out/'inspection.json').write_text(json.dumps(report,indent=2));print('EGYPT_MODEL',json.dumps(report),flush=True)
 world=bpy.data.worlds.new('Asset inspection');bpy.context.scene.world=world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs[0].default_value=(.25,.25,.25,1);world.node_tree.nodes['Background'].inputs[1].default_value=.4
 for name,pos,energy,size in [('key',(-3,-4,6),800,4),('fill',(4,-1,4),500,4),('rim',(0,4,5),700,3)]:
  data=bpy.data.lights.new(name,'AREA');data.energy=energy;data.shape='DISK';data.size=size
  obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj);obj.location=centre+Vector(pos)*max(span)/3;obj.rotation_euler=(centre-obj.location).to_track_quat('-Z','Y').to_euler()
 camera_data=bpy.data.cameras.new('inspection');camera=bpy.data.objects.new('inspection',camera_data);bpy.context.collection.objects.link(camera);bpy.context.scene.camera=camera;camera_data.type='ORTHO';camera_data.ortho_scale=max(span)*1.4
 scene=bpy.context.scene;scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=768;scene.render.resolution_y=768;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.view_settings.view_transform='AgX'
 for index,(x,y,z)in enumerate([(1,-1,.45),(-1,-1,.45),(1,1,.45),(-1,1,.45)]):
  camera.location=centre+Vector((x,y,z))*max(span)*2;camera.rotation_euler=(centre-camera.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(out/f'view-{index}.png');bpy.ops.render.render(write_still=True)
