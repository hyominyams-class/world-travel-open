"""Fit the imagegen everyday outfit to the supplied avatar; keep its source intact.

Run with Blender. Garments retain the original armature/bind transforms and use
its joint names so the game can link them to walking, hand IK and riding poses.
"""
import bpy, json, math, hashlib
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/egypt/clothing'
SRC=ROOT/'assets-src/blender/egypt'
OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
source=ROOT/'public/assets/characters/player-cardigan-hair-v2.glb'
bpy.ops.import_scene.gltf(filepath=str(source))
body=max((o for o in bpy.context.scene.objects if o.type=='MESH'),key=lambda o:len(o.data.vertices))
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
rig.animation_data_clear()
for p in rig.pose.bones:
 p.location=(0,0,0);p.rotation_mode='QUATERNION';p.rotation_quaternion=(1,0,0,0);p.scale=(1,1,1)
bpy.context.view_layer.update()
inverse=body.matrix_world.inverted()
garments=[]

# A small repeatable weave, authored procedurally; no photographic skin/face edits.
size=256
weave=bpy.data.images.new('EG cotton linen weave',width=size,height=size)
pixels=[]
for y in range(size):
 for x in range(size):
  thread=.96+.025*math.sin(x*math.tau/8)+.015*math.sin(y*math.tau/6)
  fleck=.012*math.sin(x*17.71+y*39.13)
  v=min(1,max(0,thread+fleck));pixels.extend((v,v,v,1))
weave.pixels=pixels;weave.pack()
def material(name,color):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.96
 tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=weave
 # glTF multiplies texture by the material factor; keep the palette separate.
 m.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
 return m
ivory=material('EG tunic ivory linen',(.83,.78,.66))
sand=material('EG trousers sand cotton',(.56,.43,.29))
cocoa=material('EG scarf warm cocoa',(.31,.21,.17))
button=bpy.data.materials.new('EG ivory buttons');button.diffuse_color=(.73,.65,.51,1);button.use_nodes=True
button.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=button.diffuse_color
button.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.75

def finish(ob,mat):
 ob.data.materials.clear();ob.data.materials.append(mat)
 for p in ob.data.polygons:p.use_smooth=True
 garments.append(ob);return ob

def skin_mesh(name,points,faces,weights,mat,uvs=None):
 data=bpy.data.meshes.new(name);data.from_pydata([inverse@Vector(p) for p in points],[],faces);data.update()
 ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob)
 ob.parent=body.parent;ob.matrix_world=body.matrix_world.copy()
 groups={}
 for i,ws in enumerate(weights):
  for n,w in ws.items():
   if w<=0:continue
   full='mixamorig:'+n
   if full not in groups:groups[full]=ob.vertex_groups.new(name=full)
   groups[full].add([i],w,'REPLACE')
 mod=ob.modifiers.new('Original avatar skin','ARMATURE');mod.object=rig
 uv=data.uv_layers.new(name='GarmentUV')
 for p in data.polygons:
  for li in p.loop_indices:
   index=data.loops[li].vertex_index
   uv.data[li].uv=uvs[index] if uvs else (points[index][0]*16,points[index][2]*16)
 return finish(ob,mat)

def joint(name):return rig.matrix_world@rig.data.bones['mixamorig:'+name].head_local

def limb(name,a,b,c,joints,radii,mat,rings=32):
 points=[];weights=[];faces=[];uvs=[];segments=40
 split=(b-a).length/((b-a).length+(c-b).length)
 for j in range(rings+1):
  t=j/rings
  if t<split:
   u=t/split;center=a.lerp(b,u);axis=(b-a).normalized();radius=radii[0]*(1-u)+radii[1]*u
  else:
   u=(t-split)/(1-split);center=b.lerp(c,u);axis=(c-b).normalized();radius=radii[1]*(1-u)+radii[2]*u
  right=axis.cross(Vector((0,-1,0))).normalized();front=axis.cross(right).normalized()
  blend=max(0,min(1,(t-split+.12)/.24));end=max(0,min(.7,(t-.94)/.06))
  for i in range(segments+1):
   angle=i*math.tau/segments
   # Small gathered folds, with an even cuff/hem edge.
   fold=(.0035*math.sin(t*79+angle*2)+.002*math.sin(angle*7-t*31))*math.sin(math.pi*t)
   p=center+(right*math.cos(angle)+front*math.sin(angle))*(radius+fold)
   points.append(tuple(p));weights.append({joints[0]:(1-blend)*(1-end),joints[1]:blend*(1-end),joints[2]:end});uvs.append((i/segments*6,t*12))
 for j in range(rings):
  for i in range(segments):
   n=j*(segments+1)+i;faces.append((n,n+1,n+segments+2,n+segments+1))
 return skin_mesh(name,points,faces,weights,mat,uvs)

for side in ['Left','Right']:
 limb('EG woman tunic '+side+' sleeve',joint(side+'Arm'),joint(side+'ForeArm'),joint(side+'Hand'),[side+'Arm',side+'ForeArm',side+'Hand'],[.069,.054,.032],ivory)
 # Each trouser leg follows its own thigh/knee. Widen cloth, not the skeleton.
 limb('EG woman loose '+side+' trouser leg',joint(side+'UpLeg')+Vector((0,0,.04)),joint(side+'Leg'),joint(side+'Foot')+Vector((0,0,-.006)),[side+'UpLeg',side+'Leg',side+'Foot'],[.094,.082,.073],sand,40)

def torso_weight(z,x):
 if z>1.35:return {'Spine2':1}
 if z>1.25:
  a=(z-1.25)/.10;return {'Spine2':a,'Spine1':1-a}
 if z>1.15:
  a=(z-1.15)/.10;return {'Spine1':a,'Spine':1-a}
 if z>1.14:return {'Spine':1}
 if z>1.035:
  a=(z-1.035)/.105;return {'Spine':a,'Hips':1-a}
 leg=max(0,min(.92,(1.01-z)/.31))
 left=max(0,min(1,.5+x/.09))
 return {'Hips':1-leg,'LeftUpLeg':leg*left,'RightUpLeg':leg*(1-left)}

# Continuous lower tunic panels overlap the upper shell. Side slits open below
# the hips; leg weights let front/back fabric lift with seated thighs.
profile=[(1.431,.058,.057),(1.410,.112,.100),(1.383,.149,.121),(1.351,.165,.138),(1.310,.162,.146),(1.270,.154,.148),(1.225,.151,.145),(1.18,.151,.145),(1.14,.158,.150),(1.08,.173,.158),(1.02,.186,.169),(.97,.198,.177),(.92,.210,.181),(.86,.220,.185),(.80,.228,.189),(.735,.233,.191),(.717,.233,.191)]
seg=64;points=[];weights=[];faces=[];uvs=[]
for j,(z,rx,ry) in enumerate(profile):
 for i in range(seg+1):
  a=math.tau*i/seg
  fold=1+.026*math.sin(a*9+z*7)+.015*math.sin(a*15-z*9)
  x=rx*math.sin(a)*fold;y=-.005-ry*math.cos(a)*fold
  points.append((x,y,z));weights.append(torso_weight(z,x));uvs.append((i/seg*8,z*12))
for j in range(len(profile)-1):
 for i in range(seg):
  # Open both side seams, while leaving front/back coverage over trousers.
  if profile[j][0]<.94 and (abs(i-seg//4)<2 or abs(i-3*seg//4)<2):continue
  n=j*(seg+1)+i;faces.append((n,n+1,n+seg+2,n+seg+1))
skin_mesh('EG woman tunic full body side slit panels',points,faces,weights,ivory,uvs)

# A narrow stitched placket with small tone-on-tone buttons.
points=[];weights=[];faces=[]
for z in [1.26,1.20,1.14,1.08,1.02,.96,.90,.84,.78,.72]:
 ry=.196 if z<.95 else .178 if z<1.08 else .155 if z<1.18 else .153
 for x in [-.010,.010]:points.append((x,-ry-.008,z));weights.append(torso_weight(z,x))
for i in range(len(points)//2-1):faces.append((i*2,i*2+1,i*2+3,i*2+2))
skin_mesh('EG woman tunic button placket',points,faces,weights,ivory)
for z in [1.24,1.16,1.08,1.00,.92,.84,.76]:
 y=-.207 if z<.95 else -.189 if z<1.08 else -.166
 pts=[(.005*math.cos(a),y,z+.005*math.sin(a)) for a in [i*math.tau/12 for i in range(12)]]
 skin_mesh('EG woman tunic button',pts,[tuple(range(12))],[torso_weight(z,0) for _ in pts],button)

# Hood rings run from the open face edge around the original hair to the rear.
# They deliberately leave a little front fringe visible, as in the concept.
hood=[(-.098,.080,.104,1.555),(-.096,.087,.111,1.558),(-.073,.105,.128,1.555),(-.035,.119,.136,1.553),(.012,.126,.137,1.55),(.055,.126,.131,1.55),(.100,.107,.114,1.55),(.133,.070,.080,1.552),(.150,.018,.028,1.554)]
points=[];weights=[];uvs=[];faces=[];seg=64
for j,(y,rx,rz,cz) in enumerate(hood):
 for i in range(seg+1):
  a=math.tau*i/seg;fold=1+.024*math.sin(a*7+j*.65)+.010*math.sin(a*13-j*.45)
  points.append((rx*math.sin(a)*fold,y,cz+rz*math.cos(a)*fold));weights.append({'Head':1});uvs.append((i/seg*6,j/len(hood)*4))
for j in range(len(hood)-1):
 for i in range(seg):
  n=j*(seg+1)+i;faces.append((n,n+1,n+seg+2,n+seg+1))
faces.append(tuple(range((len(hood)-1)*(seg+1),len(hood)*(seg+1)-1)))
skin_mesh('EG woman hijab open face hood',points,faces,weights,cocoa,uvs)

# Wrapped collar covers neck and the original shoulder-length hair. Its upper
# edge follows the neck/head while the lower folds follow the chest.
profile=[(1.469,.085,.105),(1.451,.092,.143),(1.428,.102,.170),(1.405,.116,.180),(1.381,.137,.183),(1.360,.148,.185),(1.340,.149,.184),(1.321,.136,.180),(1.303,.110,.169)]
points=[];weights=[];faces=[];uvs=[]
for j,(z,rx,ry) in enumerate(profile):
 for i in range(seg+1):
  a=i*math.tau/seg;fold=1+.030*math.sin(a*5+j*1.8)
  zz=z-.047*max(0,math.cos(a))+.018*math.sin(a+1.2)+.006*math.cos(a*3+j*.6)
  points.append((rx*math.sin(a)*fold,.012-ry*math.cos(a)*fold,zz))
  head=max(0,min(1,(z-1.405)/.08));weights.append({'Neck':head,'Spine2':1-head});uvs.append((i/seg*6,j*.32))
for j in range(len(profile)-1):
 for i in range(seg):
  n=j*(seg+1)+i;faces.append((n,n+1,n+seg+2,n+seg+1))
skin_mesh('EG woman hijab wrapped collar',points,faces,weights,cocoa,uvs)

# A triangular rear tail drapes below the shoulder blades, following spine.
points=[];weights=[];faces=[];uvs=[]
for j in range(19):
 t=j/18;z=1.40-t*.27;width=.105*(1-t)+.012*t
 for i in range(25):
  u=i/24*2-1
  y=.178+.009*math.sin(t*math.pi)+.004*math.cos(u*9+t*6)
  points.append((u*width,y,z+.010*u*u));weights.append({'Spine2':1-t,'Spine1':t});uvs.append((i/24*4,t*5))
for j in range(18):
 for i in range(24):
  n=j*25+i;faces.append((n,n+1,n+26,n+25))
skin_mesh('EG woman hijab back drape',points,faces,weights,cocoa,uvs)

for o in list(bpy.context.scene.objects):
 if o.type=='MESH' and o not in garments:bpy.data.objects.remove(o,do_unlink=True)
parts=[{'name':o.name,'vertices':len(o.data.vertices),'polygons':len(o.data.polygons)} for o in garments]
# One shared skin and four material draws, rather than a draw for each button.
bpy.ops.object.select_all(action='DESELECT')
for o in garments:o.select_set(True)
bpy.context.view_layer.objects.active=garments[0];bpy.ops.object.join()
combined=bpy.context.view_layer.objects.active;combined.name='EG woman everyday outfit'
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'woman-everyday-outfit-v2.blend'))
target=OUT/'woman-outfit-v2.glb'
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_skins=True,export_animations=False,export_lights=False,export_cameras=False,export_tangents=False)

# Blender's image link replaces Base Color during export. Set the intended PBR
# factors directly in the GLB, preserving all binary texture/geometry bytes.
import struct
raw=target.read_bytes();length=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+length]);binary=raw[20+length:]
colors={'EG tunic ivory linen':[.83,.78,.66,1],'EG trousers sand cotton':[.56,.43,.29,1],'EG scarf warm cocoa':[.31,.21,.17,1]}
for m in g['materials']:
 if m['name'] in colors:m['pbrMetallicRoughness']['baseColorFactor']=colors[m['name']]
encoded=json.dumps(g,separators=(',',':')).encode();encoded+=b' '*((-len(encoded))%4)
target.write_bytes(struct.pack('<4sII',b'glTF',2,20+len(encoded)+len(binary))+struct.pack('<I4s',len(encoded),b'JSON')+encoded+binary)
report={'version':2,'concept':'assets-src/references/egypt/clothing/woman-everyday-outfit-concept-v1.png','source':str(source.relative_to(ROOT)),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'file':str(target.relative_to(ROOT)),'bytes':target.stat().st_size,'parts':parts,'materialDraws':len(g['meshes'][0]['primitives']),'originalFaceBodyHairAnimationUnmodified':True,'construction':'separate skin linked to original avatar joints; side slit panels follow thighs'}
(ROOT/'reports/EGYPT_WOMAN_OUTFIT_V2.json').write_text(json.dumps(report,indent=2)+'\n')
print('OUTFIT_V2',json.dumps(report))
