"""Bake static night irradiance for the storefront slice, preserving surface UVs."""
import bpy,bmesh,json,math,numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-night-v3'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-hero-v2.blend'))
scene=bpy.context.scene
bounds=(-45,55,38,115)
# Separate a bounded ground slice instead of wasting the atlas on the entire city.
for ob in list(bpy.data.objects):
 if ob.type!='MESH'or not ob.name.startswith(('GEN_Site_','GEN_Road_','GEN_Sidewalk_')):continue
 bm=bmesh.new();bm.from_mesh(ob.data)
 for co,no in [((bounds[0],0,0),(1,0,0)),((bounds[1],0,0),(1,0,0)),((0,bounds[2],0),(0,1,0)),((0,bounds[3],0),(0,1,0))]:
  bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),plane_co=co,plane_no=no,dist=.0001)
 def within(f):
  c=f.calc_center_median();return bounds[0]-.0001<c.x<bounds[1]+.0001 and bounds[2]-.0001<c.y<bounds[3]+.0001
 inner=bm.copy();bmesh.ops.delete(inner,geom=[f for f in inner.faces if not within(f)],context='FACES')
 if len(inner.faces):
  mesh=bpy.data.meshes.new('Night ground slice');inner.to_mesh(mesh)
  clone=bpy.data.objects.new('NightGround '+ob.name,mesh);scene.collection.objects.link(clone);clone.matrix_world=ob.matrix_world
  for m in ob.data.materials:mesh.materials.append(m)
  bmesh.ops.delete(bm,geom=[f for f in bm.faces if within(f)],context='FACES');bm.to_mesh(ob.data)
 inner.free();bm.free()
selected=[];material_clones={}
for ob in list(bpy.data.objects):
 if ob.type!='MESH'or not len(ob.data.polygons):continue
 if not (ob.name.startswith('NightGround ')or 'Hero'in ob.name):continue
 if any(s in ob.name.lower()for s in ['upper','canopy','letter','icon','advertisement','neon','round rim','lamp']):continue
 mats=list(ob.data.materials)
 if not mats:continue
 eligible=True
 for m in mats:
  bs=m.node_tree.nodes.get('Principled BSDF')if m and m.use_nodes else None
  if bs is None or bs.inputs['Alpha'].default_value<.99 or bs.inputs['Metallic'].default_value>.5 or bs.inputs['Emission Strength'].default_value>0:eligible=False
 if not eligible:continue
 ob.data=ob.data.copy()
 for i,m in enumerate(mats):
  if m.name not in material_clones:
   clone=m.copy();clone.name='NightBaked '+m.name
   # Pin existing material textures to the original surface coordinates.
   uv=clone.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map=ob.data.uv_layers[0].name if ob.data.uv_layers else 'UVMap'
   for node in list(clone.node_tree.nodes):
    if node.type=='TEX_IMAGE'and not node.inputs['Vector'].is_linked:clone.node_tree.links.new(uv.outputs[0],node.inputs['Vector'])
   material_clones[m.name]=clone
  ob.data.materials[i]=material_clones[m.name]
 if not ob.data.uv_layers:ob.data.uv_layers.new(name='UVMap')
 while len(ob.data.uv_layers)>1:ob.data.uv_layers.remove(ob.data.uv_layers[-1])
 ob.data.uv_layers.new(name='NightLightUV');ob.data.uv_layers.active_index=1;selected.append(ob)
assert selected,'No bake surfaces'
bpy.ops.object.select_all(action='DESELECT')
for ob in selected:ob.select_set(True)
bpy.context.view_layer.objects.active=selected[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.0025,area_weight=.1,correct_aspect=True,scale_to_bounds=True);bpy.ops.object.mode_set(mode='OBJECT')
print('NIGHT_UV_READY',len(selected),sum(len(o.data.polygons)for o in selected),flush=True)
baked=bpy.data.images.new('Gangnam night irradiance',width=2048,height=2048,alpha=True,float_buffer=True);baked.colorspace_settings.name='Non-Color'
for m in material_clones.values():
 target=m.node_tree.nodes.new('ShaderNodeTexImage');target.image=baked;m.node_tree.nodes.active=target
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=32;scene.cycles.max_bounces=5;scene.cycles.sample_clamp_indirect=4;scene.cycles.sample_clamp_direct=16;scene.render.threads_mode='FIXED';scene.render.threads=6;scene.render.bake.margin=8;scene.render.bake.use_clear=True
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
print('NIGHT_BAKE_DONE',flush=True)
pixels=np.array(baked.pixels[:],dtype=np.float32).reshape(-1,4);maximum=float(np.nanmax(pixels[:,:3]));scale=max(1,math.ceil(maximum));pixels[:,:3]=np.clip(np.nan_to_num(pixels[:,:3])/scale,0,1);pixels[:,3]=1;baked.pixels.foreach_set(pixels.ravel())
old_transform=scene.view_settings.view_transform;scene.view_settings.view_transform='Raw';scene.view_settings.exposure=0;scene.view_settings.gamma=1;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.image_settings.color_depth='16';baked.save_render(str(OUT/'irradiance.png'),scene=scene);scene.view_settings.view_transform=old_transform
# Neutral occlusion hookup declares UV1 in glTF without baking AO into the material.
neutral=bpy.data.images.new('Night light UV declaration',width=1,height=1,alpha=False);neutral.pixels[:]=[1,1,1,1]
group=bpy.data.node_groups.get('glTF Material Output')or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
if not group.interface.items_tree:group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
for m in material_clones.values():
 uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='NightLightUV';tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=neutral;m.node_tree.links.new(uv.outputs[0],tex.inputs['Vector']);hook=m.node_tree.nodes.new('ShaderNodeGroup');hook.node_tree=group;m.node_tree.links.new(tex.outputs[0],hook.inputs['Occlusion'])
for ob in selected:ob.data.uv_layers.active_index=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/gangnam/gangnam-night-v3.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'gangnam.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True,export_meshopt_compression_enable=False)
report=dict(meshes=[o.name for o in selected],materials=[m.name for m in material_clones.values()],resolution=2048,scale=scale,maximumLinearValue=maximum,colorSpace='linear data, PNG16; runtime gammaSpace=false',boundsBlenderXY=bounds)
(OUT/'bake.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print('NIGHT_READY',len(selected),scale,flush=True)
