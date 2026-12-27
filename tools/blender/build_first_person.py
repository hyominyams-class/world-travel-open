"""Skinned first-person hands, held objects and authored interaction clips.

Anatomical mesh, joint locations and weights derive from MakeHuman v1.3.0 CC0 assets.
Only hands/forearms are retained. No reference image is used as a first-person overlay.
Blender coordinates: X right, Y forward, Z up; glTF export is Y up, forward -Z.
"""
import bpy, math, json, random, sys, array
from pathlib import Path
from mathutils import Vector, Quaternion, Matrix
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'assets-src/first-person/sources/makehuman-v1.3.0'
OUT=ROOT/'public/assets/first-person';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/first-person';R=random.Random(1010)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.unit_settings.system='METRIC';S.render.fps=60
M={};RIGS={};POSE={};OBJECTS={};SKIN_MESHES=[]
def mat(name,c,r=.6,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*c,1);b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=metal;M[name]=m;return m
mat('Skin',(.51,.31,.22),.53);mat('Nails',(.61,.40,.32),.32);mat('Cotton',(.075,.11,.12),.91);mat('Cuff',(.06,.082,.09),.86)
mat('Bottle',(.34,.45,.43),.28);mat('Grip',(.038,.056,.057),.52);mat('Steel',(.58,.62,.63),.24,.9)
mat('Paper',(.83,.80,.71),.86);mat('BookCover',(.08,.23,.27),.59);mat('Ink',(.70,.70,.59),.65)
mat('UmbrellaFabric',(.20,.31,.25),.80);mat('CameraBody',(.038,.048,.057),.44,.2);mat('CameraScreen',(.028,.045,.057),.18,.12);mat('Rubber',(.018,.023,.028),.8)
# Exportable skin detail is baked below: subtle chromatic variation and fine pores.
for name in ['Skin','Cotton','Cuff','Paper','UmbrellaFabric']:
 m=M[name];n=m.node_tree.nodes;l=m.node_tree.links;b=n.get('Principled BSDF')
 tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=850 if name=='Skin' else 420;tex.inputs['Detail'].default_value=2;tex.inputs['Roughness'].default_value=.65
 tc=n.new('ShaderNodeTexCoord');l.new(tc.outputs['Object'],tex.inputs['Vector'])
 bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.17 if name=='Skin' else .11;bump.inputs['Distance'].default_value=.00018 if name=='Skin' else .0003;l.new(tex.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],b.inputs['Normal'])
 if name=='Skin':
  noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=85;noise.inputs['Detail'].default_value=3;l.new(tc.outputs['Object'],noise.inputs['Vector'])
  ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.15;ramp.color_ramp.elements[0].color=(.40,.225,.16,1);ramp.color_ramp.elements[1].position=.85;ramp.color_ramp.elements[1].color=(.54,.34,.25,1);l.new(noise.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs[0],b.inputs['Base Color'])
  b.inputs['Subsurface Weight'].default_value=.08;b.inputs['Subsurface Radius'].default_value=(.8,.35,.18)
def mesh(n,vs,fs,material,smooth=True):
 d=bpy.data.meshes.new(n);d.from_pydata(vs,[],fs);d.update();o=bpy.data.objects.new(n,d);S.collection.objects.link(o);d.materials.append(M[material])
 for p in d.polygons:p.use_smooth=smooth
 return o
def uv(o):
 layer=o.data.uv_layers.active or o.data.uv_layers.new()
 for f in o.data.polygons:
  axis=max(range(3),key=lambda i:abs(f.normal[i]));axes=([1,2] if axis==0 else [0,2] if axis==1 else [0,1])
  for li in f.loop_indices:
   p=o.data.vertices[o.data.loops[li].vertex_index].co;layer.data[li].uv=(p[axes[0]]*10,p[axes[1]]*10)
def box(n,loc,dims,material,bevel=.002,parent=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=n;o.dimensions=dims;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(M[material]);o.parent=parent;uv(o)
 if bevel:
  mod=o.modifiers.new('Rounded manufactured edges','BEVEL');mod.width=bevel;mod.segments=4
  mod=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');mod.keep_sharp=True
 return o
def lathe(n,loc,profile,material,parent=None,segments=64):
 vs=[(r*math.cos(i*math.tau/segments),r*math.sin(i*math.tau/segments),h) for r,h in profile for i in range(segments)]
 fs=[(j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i) for j in range(len(profile)-1) for i in range(segments)]
 o=mesh(n,vs,fs,material);o.location=loc;o.parent=parent;uv(o);return o
def cyl(n,loc,r,h,material,parent=None):return lathe(n,loc,[(0,-h/2),(r,-h/2),(r,h/2),(0,h/2)],material,parent)
def tube(n,points,r,material,parent=None):
 d=bpy.data.curves.new(n,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=4;sp=d.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
 for bp,p in zip(sp.bezier_points,points):bp.co=p;bp.handle_left_type='AUTO';bp.handle_right_type='AUTO'
 o=bpy.data.objects.new(n,d);S.collection.objects.link(o);d.materials.append(M[material]);o.parent=parent;return o
def empty(n):
 o=bpy.data.objects.new(n,None);S.collection.objects.link(o);OBJECTS[n]=o;o.rotation_mode='QUATERNION';return o
V=[];F=[];UV=[];FUV={};group=''
for line in (SOURCE/'base.obj').read_text().splitlines():
 a=line.split()
 if not a:continue
 if a[0]=='v':V.append(Vector(tuple(map(float,a[1:4]))))
 if a[0]=='vt':UV.append(tuple(map(float,a[1:3])))
 if a[0]=='g':group=a[1]
 if a[0]=='f' and group=='body':
  face=[int(p.split('/')[0])-1 for p in a[1:]];F.append(face);FUV[tuple(face)]=[UV[int(p.split('/')[1])-1] for p in a[1:]]
SKEL=json.loads((SOURCE/'default.mhskel').read_text());WEIGHTS=json.loads((SOURCE/'default_weights.mhw').read_text())['weights']
def joint(n):return sum((V[i] for i in SKEL['joints'][n]),Vector())/len(SKEL['joints'][n])
def make_hand(side):
 wrist=joint('wrist.'+side+'____head');index=joint('finger2-1.'+side+'____head');pinky=joint('finger5-1.'+side+'____head');middle=joint('finger3-1.'+side+'____head')
 along=(middle-wrist).normalized();thumbside=(index-pinky);thumbside=(thumbside-along*thumbside.dot(along)).normalized();normal=thumbside.cross(along).normalized();sign=-1 if side=='R' else 1
 def convert(v):
  d=(v-wrist)*.105;return Vector((sign*d.dot(thumbside),-sign*d.dot(normal),d.dot(along)))
 names=[k for k in WEIGHTS if k.endswith('.'+side) and k.startswith(('finger','metacarpal','wrist','lowerarm'))]
 weights={}
 for n in names:
  for i,w in WEIGHTS[n]:
   if w>.0001:weights.setdefault(i,{})[n]=w
 # Trim above the elbow, keep a continuous skin mesh and the existing finger-web topology.
 chosen=[f for f in F if all(i in weights for i in f)]
 ids=sorted(set(i for f in chosen for i in f));mapping={old:new for new,old in enumerate(ids)}
 data=bpy.data.armatures.new('Hand bones '+side);rig=bpy.data.objects.new('HandRig_'+side,data);S.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
 for n in names:
  src=SKEL['bones'][n];b=data.edit_bones.new(n);b.head=convert(joint(src['head']));b.tail=convert(joint(src['tail']));b.align_roll(Vector((0,-1,0)))
 for n in names:
  parent=SKEL['bones'][n]['parent']
  if parent in data.edit_bones and not n.startswith('wrist'):data.edit_bones[n].parent=data.edit_bones[parent]
 bpy.ops.object.mode_set(mode='OBJECT');rig.select_set(False);rig.rotation_mode='QUATERNION'
 skin=mesh('Anatomical hand '+side,[convert(V[i]) for i in ids],[tuple(mapping[i] for i in f) for f in chosen],'Skin');skin.parent=rig
 bodyuv=skin.data.uv_layers.new(name='BodyUV')
 for polygon,face in zip(skin.data.polygons,chosen):
  for li,coord in zip(polygon.loop_indices,FUV[tuple(face)]):bodyuv.data[li].uv=coord
 for n in names:
  vg=skin.vertex_groups.new(name=n)
  for i in ids:
   if n in weights[i]:vg.add([mapping[i]],weights[i][n]/sum(weights[i].values()),'REPLACE')
 arm=skin.modifiers.new('Finger skinning','ARMATURE');arm.object=rig;arm.use_deform_preserve_volume=True
 sub=skin.modifiers.new('Anatomical surface refinement','SUBSURF');sub.levels=1;sub.render_levels=1
 SKIN_MESHES.append(skin)
 # Cloth sleeve follows the actual forearm topology. The wrist remains exposed.
 sleeve_faces=[f for f in chosen if all(convert(V[i]).z<-.095 for i in f)]
 sids=sorted(set(i for f in sleeve_faces for i in f));smap={i:j for j,i in enumerate(sids)}
 if sids:
  elbow=convert(joint('lowerarm01.'+side+'____head'));axis=elbow.normalized()
  sv=[]
  for i in sids:
   v=convert(V[i]);radial=v-axis*v.dot(axis);sv.append(v+radial.normalized()*.006)
  sleeve=mesh('Cotton sleeve '+side,sv,[tuple(smap[i] for i in f) for f in sleeve_faces],'Cotton');sleeve.parent=rig
  for n in names:
   vg=sleeve.vertex_groups.new(name=n)
   for i in sids:
    if n in weights[i]:vg.add([smap[i]],weights[i][n]/sum(weights[i].values()),'REPLACE')
  mod=sleeve.modifiers.new('Sleeve skinning','ARMATURE');mod.object=rig;mod=sleeve.modifiers.new('Cloth surface','SUBSURF');mod.levels=1;mod.render_levels=1;mod=sleeve.modifiers.new('Cloth thickness','SOLIDIFY');mod.thickness=.002
  edges={}
  for face in sleeve.data.polygons:
   ids=list(face.vertices)
   for a,b in zip(ids,ids[1:]+ids[:1]):key=tuple(sorted((a,b)));edges[key]=edges.get(key,0)+1
  links={}
  for (a,b),count in edges.items():
   if count==1:links.setdefault(a,[]).append(b);links.setdefault(b,[]).append(a)
  loops=[];remaining=set(links)
  while remaining:
   first=next(iter(remaining));loop=[first];previous=None;current=first
   while True:
    remaining.discard(current);choices=[n for n in links[current] if n!=previous]
    if not choices:break
    nxt=choices[0]
    if nxt==first:break
    if nxt in loop:break
    loop.append(nxt);previous,current=current,nxt
   if len(loop)>5:loops.append(loop)
  if loops:
   rim=max(loops,key=lambda loop:sum(sv[i].z for i in loop)/len(loop));points=[sv[i] for i in rim];tube('Bound cotton cuff '+side,points+[points[0]],.003,'Cuff',rig)
 # Nail colour and gloss use the compatible anatomical skin texture, without detached overlay plates.
 RIGS[side]=rig;OBJECTS[rig.name]=rig
 for bone in rig.pose.bones:bone.rotation_mode='QUATERNION'
 return rig
make_hand('R');make_hand('L')
print('ANATOMICAL_HANDS_READY',[(m.name,len(m.data.vertices),len(m.data.polygons)) for m in SKIN_MESHES],flush=True)

# Carefully dimensioned, unbranded held objects. Every visible part is real 3D geometry.
bottle=empty('WaterBottle');lathe('Bottle shell',(0,0,0),[(0,0),(.024,0),(.032,.003),(.035,.012),(.036,.030),(.036,.205),(.032,.23),(.021,.243),(.020,.265),(.016,.265),(.016,.238),(.031,.20),(.031,.016),(0,.016)],'Bottle',bottle)
lathe('Bottle mouth rim',(0,0,.264),[(.016,0),(.020,0),(.020,.003),(.016,.003)],'Steel',bottle)
for h in [.035,.204]:lathe('Bottle seam',(0,0,h),[(.0361,0),(.0361,.0015)],'Bottle',bottle)
caproot=empty('WaterCap');cyl('Cap core',(0,0,.009),.0225,.020,'Grip',caproot)
for i in range(40):
 a=i*math.tau/40;o=box('Cap knurl',(math.cos(a)*.0225,math.sin(a)*.0225,.009),(.0013,.0013,.017),'Grip',.0005,caproot)
lathe('Rubber cap gasket',(0,0,-.001),[(.018,0),(.020,0),(.020,.002),(.018,.002)],'Rubber',caproot)
book=empty('HeldBook');box('Clothbound cover',(0,0,0),(.235,.035,.295),'BookCover',.004,book);box('Paper page block',(.002,0,0),(.222,.029,.283),'Paper',.002,book)
for y in [-.019,.019]:box('Hardcover',(0,y,0),(.239,.003,.299),'BookCover',.002,book)
box('Rounded cloth spine',(-.117,0,0),(.012,.04,.294),'BookCover',.005,book)
for i in range(14):box('Page edge line',(.1135,0,-.13+i*.020),(.0005,.025,.0004),'Ink',0,book)
for z in [-.102,-.093]:box('Original cover rule',(0,-.021,z),(.15,.0005,.001),'Ink',0,book)
mark=cyl('Original cover stamp',(.012,-.021,.04),.027,.0008,'Ink',book);mark.rotation_euler.x=math.pi/2
camera=empty('HeldCamera');box('Camera magnesium body',(0,0,0),(.149,.054,.091),'CameraBody',.01,camera)
box('Rear LCD bezel',(-.008,-.029,0),(.112,.004,.071),'Rubber',.005,camera);lcd=box('Live LCD',(-.008,-.032,0),(.104,.001,.062),'CameraScreen',.003,camera)
for loop in lcd.data.loops:
 v=lcd.data.vertices[loop.vertex_index].co;lcd.data.uv_layers.active.data[loop.index].uv=((v.x+.052)/.104,(v.z+.031)/.062)
for x,z in [(.063,-.025),(.063,.008),(.042,.043)]:
 o=cyl('Camera dial',(x,-.031,z),.0055,.003,'Steel',camera);o.rotation_euler.x=math.pi/2
o=lathe('Lens barrel',(0,.044,0),[(0,0),(.029,0),(.029,.028),(.023,.032),(.020,.032),(.020,.005),(0,.005)],'CameraBody',camera);o.rotation_euler.x=-math.pi/2
cyl('Shutter button',(.05,0,.049),.009,.006,'Steel',camera)
umbrella=empty('HeldUmbrella');lathe('Contoured umbrella grip',(0,0,0),[(0,0),(.013,0),(.018,.014),(.016,.09),(.013,.114),(0,.114)],'Grip',umbrella)
cyl('Umbrella shaft',(0,0,.43),.0055,.64,'Steel',umbrella)
runner=empty('UmbrellaRunner');runner.parent=umbrella;cyl('Sliding runner',(0,0,0),.012,.045,'Grip',runner)
canopy=empty('UmbrellaCanopy');canopy.parent=umbrella
for panel in range(8):
 vs=[];fs=[]
 for j in range(13):
  r=.65*j/12
  for k in range(7):
   a=(panel+k/6)*math.tau/8;zz=.105*(1-(r/.65)**2)-.045*math.sin(k/6*math.pi)*(r/.65)**3
   vs.append((math.cos(a)*r,math.sin(a)*r,zz))
 for j in range(12):
  for k in range(6):a=j*7+k;fs.append((a,a+1,a+8,a+7))
 o=mesh('Umbrella cloth panel '+str(panel),vs,fs,'UmbrellaFabric');o.parent=canopy;mod=o.modifiers.new('Canopy physical thickness','SOLIDIFY');mod.thickness=.0008
 a=panel*math.tau/8;tube('Umbrella rib',[(math.cos(a)*r,math.sin(a)*r,.105*(1-(r/.65)**2)-.005) for r in [0,.16,.33,.5,.65]],.002,'Steel',canopy)
lathe('Canopy ferrule',(0,0,.11),[(0,0),(.011,0),(.007,.026),(0,.029)],'Grip',canopy)
exec(compile((ROOT/'tools/blender/first_person_armature.py').read_text(),'connected first person arms','exec'))
connect_arm_chains(RIGS)
exec(compile((ROOT/'tools/blender/first_person_clothing.py').read_text(),'first person clothing','exec'))
exec(compile((ROOT/'tools/blender/first_person_umbrella_style.py').read_text(),'umbrella target styling','exec'))
# Rigged pose presets. Curves are sampled by the runtime, giving smooth interruptible equip/use/stow.
def Q(x=0,y=0,z=0):
 from mathutils import Euler
 return Euler(tuple(math.radians(v) for v in (x,y,z)),'XYZ').to_quaternion()
WATER_B=Vector((.172,.635,-.34));RIGHT=Vector((.22,.58,-.245));RQ=Q(0,90,90);LQ=Q(0,-90,-90)
HIDDEN_R=(Vector((.35,.28,-.72)),RQ);HIDDEN_L=(Vector((-.35,.28,-.72)),LQ)
def neutral():
 d={n:(Vector((0,0,0)),Quaternion(),Vector((1,1,1))) for n in OBJECTS}
 d['HandRig_R']=(*HIDDEN_R,Vector((1,1,1)));d['HandRig_L']=(*HIDDEN_L,Vector((1,1,1)))
 d['WaterBottle']=(WATER_B.copy(),Quaternion(),Vector((1,1,1)));d['WaterCap']=(WATER_B+Vector((0,0,.265)),Quaternion(),Vector((1,1,1)))
 d['HeldBook']=(Vector((0,.62,-.185)),Q(8,0,0),Vector((1,1,1)))
 d['HeldCamera']=(Vector((0,.46,-.18)),Quaternion(),Vector((1,1,1)))
 d['HeldUmbrella']=(Vector((.22,.64,-.315)),Quaternion(),Vector((1,1,1)))
 d['UmbrellaCanopy']=(Vector((0,0,.645)),Quaternion(),Vector((1,1,1)));d['UmbrellaRunner']=(Vector((0,0,.48)),Quaternion(),Vector((1,1,1)))
 return d
def grip(side,kind):
 pose_file=SRC/'grip-poses.json'
 if pose_file.exists():
  saved=json.loads(pose_file.read_text()).get(kind+'.'+side)
  if saved:return {n:Quaternion(q) for n,q in saved.items()}
 result={}
 for name in RIGS[side].pose.bones.keys():
  result[name]=Quaternion()
  if not name.startswith('finger'):continue
  digit=int(name[6]);segment=int(name[8]);angles={'relax':[24,32,18],'water':[42,72,45],'umbrella':[60,83,46],'book':[12,24,10],'camera':[23,35,18],'cap':[34,50,20],'runner':[60,83,46]}[kind]
  if digit==1:
   # Opposition at the base of the thumb, then flexion of its pad onto the object.
   result[name]=Q(-[10,32,22][segment-1],(18 if side=='R' else -18) if segment==1 else 0,(-22 if side=='R' else 22) if segment==1 else 0)
  else:result[name]=Q(-angles[segment-1]*(1+(digit-3)*.05),0,0)
 return result
def hold(kind):
 d=neutral();g={'R':grip('R','relax'),'L':grip('L','relax')}
 if kind=='water':d['HandRig_R']=(RIGHT.copy(),RQ,Vector((1,1,1)));g['R']=grip('R','water')
 if kind=='umbrella':d['HandRig_R']=(Vector((.249,.60,-.285)),Q(25,0,0)@RQ,Vector((1,1,1)));g['R']=grip('R','umbrella')
 if kind=='book':
  d['HandRig_R']=(Vector((.137,.532,-.28)),RQ,Vector((1,1,1)));d['HandRig_L']=(Vector((-.137,.532,-.28)),LQ,Vector((1,1,1)));g={s:grip(s,'book') for s in ['R','L']}
 if kind=='camera':
  d['HandRig_R']=(Vector((.098,.405,-.225)),RQ,Vector((1,1,1)));d['HandRig_L']=(Vector((-.098,.405,-.225)),LQ,Vector((1,1,1)));g={s:grip(s,'camera') for s in ['R','L']}
 return d,g
def clip(name,frames):
 previous_quaternions={}
 # One same-named NLA track per object is merged into one glTF animation group.
 for o in OBJECTS.values():o.animation_data_clear();o.animation_data_create()
 for frame,d,g in frames:
  for n,(p,q,scale) in d.items():
   o=OBJECTS[n];o.location=p;o.rotation_quaternion=q;o.scale=scale;o.keyframe_insert('location',frame=frame,group=name);o.keyframe_insert('rotation_quaternion',frame=frame,group=name);o.keyframe_insert('scale',frame=frame,group=name)
  for side in ['R','L']:
   for n,q in g[side].items():
    b=RIGS[side].pose.bones[n];b.rotation_quaternion=q
   rig=RIGS[side];position,rotation,_=d[rig.name]
   solve_arm(rig,side,position,rotation)
   for b in rig.pose.bones:
    # Keep quaternion signs continuous through twist and regrip transitions.
    key=(side,b.name);previous=previous_quaternions.get(key)
    if previous is not None and b.rotation_quaternion.dot(previous)<0:b.rotation_quaternion.negate()
    previous_quaternions[key]=b.rotation_quaternion.copy()
    b.keyframe_insert('rotation_quaternion',frame=frame,group=name)
    if b.name.startswith(('upperarm','lowerarm','wrist')):
     b.keyframe_insert('location',frame=frame,group=name);b.keyframe_insert('scale',frame=frame,group=name)
 for o in OBJECTS.values():
  action=o.animation_data.action
  if not action:continue
  action.name=name+'_'+o.name;action['clip_name']=name;track=o.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,1,action);o.animation_data.action=None
 # Stash tracks before clearing for the next clip.
 for o in OBJECTS.values():
  o['_clips']=o.get('_clips',[])+[o.animation_data.nla_tracks[-1].strips[0].action.name]
CLIPS={}
def add_clip(name,frames):
 clip(name,frames);CLIPS[name]={'frames':frames[-1][0],'seconds':(frames[-1][0]-1)/60}
for kind in ['water','book','camera','umbrella']:
 d,g=hold(kind);add_clip(kind+'_hold',[(1,d,g),(60,d,g)])
# Water: sampled shared cap/hand transforms keep contact during each twist.
# Separate release/reset strokes avoid rotating the wrist through a full screw turn.
def smooth(t):
 t=max(0,min(1,t));return t*t*(3-2*t)
def sample(keys,frame):
 for (a,x),(b,y) in zip(keys,keys[1:]):
  if frame<=b:return x+(y-x)*smooth((frame-a)/(b-a))
 return keys[-1][1]
frames=[]
cap_origin=WATER_B+Vector((0,0,.265))
cap_grip_offset=Vector((-.044,-.042,-.020))
closed=grip('L','cap');relaxed=grip('L','relax')
for frame in range(1,351):
 d,g=hold('water')
 # The bottle and its holding hand always use the same rigid transform.
 drink=sample([(1,0),(132,0),(169,1),(205,1),(242,0),(350,0)],frame)
 qb=Q(67*drink,0,-8*drink);bp=WATER_B.lerp(Vector((.08,.33,-.11)),drink)
 d['WaterBottle']=(bp,qb,Vector((1,1,1)))
 d['HandRig_R']=(bp+qb@(RIGHT-WATER_B),qb@RQ,Vector((1,1,1)))
 # Two opening strokes with a relaxed-finger wrist reset, then reverse to close.
 angle=sample([(1,0),(36,0),(60,45),(80,45),(104,90),(250,90),(274,45),(294,45),(314,0),(350,0)],frame)
 wrist=-45+sample([(1,0),(36,0),(60,45),(66,45),(76,0),(80,0),(104,45),(250,45),(274,0),(280,0),(290,45),(294,45),(314,0),(350,0)],frame)
 thread=angle/90*.007
 aside=sample([(1,0),(104,0),(126,1),(226,1),(250,0),(350,0)],frame)
 cp=cap_origin+Vector((-.20*aside,-.04*aside,thread+.065*aside))
 cq=Q(0,0,angle)
 d['WaterCap']=(cp,cq,Vector((1,1,1)))
 release=sample([(1,1),(25,1),(36,0),(60,0),(66,1),(76,1),(80,0),(274,0),(280,1),(290,1),(294,0),(314,0),(320,1),(350,1)],frame)
 approach=sample([(1,0),(25,1),(314,1),(350,0)],frame)
 hq=Q(0,0,wrist)
 hp=cp+hq@cap_grip_offset+Vector((-.012*release,-.006*release,.008*release))
 d['HandRig_L']=(HIDDEN_L[0].lerp(hp,approach),LQ.slerp(hq@LQ,approach),Vector((1,1,1)))
 g['L']={n:closed[n].slerp(relaxed[n],release) for n in closed}
 frames.append((frame,d,g))
add_clip('water_use',frames)
# Empty hands are kept near the lower edge, with relaxed digits.
d,g=hold('water');d['HandRig_R']=(Vector((.24,.48,-.24)),Q(-10,0,0)@RQ,Vector((1,1,1)));d['HandRig_L']=(Vector((-.24,.48,-.24)),Q(-10,0,0)@LQ,Vector((1,1,1)))
g={s:grip(s,'relax') for s in ['R','L']};add_clip('empty_hold',[(1,d,g),(60,d,g)])
# Dressing keeps the player-facing motion below the chin: front closure or cuff adjustment.
for name,hood in [('garment_wear',False),('hood_adjust',True)]:
 frames=[]
 for frame,amount in [(1,0),(24,1),(55,1),(80,0)]:
  d,g=hold('water')
  for side in ['R','L']:
   sign=1 if side=='R' else -1;q=RQ if side=='R' else LQ
   start=Vector((sign*.24,.48,-.24));target=Vector((sign*(.25 if hood else .06),.34,.06 if hood else -.21))
   turn=Q(60 if hood else 35,0,-sign*15)@q
   d['HandRig_'+side]=(start.lerp(target,amount),(Q(-10,0,0)@q).slerp(turn,amount),Vector((1,1,1)));g[side]=grip(side,'relax')
  if frame==55 and not hood:d['HandRig_R']=(Vector((.025,.34,-.08)),Q(45,0,-15)@RQ,Vector((1,1,1)));g['R']=grip('R','camera')
  frames.append((frame,d,g))
 add_clip(name,frames)
frames=[]
for frame,y in [(1,.92),(22,.78),(46,.64),(70,.62)]:
 d,g=hold('book');delta=Vector((0,y-.62,0))
 for n in ['HeldBook','HandRig_R','HandRig_L']:
  p,q,s=d[n];d[n]=(p+delta,q,s)
 frames.append((frame,d,g))
add_clip('book_receive',frames)
frames=[]
for frame,up in [(1,0),(18,.025),(30,.025),(39,.021),(56,0)]:
 d,g=hold('camera')
 for n in ['HeldCamera','HandRig_R','HandRig_L']:
  p,q,s=d[n];d[n]=(p+Vector((0,-up,up)),q,s)
 frames.append((frame,d,g))
add_clip('camera_shutter',frames)
# Reach the slider with an open hand, grip, push/pull, then release and withdraw.
# Finger contact and slider motion share the same authored target on every frame.
for name,opening in [('umbrella_open',True),('umbrella_close',False)]:
 frames=[]
 for frame in range(1,109):
  progress=sample([(1,0),(30,0),(78,1),(108,1)],frame)
  amount=progress if opening else 1-progress
  d,g=hold('umbrella');d['UmbrellaRunner']=(Vector((0,0,.20+.28*amount)),Quaternion(),Vector((1,1,1)))
  reach=sample([(1,0),(22,1),(82,1),(108,0)],frame)
  contact=sample([(1,0),(20,0),(28,1),(78,1),(88,0),(108,0)],frame)
  # The holding hand absorbs a few millimetres of pressure without losing the handle.
  pressure=Vector((0,0,-.003*math.sin(progress*math.pi)))
  for node in ['HeldUmbrella','HandRig_R']:
   position,rotation,scale=d[node];d[node]=(position+pressure,rotation,scale)
  target=Vector((.177,.60,-.135+amount*.28))+pressure
  d['HandRig_L']=(HIDDEN_L[0].lerp(target,reach),LQ,Vector((1,1,1)))
  loose=grip('L','relax');grasp=grip('L','runner')
  g['L']={n:loose.get(n,Quaternion()).slerp(q,contact) for n,q in grasp.items()}
  frames.append((frame,d,g))
 add_clip(name,frames)
# Rebuild all named tracks after recording actions; mesh and rig keep one clean bind pose.
for o in OBJECTS.values():
 saved=list(o.get('_clips',[]));o.animation_data_clear();o.animation_data_create()
 for name in saved:
  action=bpy.data.actions.get(name)
  if action:
   # Names retain the longest clip prefix before the object suffix.
   clip_name=action.get('clip_name') or name[:-(len(o.name)+1)];track=o.animation_data.nla_tracks.new();track.name=clip_name;track.strips.new(clip_name,1,action);track.mute=True
 if '_clips' in o:del o['_clips']
 o.location=(0,0,0);o.rotation_quaternion=Quaternion();o.scale=(1,1,1)
for rig in RIGS.values():
 for b in rig.pose.bones:b.matrix_basis=Matrix.Identity(4)
print('FIRST_PERSON_CLIPS',list(CLIPS),flush=True)
# Apply surface modifiers while retaining the armature modifier and weights.
for o in list(S.objects):
 if o.type=='CURVE':
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
  if o.name.startswith('Bound cotton cuff'):
   side=o.name[-1];vg=o.vertex_groups.new(name='lowerarm02.'+side);vg.add(list(range(len(o.data.vertices))),1,'REPLACE');mod=o.modifiers.new('Cuff follows forearm','ARMATURE');mod.object=RIGS[side]
 if o.type!='MESH':continue
 bpy.context.view_layer.objects.active=o
 for mod in list(o.modifiers):
  if mod.type!='ARMATURE':
   try:bpy.ops.object.modifier_apply(modifier=mod.name)
   except RuntimeError:pass
 if not o.data.uv_layers:uv(o)
 # Cloth and ribs fold down around the fixed ferrule. Morphing preserves the contact point
 # at the shaft instead of stretching an entire disk above the pole.
 if o.name.startswith(('Umbrella cloth panel','Umbrella rib')):
  o.shape_key_add(name='Basis');fold=o.shape_key_add(name='Folded')
  for i,v in enumerate(o.data.vertices):
   x,y,z=v.co;r=math.hypot(x,y);t=min(1,r/.65);radial=.028*math.sin(t*math.pi)**.6+.006*t
   fold.data[i].co=(x/r*radial if r>1e-7 else 0,y/r*radial if r>1e-7 else 0,.105-t*.54+(z-(.105*(1-t*t)))*.35)
exec(compile((ROOT/'tools/blender/first_person_umbrella_surface.py').read_text(),'umbrella cloth surface','exec'))
# Use a packed, hand-only UV atlas for skin; objects never share the full-body texture budget.
bpy.ops.object.select_all(action='DESELECT')
for o in SKIN_MESHES:o.select_set(True);o.data.uv_layers.new(name='HandUV');o.data.uv_layers.active_index=1;o.data.uv_layers['HandUV'].active_render=True
bpy.context.view_layer.objects.active=SKIN_MESHES[0];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.008);bpy.ops.object.mode_set(mode='OBJECT')
S.render.engine='CYCLES';S.cycles.samples=8;S.cycles.device='CPU';S.render.threads_mode='FIXED';S.render.threads=6
skinmat=M['Skin'];nodes=skinmat.node_tree.nodes;links=skinmat.node_tree.links;bs=nodes.get('Principled BSDF')
skin_source=SOURCE.parent/'skin/mindfront_aksel_skin'
body_uv=nodes.new('ShaderNodeUVMap');body_uv.uv_map='BodyUV'
if skin_source.exists():
 for suffix,slot in [('diffuse','Base Color'),('NRM','Normal'),('SPEC','Roughness')]:
  source=nodes.new('ShaderNodeTexImage');source.image=bpy.data.images.load(str(skin_source/('Aksel_Skin_'+suffix+'.png')),check_existing=True);links.new(body_uv.outputs['UV'],source.inputs['Vector'])
  if suffix!='diffuse':source.image.colorspace_settings.name='Non-Color'
  if suffix=='NRM':
   normal=nodes.new('ShaderNodeNormalMap');normal.uv_map='BodyUV';normal.inputs['Strength'].default_value=.65;links.new(source.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs[0],bs.inputs['Normal'])
  elif suffix=='SPEC':
   remap=nodes.new('ShaderNodeMapRange');remap.inputs['From Min'].default_value=0;remap.inputs['From Max'].default_value=1;remap.inputs['To Min'].default_value=.72;remap.inputs['To Max'].default_value=.33;links.new(source.outputs['Color'],remap.inputs['Value']);links.new(remap.outputs[0],bs.inputs['Roughness'])
  else:links.new(source.outputs['Color'],bs.inputs[slot])
for kind in ['Color','Normal','Roughness']:
 image=bpy.data.images.new('Hand skin '+kind,width=2048,height=2048,alpha=False);image.colorspace_settings.name='sRGB' if kind=='Color' else 'Non-Color'
 target=nodes.new('ShaderNodeTexImage');target.image=image;nodes.active=target
 if kind=='Color':bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=12)
 elif kind=='Normal':bpy.ops.object.bake(type='NORMAL',normal_space='TANGENT',margin=12)
 else:bpy.ops.object.bake(type='ROUGHNESS',margin=12)
 image.filepath_raw=str(OUT/('skin-'+kind.lower()+('.jpg' if kind=='Color' else '.png')));image.file_format='JPEG' if kind=='Color' else 'PNG';image.save()
 if kind=='Color':color_img=image
 elif kind=='Normal':normal_img=image
 else:roughness_img=image
for link in list(bs.inputs['Base Color'].links)+list(bs.inputs['Normal'].links)+list(bs.inputs['Roughness'].links):links.remove(link)
hand_uv=nodes.new('ShaderNodeUVMap');hand_uv.uv_map='HandUV'
for image,slot in [(color_img,'Base Color'),(normal_img,'Normal'),(roughness_img,'Roughness')]:
 tex=nodes.new('ShaderNodeTexImage');tex.image=image;links.new(hand_uv.outputs['UV'],tex.inputs['Vector'])
 if slot=='Normal':
  nm=nodes.new('ShaderNodeNormalMap');nm.uv_map='HandUV';nm.inputs['Strength'].default_value=.75;links.new(tex.outputs['Color'],nm.inputs['Color']);links.new(nm.outputs[0],bs.inputs['Normal'])
 else:links.new(tex.outputs['Color'],bs.inputs[slot])
# Save the editable source and publish a genuine skinned GLB with synchronized NLA clips.
bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'first-person-rig.blend'))
for o in OBJECTS.values():
 for track in o.animation_data.nla_tracks:track.mute=False
bpy.ops.export_scene.gltf(filepath=str(OUT/'first-person.glb'),export_format='GLB',export_yup=True,export_apply=False,export_animations=True,export_animation_mode='NLA_TRACKS',export_skins=True,export_all_influences=False,export_force_sampling=True,export_optimize_animation_keep_anim_object=True,export_anim_slide_to_zero=True,export_lights=False,export_cameras=False)
meta={'version':1,'glb':'/assets/first-person/first-person.glb','source':'MakeHuman v1.3.0 CC0 anatomical forearms and weights; Mindfront Aksel Skin from MakeHuman Community Skins 02 (CC0) rebaked to the hand-only atlas; original props and animation','skin':{'source':'Mindfront Aksel Skin, MakeHuman Community Skins 02, CC0','bakedMaps':['skin-color.jpg','skin-normal.png','skin-roughness.png'],'texCoord':1},'camera':{'fov':.95,'near':.015,'far':4},'clips':CLIPS,'nodes':list(OBJECTS),'boneCount':sum(len(r.data.bones) for r in RIGS.values())}
(OUT/'first-person.json').write_text(json.dumps(meta,indent=2));print('FIRST_PERSON_READY',meta['boneCount'],(OUT/'first-person.glb').stat().st_size,flush=True)
