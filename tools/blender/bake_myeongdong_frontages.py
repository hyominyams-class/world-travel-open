"""Static shop irradiance, kept separate from surface colour and day lighting."""
import bpy,json,math,sys,numpy as np
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
revision='myeongdong-street-v3' if '--v3' in sys.argv else 'myeongdong-frontage-v2'
OUT=ROOT/'public/assets/life'/revision;SRC=ROOT/'assets-src/blender'/revision
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(SRC/'uncompressed.glb'))
s=bpy.context.scene;s.world=bpy.data.worlds.new('Shop bounce');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.22,.27,.34,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.08
room_report=OUT/'production.json'
if not room_report.exists() and revision=='myeongdong-street-v3':
 room_report=ROOT/'public/assets/life/myeongdong-frontage-v2/production.json'
rooms=json.loads(room_report.read_text())['rooms']
for r in rooms:
 d=bpy.data.lights.new('Shop area','AREA');d.energy=110;d.color=(1,.78,.52);d.shape='RECTANGLE';d.size=1.7;d.size_y=r['width']*.62;o=bpy.data.objects.new(d.name,d);s.collection.objects.link(o);o.location=(r['side']*(r['front']+1.15),-r['z'],2.82)
selected=[];clones={}
for o in s.objects:
 if o.type!='MESH' or not o.name.startswith('MD ') or not o.data.materials:continue
 m=o.data.materials[0]
 if m.name not in ['MD cream','MD ivory','MD timber','oak','MD cloth','MD charcoal']:continue
 if m.name not in clones:
  c=m.copy();c.name='FrontageBaked '+m.name;clones[m.name]=c
  uv=c.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map=o.data.uv_layers[0].name
  for node in list(c.node_tree.nodes):
   if node.type=='TEX_IMAGE':c.node_tree.links.new(uv.outputs[0],node.inputs['Vector'])
 o.data.materials[0]=clones[m.name]
 if not o.data.uv_layers:o.data.uv_layers.new(name='UVMap')
 o.data.uv_layers.new(name='ShopLightUV');o.data.uv_layers.active_index=1;selected.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in selected:o.select_set(True)
bpy.context.view_layer.objects.active=selected[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.0015,area_weight=.2);bpy.ops.object.mode_set(mode='OBJECT')
print('SHOP_UV_READY',len(selected),flush=True)
image=bpy.data.images.new('Shop irradiance',width=2048,height=2048,alpha=True,float_buffer=True);image.colorspace_settings.name='Non-Color'
for m in clones.values():
 t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=image;m.node_tree.nodes.active=t
s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=16;s.cycles.max_bounces=4;s.cycles.sample_clamp_indirect=4;s.render.threads_mode='FIXED';s.render.threads=4;s.render.bake.margin=6
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
pixels=np.array(image.pixels[:],dtype=np.float32).reshape(-1,4);maximum=float(np.max(pixels[:,:3]));scale=max(1,math.ceil(maximum));pixels[:,:3]=np.clip(pixels[:,:3]/scale,0,1);pixels[:,3]=1;image.pixels.foreach_set(pixels.ravel())
s.view_settings.view_transform='Raw';s.view_settings.exposure=0;s.view_settings.gamma=1;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.render.image_settings.color_depth='16';image.save_render(str(OUT/'irradiance.png'),scene=s)
neutral=bpy.data.images.new('Shop light UV declaration',width=1,height=1,alpha=False);neutral.pixels[:]=[1,1,1,1]
group=bpy.data.node_groups.get('glTF Material Output')or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
if not group.interface.items_tree:group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
for m in clones.values():
 uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='ShopLightUV';tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=neutral;m.node_tree.links.new(uv.outputs[0],tex.inputs['Vector']);hook=m.node_tree.nodes.new('ShaderNodeGroup');hook.node_tree=group;m.node_tree.links.new(tex.outputs[0],hook.inputs['Occlusion'])
for o in selected:o.data.uv_layers.active_index=0
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'myeongdong-lit.blend'))
bpy.ops.export_scene.gltf(filepath=str(SRC/'baked.glb'),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False)
(OUT/'bake.json').write_text(json.dumps(dict(scale=scale,maximumLinearValue=maximum,meshes=len(selected),resolution=2048,materials=[m.name for m in clones.values()],colorSpace='linear PNG16'),indent=2));print('SHOP_BAKE_READY',scale,flush=True)
