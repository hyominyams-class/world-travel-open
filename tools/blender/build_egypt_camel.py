"""Normalize the recorded Meshy camel; author a deterministic quadruped rig and saddle."""
import bpy,json,math
from pathlib import Path
from mathutils import Vector,Matrix
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/egypt/models';SRC=ROOT/'assets-src/blender/egypt';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets-src/meshy/egypt-v1/camel/model.glb'))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];body=meshes[0]
points=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
lo=Vector(tuple(min(v[i]for v in points)for i in range(3)));hi=Vector(tuple(max(v[i]for v in points)for i in range(3)))
scale=2.6/(hi.z-lo.z);centre=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
turn=Matrix.Rotation(math.pi,4,'Z')
for obj in meshes:
 matrix=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=Matrix.Identity(4)
 for v in obj.data.vertices:v.co=(turn@(matrix@v.co-centre))*scale
 obj.name='EG Camel body'
 for material in obj.data.materials:
  if material and material.use_nodes:
   shader=next((n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
   if shader:
    shader.inputs['Metallic'].default_value=0;shader.inputs['Roughness'].default_value=.88
    shader.inputs['Base Color'].default_value=(.72,.52,.31,1)
verts=[v.co.copy()for v in body.data.vertices]
minimum=Vector(tuple(min(v[i]for v in verts)for i in range(3)));maximum=Vector(tuple(max(v[i]for v in verts)for i in range(3)))

def kmeans(points,centres,iterations=25):
 for _ in range(iterations):
  groups=[[]for _ in centres]
  for p in points:groups[min(range(len(centres)),key=lambda i:(p-centres[i]).length_squared)].append(p)
  next_centres=[sum(group,Vector())/len(group)if group else centres[i]for i,group in enumerate(groups)]
  if max((a-b).length for a,b in zip(centres,next_centres))<.0001:break
  centres=next_centres
 return centres
low=[Vector((v.x,v.y,0))for v in verts if v.z<.22]
centres=kmeans(low,[Vector((x,y,0))for x in [minimum.x*.7,maximum.x*.7]for y in [minimum.y*.55,maximum.y*.4]])
front=sorted(sorted(centres,key=lambda p:p.y,reverse=True)[:2],key=lambda p:p.x)
hind=sorted(sorted(centres,key=lambda p:p.y)[:2],key=lambda p:p.x)
feet={'Fore.L':front[0],'Fore.R':front[1],'Hind.L':hind[0],'Hind.R':hind[1]}
def column(foot,z,band=.12):
 pool=[v for v in verts if abs(v.z-z)<band]
 selected=sorted(pool,key=lambda v:(v.x-foot.x)**2+(v.y-foot.y)**2)[:90]
 mean=sum(selected,Vector())/max(1,len(selected));return Vector((mean.x,mean.y,z))
legs={}
for name,p in feet.items():
 hip=column(p,1.58,.16);knee=column(p,.86,.1);ankle=column(p,.18,.06);ankle.z=.16
 legs[name]=(hip,knee,ankle)
rig_data=bpy.data.armatures.new('EG Camel skeleton');rig=bpy.data.objects.new('EG Camel rig',rig_data);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,a,b,parent=None):
 result=rig.data.edit_bones.new(name);result.head=a;result.tail=b
 if parent:result.parent=rig.data.edit_bones[parent]
 return result
bone('Root',(0,0,0),(0,.1,0));bone('Body',(0,-.7,1.65),(0,.7,1.75),'Root')
bone('NeckBase',(0,.70,1.75),(0,1.13,1.85),'Body');bone('NeckMid',(0,1.13,1.85),(0,1.55,2.12),'NeckBase');bone('Head',(0,1.55,2.12),(0,1.90,2.16),'NeckMid')
bone('Tail',(0,-1.25,1.65),(0,-1.57,.9),'Body')
for name,(hip,knee,ankle)in legs.items():
 bone(name+'.Upper',hip,knee,'Body');bone(name+'.Lower',knee,ankle,name+'.Upper');bone(name+'.Foot',ankle,ankle+Vector((0,.20,-.10)),name+'.Lower')
bpy.ops.object.mode_set(mode='OBJECT')

def distance_segment(p,a,b):
 d=b-a;t=max(0,min(1,(p-a).dot(d)/max(.0001,d.length_squared)));return (p-(a+d*t)).length
groups={b.name:body.vertex_groups.new(name=b.name)for b in rig.data.bones}
for vertex in body.data.vertices:
 p=vertex.co;leg=min(legs,key=lambda n:sum((p[i]-legs[n][2][i])**2 for i in (0,1)))
 hip,knee,ankle=legs[leg]
 if p.z<1.55 and sum((p[i]-hip[i])**2 for i in (0,1))<.20:
  segments=[(leg+'.Upper',hip,knee),(leg+'.Lower',knee,ankle),(leg+'.Foot',ankle,ankle+Vector((0,.20,-.10)))]
  close=sorted([(n,distance_segment(p,a,b))for n,a,b in segments],key=lambda pair:pair[1])[:2]
  values=[1/max(.035,d)**4 for n,d in close];total=sum(values)
  body_weight=max(0,min(.7,(p.z-1.30)/.25))
  for (name,d),weight in zip(close,values):groups[name].add([vertex.index],weight/total*(1-body_weight),'REPLACE')
  if body_weight:groups['Body'].add([vertex.index],body_weight,'REPLACE')
 elif p.y>1.0 and p.z>1.15:
  neck=[('NeckBase',Vector((0,.7,1.75)),Vector((0,1.13,1.85))),('NeckMid',Vector((0,1.13,1.85)),Vector((0,1.55,2.12))),('Head',Vector((0,1.55,2.12)),Vector((0,1.9,2.16)))]
  close=sorted([(n,distance_segment(p,a,b))for n,a,b in neck],key=lambda pair:pair[1])[:2];weights=[1/max(.04,d)**3 for n,d in close];total=sum(weights)
  for (name,d),w in zip(close,weights):groups[name].add([vertex.index],w/total,'REPLACE')
 elif p.y<-1.37 and p.z<1.7:groups['Tail'].add([vertex.index],1,'REPLACE')
 else:groups['Body'].add([vertex.index],1,'REPLACE')
body.parent=rig;modifier=body.modifiers.new('Camel skin','ARMATURE');modifier.object=rig

goals={};constraints=[]
for name,(hip,knee,ankle)in legs.items():
 target=bpy.data.objects.new(name+' goal',None);bpy.context.collection.objects.link(target);target.location=ankle;goals[name]=target
 pole=bpy.data.objects.new(name+' pole',None);bpy.context.collection.objects.link(pole);pole.location=knee+Vector((0,2 if name.startswith('Fore')else -2,0))
 constraint=rig.pose.bones[name+'.Lower'].constraints.new('IK');constraint.target=target;constraint.pole_target=pole;constraint.chain_count=2;constraint.use_stretch=False;constraints.append(constraint)
 for p in [rig.pose.bones[name+'.Upper'],rig.pose.bones[name+'.Lower']]:p.rotation_mode='QUATERNION'
 # Calibrate the pole around the actual rest knee, rather than assuming a bone roll.
 for other in constraints:other.mute=True
 constraint.mute=False;best=(1e9,0)
 for sample in range(181):
  angle=-math.pi+math.tau*sample/180;constraint.pole_angle=angle;bpy.context.view_layer.update()
  error=(rig.pose.bones[name+'.Lower'].head-knee).length
  if error<best[0]:best=(error,angle)
 constraint.pole_angle=best[1];constraint.mute=True

seat_y=-.25
surface=[v.z for v in verts if abs(v.x)<.18 and abs(v.y-seat_y)<.18];seat_z=max(surface)+.11
def parent_body(obj):
 bpy.context.view_layer.update();world=obj.matrix_world.copy();obj.parent=rig;obj.parent_type='BONE';obj.parent_bone='Body';bpy.context.view_layer.update();obj.matrix_world=world;bpy.context.view_layer.update()
def material(name,color,roughness=.8):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=roughness;return m
leather=material('EG saddle leather',(.24,.105,.045));fabric=material('EG saddle woven cushion',(.62,.28,.13));wood=material('EG saddle dark frame',(.19,.11,.055));metal=material('EG stirrup metal',(.25,.24,.21),.36)
def sphere(name,pos,scale,mat):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=pos);o=bpy.context.object;o.name=name;o.scale=scale;o.data.materials.append(mat);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);parent_body(o);return o
def cube(name,pos,size,mat):
 bpy.ops.mesh.primitive_cube_add(size=1,location=pos);o=bpy.context.object;o.name=name;o.dimensions=size;o.data.materials.append(mat);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);parent_body(o);return o
def rounded_cube(name,pos,size,mat,radius):
 o=cube(name,pos,size,mat);mod=o.modifiers.new('Rounded saddle edges','BEVEL');mod.width=radius;mod.segments=3;bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=mod.name);return o
# The blanket drapes over the hump instead of floating as a flat disc.
profile=[(-.64,-.55),(-.51,-.23),(-.36,-.10),(0,-.09),(.36,-.10),(.51,-.23),(.64,-.55)]
coords=[(x,seat_y+y,seat_z+z)for y in [-.54,.54]for x,z in profile];faces=[(i,i+1,i+8,i+7)for i in range(6)]
mesh=bpy.data.meshes.new('Saddle drape');mesh.from_pydata(coords,[],faces);mesh.update();blanket=bpy.data.objects.new('EG saddle woven blanket',mesh);bpy.context.collection.objects.link(blanket);blanket.data.materials.append(fabric)
solid=blanket.modifiers.new('Woven thickness','SOLIDIFY');solid.thickness=.014;parent_body(blanket)
rounded_cube('EG saddle seat cushion',(0,seat_y,seat_z-.035),(.64,.61,.10),leather,.045)
for y in [-.36,.36]:
 for x in [-.30,.30]:rounded_cube('EG saddle frame upright',(x,seat_y+y,seat_z+.03),(.05,.05,.23),wood,.012)
 rounded_cube('EG saddle frame handle',(0,seat_y+y,seat_z+.13),(.65,.065,.065),wood,.025)
for side in [-1,1]:
 cube('EG saddle side strap'+str(side),(side*.43,seat_y,seat_z-.32),(.035,.07,.52),leather)
 cube('EG saddle foot support'+str(side),(side*.53,seat_y+.15,seat_z-.55),(.16,.23,.035),metal)
anchors={'SaddleSeat':(0,seat_y,seat_z),'ReinGripLeft':(-.17,seat_y+.37,seat_z+.26),'ReinGripRight':(.17,seat_y+.37,seat_z+.26),'FootrestLeft':(-.53,seat_y+.15,seat_z-.55),'FootrestRight':(.53,seat_y+.15,seat_z-.55)}
rope=material('EG camel bridle rope',(.16,.105,.055))
def rope_curve(name,points,closed=False):
 data=bpy.data.curves.new(name,'CURVE');data.dimensions='3D';data.bevel_depth=.014;data.bevel_resolution=2;spline=data.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
 for p,co in zip(spline.bezier_points,points):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 spline.use_cyclic_u=closed;obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj);obj.data.materials.append(rope);parent_body(obj);return obj
rope_curve('EG camel muzzle halter',[(-.13,1.88,2.17),(0,2.0,2.19),(.13,1.88,2.17),(0,1.82,2.04)],True)
for side in [-1,1]:rope_curve('EG camel rein '+str(side),[(side*.13,1.86,2.15),(side*.21,1.28,1.96),(side*.23,.70,2.22),(side*.17,seat_y+.37,seat_z+.26)])
for name,pos in anchors.items():
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=pos;parent_body(o);o['role']='camel-contact-anchor'

scene=bpy.context.scene;scene.render.fps=30;rig.animation_data_create()
animations=[]
for name,count in [('Idle',60),('Walk',30),('KneelDown',45),('StandUp',45)]:
 for track in rig.animation_data.nla_tracks:track.mute=True
 rig.animation_data.action=None;action=bpy.data.actions.new(name);rig.animation_data.action=action
 for frame in range(1,count+1):
  scene.frame_set(frame)
  for p in rig.pose.bones:p.rotation_mode='QUATERNION';p.location=(0,0,0);p.rotation_quaternion=(1,0,0,0);p.scale=(1,1,1)
  t=(frame-1)/max(1,count-1);kneel=t*t*(3-2*t)if name=='KneelDown'else (1-t)*(1-t)*(1+2*t)if name=='StandUp'else 0
  rig.pose.bones['Body'].location.z=-.78*kneel
  if name=='Idle':rig.pose.bones['NeckMid'].rotation_quaternion=Vector((1,0,0)).rotation_difference(Vector((1,0,.003*math.sin(t*math.tau))))
  if name=='Walk':rig.pose.bones['Body'].location.z=-.07+.018*math.sin(t*math.tau*2)
  for leg,(hip,knee,ankle)in legs.items():
   phase=(t+(0 if leg.endswith('.L')else .5))%1
   if name=='Walk':
    if phase<.62:y=.32-.64*phase/.62;z=0
    else:s=(phase-.62)/.38;y=-.32+.64*s;z=.12*math.sin(math.pi*s)
   else:y=kneel*(.34 if leg.startswith('Fore')else -.32);z=0
   goals[leg].location=ankle+Vector((0,y,z))
  for c in constraints:c.mute=name=='Idle'
  bpy.context.view_layer.update()
  visual={p.name:p.matrix.copy()for p in rig.pose.bones}
  for c in constraints:c.mute=True
  for p in rig.pose.bones:p.matrix=visual[p.name];p.keyframe_insert('location',frame=frame);p.keyframe_insert('rotation_quaternion',frame=frame);p.keyframe_insert('scale',frame=frame)
 rig.animation_data.action=None;track=rig.animation_data.nla_tracks.new();track.name=name;strip=track.strips.new(name,1,action);strip.name=name;animations.append(name)
for target in list(goals.values())+[o for o in bpy.context.scene.objects if o.name.endswith(' pole')]:bpy.data.objects.remove(target,do_unlink=True)
for p in rig.pose.bones:
 for c in list(p.constraints):p.constraints.remove(c)
rig.animation_data.action=None
for track in rig.animation_data.nla_tracks:track.mute=track.name!='Idle'
scene.frame_set(1);bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'camel-rigged-v1.blend'))
for track in rig.animation_data.nla_tracks:track.mute=False
bpy.ops.export_scene.gltf(filepath=str(OUT/'camel-v1.glb'),export_format='GLB',export_yup=True,export_skins=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_extras=True,export_lights=False,export_cameras=False,export_tangents=True)
def gltf(p):return [p[0],p[2],-p[1]]
report={'version':1,'source':'Meshy recorded task','meshVertices':len(body.data.vertices),'heightM':2.6,'forward':'-Z','animations':animations,'feet':{n:gltf(p)for n,p in feet.items()},'anchors':{n:gltf(p)for n,p in anchors.items()},'contacts':{'seatHeight':seat_z},'bones':[b.name for b in rig.data.bones]}
(ROOT/'reports/EGYPT_CAMEL_RIG.json').write_text(json.dumps(report,indent=2)+'\n');print('EGYPT_CAMEL_RIG',json.dumps(report),flush=True)
