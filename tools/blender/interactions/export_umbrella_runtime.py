import bpy,json,struct,hashlib,math
from mathutils import Matrix,Vector,Quaternion
from pathlib import Path
base=Path('.').resolve();src=base/'public/assets/characters/player-cardigan-hair-v2.glb';raw=src.read_bytes();length=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+length]);nodes=g['nodes'];parents={c:i for i,n in enumerate(nodes) for c in n.get('children',[])}
def local(n):
 if 'matrix'in n:return Matrix([n['matrix'][i::4] for i in range(4)])
 q=n.get('rotation',[0,0,0,1]);return Matrix.LocRotScale(Vector(n.get('translation',[0,0,0])),Quaternion((q[3],*q[:3])),Vector(n.get('scale',[1,1,1])))
world={}
def W(i):
 if i not in world:world[i]=(W(parents[i]) if i in parents else Matrix.Identity(4))@local(nodes[i])
 return world[i]
for i in range(len(nodes)):W(i)
names={n.get('name'):i for i,n in enumerate(nodes)}
a=bpy.data.objects['target_character'];s=bpy.context.scene
C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)))
A=C@a.matrix_world
bone_names=['mixamorig:'+side+part for side in ['Right','Left'] for part in ['Arm','ForeArm','Hand']]
tracks={n.replace('mixamorig:',''):[] for n in bone_names};prev={};prop=[];maxpos=0
for f in range(1,121):
 s.frame_set(f);bpy.context.view_layer.update();posed={}
 for n in bone_names:
  pb=a.pose.bones[n];delta=A@pb.matrix@pb.bone.matrix_local.inverted()@A.inverted();posed[n]=delta@W(names[n])
 for n in bone_names:
  i=names[n];pn=nodes[parents[i]].get('name');parent=posed.get(pn,W(parents[i]));L=parent.inverted()@posed[n];pos,q,sc=L.decompose();restpos=local(nodes[i]).translation;maxpos=max(maxpos,(pos-restpos).length)
  if n in prev and q.dot(prev[n])<0:q.negate()
  prev[n]=q.copy();tracks[n.replace('mixamorig:','')].append([round(v,8) for v in (q.x,q.y,q.z,q.w)])
 prop.append([round(bpy.data.objects['Umbrella canopy'].data.shape_keys.key_blocks['Open'].value,6),round(bpy.data.objects['Sliding runner'].location.z-1.235,6)])
 if f==1:
  origin=C@Vector((-.04,-.30,1.235));attach=posed['mixamorig:RightHand'].inverted()@Matrix.Translation(origin);p,q,sc=attach.decompose();attachment={'position':list(p),'rotation':[q.x,q.y,q.z,q.w],'scale':list(sc)}
# Authored surface in the grip coordinate system; use its base topology without Solidify.
can=bpy.data.objects['Umbrella canopy'];keys=can.data.shape_keys;coords=[]
for k in ['Closed','Open']:
 coords.append([round(v,7) for vert in keys.key_blocks[k].data for v in (C@(can.matrix_world@vert.co)-origin)])
indices=[]
for p in can.data.polygons:
 for i in range(1,len(p.vertices)-1):indices.extend([p.vertices[0],p.vertices[i],p.vertices[i+1]])
# Reflected basis is a proper rotation; winding is retained.
data={'version':1,'fps':30,'duration':4,'sourceSha256':hashlib.sha256(raw).hexdigest(),'source':'umbrella-open-prototype-v2.blend','tracks':tracks,'prop':prop,'attachment':attachment,'canopy':{'closed':coords[0],'open':coords[1],'indices':indices}}
target=base/'src/life/animations/umbrellaOpen.generated.json';target.parent.mkdir(exist_ok=True);target.write_text(json.dumps(data,separators=(',',':'))+'\n')
print(json.dumps({'file':str(target),'bytes':target.stat().st_size,'max_local_translation_error':maxpos,'attachment':attachment}))
s.frame_set(1)
