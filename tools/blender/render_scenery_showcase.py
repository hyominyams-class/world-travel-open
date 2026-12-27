"""Render a neutral contact sheet from the editable asset collections, not a game map."""
import bpy,json,math,importlib.util,sys,re
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/scenery-kit-v1';SRC=ROOT/'assets-src/blender/scenery-kit-v1'
data=json.loads((OUT/'catalog.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=True;scene.cycles.max_bounces=6
spec=importlib.util.spec_from_file_location('kit',Path(__file__).with_name('build_scenery_kit.py'));kit=importlib.util.module_from_spec(spec);spec.loader.exec_module(kit);kit.configure_cycles(scene)
if '--eevee' in sys.argv:
 try:scene.render.engine='BLENDER_EEVEE_NEXT'
 except TypeError:scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=2200;scene.render.resolution_y=1500;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Neutral studio');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.72,.77,.82,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.38
scene.view_settings.view_transform='AgX'
def mat(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*color,1);m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.86;return m
ground=mat('Gallery warm grey',(.65,.67,.64));base=mat('Off white sample plinth',(.77,.78,.74));ink=mat('Number engraving',(.12,.18,.16))
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,-.13));o=bpy.context.object;o.scale=(200,200,.1);o.data.materials.append(ground)
order=['fan-leaf-tree','multi-stem-tree','heritage-window','park-light','wall-clock','park-bench','backless-bench','planted-trough','round-planter','litter-bin','turf-patch','evergreen-shrub','ornamental-grass','granite-rocks','bollard']
lookup={r['id']:r for r in data['assets']}
for index,asset_id in enumerate(order):
 record=lookup[asset_id]
 with bpy.data.libraries.load(str(ROOT/record['blend']),link=False) as (source,target):target.collections=[asset_id]
 collection=target.collections[0]
 x=(index%5-2)*3.3;y=(1-index//5)*3.7
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,-.01));plinth=bpy.context.object;plinth.name='Display plinth '+asset_id;plinth.scale=(3.10,3.1,.10);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);plinth.data.materials.append(base);bevel=plinth.modifiers.new('Soft edge','BEVEL');bevel.width=.06;bevel.segments=3
 lo=Vector(record['boundsBlender']['min']);hi=Vector(record['boundsBlender']['max']);dim=hi-lo
 scale=min(2.30/max(dim.x,dim.y),2.45/dim.z)
 inst=bpy.data.objects.new(asset_id+' display instance',None);scene.collection.objects.link(inst);inst.instance_type='COLLECTION';inst.instance_collection=collection;inst.scale=(scale,)*3;inst.location=(x-(lo.x+hi.x)/2*scale,y-(lo.y+hi.y)/2*scale,.05-lo.z*scale)
 # Display-only asset index, never part of any exported game mesh.
 font=bpy.data.curves.new('Index','FONT');font.body=f'{index+1:02}';font.size=.20;font.extrude=0
 label=bpy.data.objects.new('Index '+asset_id,font);scene.collection.objects.link(label);label.location=(x-1.38,y-1.36,.052);font.materials.append(ink)
# All kit materials come from the same deterministic factory; share their imported copies.
shared={}
for material in list(bpy.data.materials):
 key=re.sub(r'\.\d{3}$','',material.name)
 if key in shared:material.user_remap(shared[key]);bpy.data.materials.remove(material)
 else:shared[key]=material
images={}
for image in list(bpy.data.images):
 key=(image.filepath,image.colorspace_settings.name)
 if key in images:image.user_remap(images[key]);bpy.data.images.remove(image)
 else:images[key]=image
for name,pos,power,size in [('Key',(-8,-10,17),5100,10),('Rim',(5,6,14),6000,9),('Fill',(9,-7,10),1800,8)]:
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
camera=bpy.data.cameras.new('Collection overview');cam=bpy.data.objects.new('Collection overview',camera);scene.collection.objects.link(cam);cam.location=(0,-18,21);target=Vector((0,.2,.3));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();camera.type='ORTHO';camera.ortho_scale=18.4;scene.camera=cam
scene.render.filepath=str(OUT/'previews/collection-overview.png');bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'collection-showcase.blend'),compress=True);bpy.ops.render.render(write_still=True)
(OUT/'previews/showcase-order.json').write_text(json.dumps([{'index':i+1,'id':id,'name':lookup[id]['name']} for i,id in enumerate(order)],ensure_ascii=False,indent=2)+'\n')
