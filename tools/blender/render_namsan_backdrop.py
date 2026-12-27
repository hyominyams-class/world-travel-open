"""Render the existing tree prototypes as eight-view, separate bark/leaf atlases.
No new models, photographs, paid services or scene-bound text.
"""
import bpy, math, json
import numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/life/namsan-backdrop-v1';OUT.mkdir(parents=True,exist_ok=True)
RAW=ROOT/'assets-src/blender/namsan-backdrop-v1/atlas-frames';RAW.mkdir(parents=True,exist_ok=True)
tiles={key:np.zeros((2048,2048,4),dtype=np.float32) for key in ['wood','leaves']}
for species,asset in enumerate(['golden-ginkgo','copper-maple']):
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/namsan-autumn-v1'/(asset+'.blend')))
 scene=bpy.context.scene
 try:scene.render.engine='BLENDER_EEVEE_NEXT'
 except TypeError:scene.render.engine='BLENDER_EEVEE'
 if hasattr(scene.eevee,'taa_render_samples'):scene.eevee.taa_render_samples=16
 scene.render.resolution_x=480;scene.render.resolution_y=480;scene.render.resolution_percentage=100
 scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
 scene.view_settings.view_transform='Standard';scene.view_settings.look='None';scene.view_settings.exposure=0;scene.view_settings.gamma=1
 scene.world=bpy.data.worlds.new('Neutral atlas light');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.75,.75,.75,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.7
 objects=list(scene.objects)
 for name,pos,power,size in [('Key',(-5,-7,9),550,8),('Fill',(6,3,7),400,10)]:
  light=bpy.data.lights.new(name,'AREA');light.energy=power;light.shape='DISK';light.size=size;o=bpy.data.objects.new(name,light);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector((0,0,3))-o.location).to_track_quat('-Z','Y').to_euler()
 camera=bpy.data.cameras.new('Eight view camera');camera.type='ORTHO';camera.ortho_scale=7.2;o=bpy.data.objects.new('Atlas camera',camera);scene.collection.objects.link(o);scene.camera=o
 for angle in range(8):
  a=angle*math.tau/8;o.location=(math.sin(a)*12,-math.cos(a)*12,3.1);o.rotation_euler=(Vector((0,0,3.1))-o.location).to_track_quat('-Z','Y').to_euler()
  for layer in ['wood','leaves']:
   for obj in objects:
    is_leaf=obj.type=='MESH' and any(m and m.name.startswith('Leaf') for m in obj.data.materials)
    obj.hide_render=(layer=='leaves')!=is_leaf
   scene.render.filepath=str(RAW/(asset+'-'+layer+'-'+str(angle)+'.png'));bpy.ops.render.render(write_still=True)
   image=bpy.data.images.load(scene.render.filepath,check_existing=False);pixels=np.asarray(image.pixels[:],dtype=np.float32).reshape((480,480,4));index=species*8+angle;col=index%4;row=3-index//4
   tiles[layer][row*512+16:row*512+496,col*512+16:col*512+496]=pixels;bpy.data.images.remove(image)
   print('ATLAS_TILE',asset,layer,angle,flush=True)
for layer,pixels in tiles.items():
 image=bpy.data.images.new('Namsan '+layer+' atlas',width=2048,height=2048,alpha=True);image.pixels.foreach_set(pixels.ravel());image.filepath_raw=str(RAW.parent/('forest-'+layer+'.png'));image.file_format='PNG';image.save()
(OUT/'atlas-source.json').write_text(json.dumps({'views':8,'species':['golden-ginkgo','copper-maple'],'layers':['wood','leaves'],'tilePixels':512,'padding':16,'atlasPixels':2048,'worldWidth':7.2,'bottom':-.5,'source':'assets-src/blender/namsan-autumn-v1'},indent=2)+'\n')
print('ATLAS_READY',flush=True)
