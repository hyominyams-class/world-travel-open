"""Bake diffuse irradiance into a second UV set for contact + indirect interior lighting.
Runtime retains PBR specular, normal maps and time-dependent lightmap strength.
"""
import bpy,math,json,sys,importlib.util,ctypes,array
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life'
def denoise_image(image,id):
 pixels=array.array('f',[0.0])*(image.size[0]*image.size[1]*4);image.pixels.foreach_get(pixels)
 data=(ctypes.c_float*len(pixels)).from_buffer(pixels)
 lib=ctypes.CDLL('/Applications/Blender.app/Contents/Resources/lib/libOpenImageDenoise.dylib')
 lib.oidnNewDevice.argtypes=[ctypes.c_int];lib.oidnNewDevice.restype=ctypes.c_void_p
 lib.oidnCommitDevice.argtypes=[ctypes.c_void_p]
 lib.oidnNewFilter.argtypes=[ctypes.c_void_p,ctypes.c_char_p];lib.oidnNewFilter.restype=ctypes.c_void_p
 lib.oidnSetSharedFilterImage.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_void_p,ctypes.c_int,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_size_t]
 lib.oidnSetFilterBool.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_bool];lib.oidnCommitFilter.argtypes=[ctypes.c_void_p];lib.oidnExecuteFilter.argtypes=[ctypes.c_void_p]
 lib.oidnReleaseFilter.argtypes=[ctypes.c_void_p];lib.oidnReleaseDevice.argtypes=[ctypes.c_void_p]
 device=lib.oidnNewDevice(1);lib.oidnCommitDevice(device);filt=lib.oidnNewFilter(device,b'RT')
 for name in [b'color',b'output']:lib.oidnSetSharedFilterImage(filt,name,ctypes.cast(data,ctypes.c_void_p),3,image.size[0],image.size[1],0,16,image.size[0]*16)
 lib.oidnSetFilterBool(filt,b'hdr',True);lib.oidnCommitFilter(filt);lib.oidnExecuteFilter(filt);lib.oidnReleaseFilter(filt);lib.oidnReleaseDevice(device)
 # Linear 8-bit is sufficient for smooth irradiance; high-frequency surface detail lives in PBR maps.
 clean=bpy.data.images.new(id+' denoised irradiance',width=image.size[0],height=image.size[1],alpha=False,float_buffer=False);clean.colorspace_settings.name='Linear Rec.709';clean.pixels.foreach_set(pixels)
 clean.filepath_raw=str(OUT/(id+'-irradiance.png'));clean.file_format='PNG';clean.save();return clean
def process(id,upgrade=False,source_revision=None):
 global OUT
 if upgrade:
  OUT=ROOT/'public/assets/life/interior-upgrade-v1';OUT.mkdir(parents=True,exist_ok=True)
 if source_revision:
  OUT=ROOT/'public/assets/life'/source_revision;OUT.mkdir(parents=True,exist_ok=True)
 source=ROOT/(f'assets-src/blender/{source_revision}/{id}.blend' if source_revision else f'assets-src/blender/interior-upgrade-v1/{id}.blend' if upgrade else 'assets-src/blender/cafe-v2/sanchaek-cafe-v2.blend' if id=='cafe' else f'assets-src/blender/life/{id}.blend')
 bpy.ops.wm.open_mainfile(filepath=str(source));s=bpy.context.scene
 meta=json.loads((ROOT/(f'assets-src/blender/{source_revision}/{id}.json' if source_revision else f'assets-src/blender/interior-upgrade-v1/{id}.json' if upgrade else 'public/assets/cafe-v2/cafe-v2.json' if id=='cafe' else f'public/assets/life/{id}.json')).read_text())
 # Furniture lettering is localized in HTML/world signs, not baked into geometry.
 for o in list(s.objects):
  if o.type in ('FONT','LIGHT','CAMERA'):bpy.data.objects.remove(o,do_unlink=True)
 if id=='cafe' and not upgrade:
  texroot=ROOT/'assets-src/textures/cc0/life-wood/white-maple-veneer'
  for m in bpy.data.materials:
   if m.name in ('oak','oakLight'):
    for node in m.node_tree.nodes:
     if node.type=='TEX_IMAGE' and node.image:
      old=node.image.name;suffix='Color' if 'Color' in old else 'NormalGL' if 'Normal' in old else 'Roughness'
      node.image=bpy.data.images.load(str(next(texroot.glob('*'+suffix+'*'))),check_existing=True)
      if suffix!='Color':node.image.colorspace_settings.name='Non-Color'
 # Convert and batch before unwrapping. Retain stable names for stateful props.
 bpy.ops.object.select_all(action='DESELECT');obs=[o for o in s.objects if o.type in ('MESH','CURVE')]
 for o in obs:o.select_set(True)
 bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.convert(target='MESH')
 groups={}
 for o in list(s.objects):
  if o.type!='MESH' or not o.data.materials:continue
  mat=o.data.materials[0].name;key=mat
  if o.name.startswith(('Pack_','Home_','Display_book','Checkout_book')):key=o.name.split(' ')[0]+'_'+mat
  groups.setdefault(key,[]).append(o)
 meshes=[]
 for key,group in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in group:o.select_set(True)
  bpy.context.view_layer.objects.active=group[0];bpy.ops.object.join();o=bpy.context.object;o.name=id+'_'+key;meshes.append(o)
  while len(o.data.uv_layers)>1:o.data.uv_layers.remove(o.data.uv_layers[-1])
  if not o.data.uv_layers:o.data.uv_layers.new(name='SurfaceUV')
  o.data.uv_layers[0].name='SurfaceUV';o.data.uv_layers.new(name='LightUV');o.data.uv_layers.active_index=1
 for m in bpy.data.materials:
  if not m.use_nodes:continue
  uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='SurfaceUV'
  for node in list(m.node_tree.nodes):
   if node.type=='TEX_IMAGE':m.node_tree.links.new(uv.outputs['UV'],node.inputs['Vector'])
 bpy.ops.object.select_all(action='DESELECT')
 for o in meshes:o.select_set(True)
 bpy.context.view_layer.objects.active=meshes[0]
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.004,area_weight=.1,correct_aspect=True,scale_to_bounds=True);bpy.ops.object.mode_set(mode='OBJECT')
 print('LIGHT_UV_READY',id,flush=True)
 s.world=bpy.data.worlds.new('Soft daylight');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.76,.85,1,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.32
 light=bpy.data.lights.new('Sun','SUN');light.energy=1.5;light.angle=.10;o=bpy.data.objects.new('Sun',light);s.collection.objects.link(o);o.rotation_euler=Vector((.55,-.3,-.72)).to_track_quat('-Z','Y').to_euler()
 def area(name,position,target,power,size,color):
  d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color;o=bpy.data.objects.new(name,d);s.collection.objects.link(o);o.location=position;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
 if id=='apartment':
  area('Window bounce',(0,1.75,1.6),(0,-1,.7),65,2.4,(.86,.93,1));area('Ceiling wash',(0,0,2.2),(0,0,0),38,.8,(1,.88,.71))
 elif id=='library' and source_revision in ('library-space-v2','library-books-v3'):
  s.world.node_tree.nodes['Background'].inputs[1].default_value=.18
  light.energy=1.15
  o.rotation_euler=Vector((.8,-.16,-.6)).to_track_quat('-Z','Y').to_euler()
  for y in [-2.44,0,2.44]:area('Window indirect',(-5.15,y,2.1),(-1,y,.6),140,2.2,(.86,.93,1))
  for x,y in [(-3.65,-1.5),(-3.65,1.5),(0,2.6),(3.2,-1.5)]:area('Warm reading pool',(x,y,3.02),(x,y,.6),45,1.1,(1,.88,.72))
 elif id=='library':
  area('Broad window',(-3.2,0,1.8),(0,0,.7),220,3,(.88,.95,1))
  for y in [-1.7,0,1.7]:area('Reading light',(0,y,2.85),(0,y,0),65,1.5,(1,.89,.74))
 elif id=='convenience':
  area('Shop lighting',(0,.3,2.42),(0,.3,0),65,1.4,(.96,.98,1));area('Door daylight',(0,-1.4,1.6),(0,1,.7),30,1.5,(.9,.95,1))
 elif id=='cafe' and source_revision=='public-spaces-v2':
  s.world.node_tree.nodes['Background'].inputs[1].default_value=.18
  light.energy=1.05
  for y in [-2.8,1.4]:area('Cafe window bounce',(-3.65,y,2.0),(-.3,y,.8),130,2.6,(.82,.91,1))
  for x,y in [(-1.6,3.5),(2.2,-.7),(2.2,1.75)]:area('Cafe warm pool',(x,y,2.78),(x,y,.65),38,.65,(1,.84,.64))
 elif id=='observatory' and source_revision=='public-spaces-v2':
  s.world.node_tree.nodes['Background'].inputs[1].default_value=.15
  light.energy=.8
  for x in [-2.8,2.8]:area('Core downlight',(x,8.25,2.65),(x,8.25,.5),25,.8,(1,.87,.7))
 elif id=='cafe':
  area('Cafe window',(-3.6,0,2),(0,0,.8),250,4,(.86,.93,1))
  for x,y in [(-1.5,-1.5),(-1.5,2.5),(2.2,-.7),(2.2,1.75)]:area('Pendant',(x,y,2.7),(x,y,.6),50,.65,(1,.86,.68))
 else:
  for x,y in [(-4,9),(0,9.5),(4,9)]:area('Observation downlight',(x,y,2.75),(x,y,0),70,1.2,(1,.91,.8))
 resolution=1536 if source_revision else 1024
 baked=bpy.data.images.new(id+' diffuse irradiance',width=resolution,height=resolution,alpha=False,float_buffer=True);baked.colorspace_settings.name='Linear Rec.709'
 for m in {m for o in meshes for m in o.data.materials if m}:
  node=m.node_tree.nodes.new('ShaderNodeTexImage');node.image=baked;m.node_tree.nodes.active=node
 s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=16;s.cycles.use_denoising=True;s.cycles.max_bounces=5;s.render.bake.use_clear=True;s.render.bake.margin=8
 s.render.threads_mode='FIXED';s.render.threads=6
 s.render.bake.use_pass_color=False;s.render.bake.use_pass_direct=True;s.render.bake.use_pass_indirect=True
 bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'})
 # JPEG/PNG output in sRGB; Babylon decodes it to linear radiance before PBR composition.
 denoise_image(baked,id)
 neutral=bpy.data.images.new('Light UV declaration',width=1,height=1,alpha=False);neutral.pixels[:]=[1,1,1,1]
 # The glTF occlusion hook declares TEXCOORD_1. Runtime replaces this texture with RGB irradiance.
 group=bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
 if not group.interface.items_tree:group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
 for m in {m for o in meshes for m in o.data.materials if m}:
  uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='LightUV'
  tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=neutral;m.node_tree.links.new(uv.outputs['UV'],tex.inputs['Vector'])
  hook=m.node_tree.nodes.new('ShaderNodeGroup');hook.node_tree=group;m.node_tree.links.new(tex.outputs['Color'],hook.inputs['Occlusion'])
 for o in meshes:o.data.uv_layers.active_index=0
 bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(f'assets-src/blender/{source_revision}/{id}-lit.blend' if source_revision else f'assets-src/blender/interior-upgrade-v1/{id}-lit.blend' if upgrade else f'assets-src/blender/life/{id}-lit.blend')))
 old=meshopt.EXP_FILTER_BITS
 try:
  meshopt.EXP_FILTER_BITS=20;bpy.ops.export_scene.gltf(filepath=str(OUT/(id+'.glb')),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
 finally:meshopt.EXP_FILTER_BITS=old
 public_path='/'+str(OUT.relative_to(ROOT/'public'))
 meta.update(glb=f'{public_path}/{id}.glb',lightmap=f'{public_path}/{id}-irradiance.png')
 if id=='cafe' and not upgrade and not source_revision:meta['views']=[dict(v,fov=1.0) for v in meta['viewpoints']];meta['lights']=[{'position':[1.8,2.4,-.8],'intensity':6,'color':[1,.85,.65]},{'position':[-1.8,2.75,1],'intensity':5,'color':[1,.91,.8]}]
 (OUT/(id+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2));print('LIGHT_BAKE_COMPLETE',id,flush=True)
if __name__=='__main__':
 args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['apartment','library','convenience','cafe','observatory']
 for id in [a for a in args if a not in ('--upgrade','--library-space','--public-spaces')]:process(id,upgrade='--upgrade' in args,source_revision='library-space-v2' if '--library-space' in args else 'public-spaces-v2' if '--public-spaces' in args else None)
