"""Clothed full-body integration character, derived from the licensed MakeHuman base.
This is a replaceable rig/camera test asset, not the approved final character design.
"""
import bpy,json,math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/characters';SOURCE=SRC/'sources/makehuman-v1.3.0';OUT=ROOT/'public/assets/characters';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene;scene.unit_settings.system='METRIC'
verts=[];uvs=[];faces=[];face_uv=[];groups=[];group=''
for line in (SOURCE/'base.obj').read_text().splitlines():
 a=line.split()
 if not a:continue
 if a[0]=='v':verts.append(Vector(tuple(map(float,a[1:4]))))
 if a[0]=='vt':uvs.append(tuple(map(float,a[1:3])))
 if a[0]=='g':group=a[1]
 if a[0]=='f' and group in ['body','helper-hair','helper-l-eye','helper-r-eye']:
  faces.append([int(t.split('/')[0])-1 for t in a[1:]]);face_uv.append([uvs[int(t.split('/')[1])-1] for t in a[1:]]);groups.append(group)
floor=min(verts[i].y for f,g in zip(faces,groups) if g=='body' for i in f)
def convert(v):return Vector((v.x*.1,-v.z*.1,(v.y-floor)*.1))
skel=json.loads((SOURCE/'default.mhskel').read_text());weights=json.loads((SOURCE/'default_weights.mhw').read_text())['weights']
def joint(name):return convert(sum((verts[i] for i in skel['joints'][name]),Vector())/len(skel['joints'][name]))
rigdata=bpy.data.armatures.new('Full body humanoid');rig=bpy.data.objects.new('PlayerRig',rigdata);scene.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
for name,src in skel['bones'].items():
 b=rigdata.edit_bones.new(name);b.head=joint(src['head']);b.tail=joint(src['tail']);b.align_roll(Vector((0,-1,0)))
for name,src in skel['bones'].items():
 if src['parent'] in rigdata.edit_bones:rigdata.edit_bones[name].parent=rigdata.edit_bones[src['parent']]
bpy.ops.object.mode_set(mode='OBJECT');rig.select_set(False)
for b in rig.pose.bones:b.rotation_mode='QUATERNION'
materials={}
def material(name,color,rough=.7):
 m=bpy.data.materials.new(name);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;materials[name]=m;return m
for name,color,rough in [('Skin',(.65,.49,.38),.68),('Hands',(.65,.49,.38),.68),('Jacket',(.20,.25,.22),.85),('Trousers',(.047,.061,.071),.9),('Shoes',(.028,.033,.034),.78),('Hair',(.032,.025,.018),.91),('Eye',(.73,.74,.68),.35),('Pupil',(.018,.013,.010),.4)]:material(name,color,rough)
image=bpy.data.images.load(str(SRC/'sources/skin/mindfront_aksel_skin/Aksel_Skin_diffuse.png'))
image.scale(2048,2048)
for name in ['Skin','Hands']:
 m=materials[name];bs=m.node_tree.nodes.get('Principled BSDF');tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image;m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
by_vertex={}
for bone,items in weights.items():
 for i,w in items:
  if w>.0001:by_vertex.setdefault(i,{})[bone]=w
ids=sorted({i for f in faces for i in f});mapping={old:new for new,old in enumerate(ids)}
converted=[convert(verts[i]) for i in ids]
mesh=bpy.data.meshes.new('Clothed integration character');mesh.from_pydata(converted,[],[[mapping[i]for i in f]for f in faces]);mesh.update();ob=bpy.data.objects.new('Player body',mesh);scene.collection.objects.link(ob);ob.parent=rig
for m in materials.values():mesh.materials.append(m)
mat_names=list(materials);layer=mesh.uv_layers.new(name='BodyUV')
vertex_kind={}
for polygon,source,coords,g in zip(mesh.polygons,faces,face_uv,groups):
 h=sum(convert(verts[i]).z for i in source)/len(source)
 hand=sum(sum(w for b,w in by_vertex.get(i,{}).items()if b.startswith(('wrist','finger','metacarpal'))) for i in source)/len(source)>.6
 name='Hair' if g=='helper-hair' else 'Eye' if 'eye' in g else 'Skin' if h>1.48 else 'Hands' if hand else 'Jacket' if h>.86 else 'Trousers' if h>.16 else 'Shoes'
 polygon.material_index=mat_names.index(name);polygon.use_smooth=True
 for li,coord in zip(polygon.loop_indices,coords):layer.data[li].uv=coord
 for i in source:vertex_kind.setdefault(i,name)
# Add garment ease; retain an entirely clothed torso and lower body.
for old,index in mapping.items():
 v=mesh.vertices[index];kind=vertex_kind[old]
 if kind in ['Jacket','Trousers','Shoes']:v.co+=v.normal*({'Jacket':.018,'Trousers':.014,'Shoes':.019}[kind])
for name in skel['bones']:
 vg=ob.vertex_groups.new(name=name)
 for old,index in mapping.items():
  ws=by_vertex.get(old,{})
  if name in ws:vg.add([index],ws[name]/sum(ws.values()),'REPLACE')
for polygon,g in zip(mesh.polygons,groups):
 if g!='body':
  for index in polygon.vertices:
   for vg in ob.vertex_groups:vg.remove([index])
   ob.vertex_groups['head'].add([index],1,'REPLACE')
mod=ob.modifiers.new('Full body skinning','ARMATURE');mod.object=rig
# Small pupils attach to the head; final facial/hair assets will replace this integration model.
for side in ['L','R']:
 center=joint(skel['bones']['eye.'+side]['tail']);bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,radius=.007,location=center);eye=bpy.context.object;eye.name='Player iris '+side;eye.scale=(1,.35,1)
 bpy.ops.object.transform_apply(location=True,rotation=False,scale=True);eye.parent=rig;eye.data.materials.append(materials['Pupil']);vg=eye.vertex_groups.new(name='head');vg.add(list(range(len(eye.data.vertices))),1,'REPLACE');mod=eye.modifiers.new('Head skinning','ARMATURE');mod.object=rig
 for p in eye.data.polygons:p.use_smooth=True
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'player-character.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'player-character.glb'),export_format='GLB',export_yup=True,export_skins=True,export_animations=False,export_lights=False,export_cameras=False)
meta={'version':1,'glb':'/assets/characters/player-character.glb','status':'integration-character-not-final-art','heightMeters':max(v.z for v in converted),'forward':'+Z','bones':{name:{'position':[b.head_local.x,b.head_local.z,-b.head_local.y]}for name,b in rig.data.bones.items()},'sockets':{'rightHand':'wrist.R','leftHand':'wrist.L','head':'head'},'source':'MakeHuman v1.3.0 CC0 base, skeleton and weights; Mindfront Aksel CC0 skin; project-authored clothing and integration'}
(OUT/'player-character.json').write_text(json.dumps(meta,indent=2)+'\n');print('PLAYER_CHARACTER_READY',meta['heightMeters'],(OUT/'player-character.glb').stat().st_size,flush=True)
