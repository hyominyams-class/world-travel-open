import bpy,json,struct
from mathutils import Vector,Matrix,Quaternion
from pathlib import Path
base=Path('.').resolve();raw=(base/'public/assets/characters/player-cardigan-hair-v2.glb').read_bytes();g=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]]);nodes=g['nodes'];parent={c:i for i,n in enumerate(nodes) for c in n.get('children',[])}
def local(n):
 q=n.get('rotation',[0,0,0,1]);return Matrix.LocRotScale(Vector(n.get('translation',[0,0,0])),Quaternion((q[3],*q[:3])),Vector(n.get('scale',[1,1,1])))
def world(i):return (world(parent[i]) if i in parent else Matrix.Identity(4))@local(nodes[i])
a=bpy.data.objects['target_character'];s=bpy.context.scene;s.frame_set(64);bpy.context.view_layer.update();m=bpy.data.objects['char1'];ev=m.evaluated_get(bpy.context.evaluated_depsgraph_get());me=ev.to_mesh();C=Matrix(((1,0,0,0),(0,0,1,0),(0,-1,0,0),(0,0,0,1)));A=C@a.matrix_world
out={}
for side in ['Left','Right']:
 n='mixamorig:'+side+'Hand';idx=m.vertex_groups[n].index;ids=[v.index for v in m.data.vertices if any(w.group==idx and w.weight>.65 for w in v.groups)]
 center=C@(sum((ev.matrix_world@me.vertices[i].co for i in ids),Vector())/len(ids));p=a.pose.bones[n];pose=A@p.matrix@p.bone.matrix_local.inverted()@A.inverted()@world(next(i for i,x in enumerate(nodes) if x.get('name')==n))
 out[side]=list(pose.inverted()@center)
ev.to_mesh_clear();(base/'src/life/animations/contactRig.generated.json').write_text(json.dumps(out)+'\n');s.frame_set(1);print(out)
