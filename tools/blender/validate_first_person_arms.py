"""Check connected joint endpoints, positive transforms and wrist contacts across authored poses."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector,Matrix,Quaternion
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/first-person'
bpy.ops.wm.open_mainfile(filepath=str(SRC/'first-person-rig.blend'))
names=['HandRig_R','HandRig_L','WaterBottle','WaterCap','HeldBook','HeldCamera','HeldUmbrella','UmbrellaRunner','UmbrellaCanopy']
OBJECTS={n:bpy.data.objects[n] for n in names};RIGS={s:OBJECTS['HandRig_'+s] for s in ['R','L']}
exec(compile((ROOT/'tools/blender/first_person_armature.py').read_text(),'arm solve','exec'))
connect_arm_chains(RIGS)
source=(ROOT/'tools/blender/build_first_person.py').read_text();section=source[source.index('# Rigged pose presets.'):source.index('# Apply surface modifiers')]
exec(compile(section[:section.index('CLIPS={}')],'pose helpers','exec'))
report={};failures=[]
def add_clip(name,frames):
 max_error=0;max_bend=0;worst=None;min_det=1;max_scale_error=0
 for frame,d,g in frames:
  for side,rig in RIGS.items():
   p,q,_=d[rig.name];solved=solve_arm(rig,side,p,q)
   matrices={}
   def matrix(n):
    rest=rig.data.bones[n];parent=rest.parent
    if n not in matrices:matrices[n]=(matrix(parent.name)@parent.matrix_local.inverted() if parent else Matrix.Identity(4))@rest.matrix_local@rig.pose.bones[n].matrix_basis
    return matrices[n]
   chain=['upperarm.','lowerarm01.','lowerarm02.','wrist.']
   for a,b in zip(chain,chain[1:]):
    bone=rig.data.bones[a+side];end=matrix(a+side)@Vector((0,bone.length,0));start=matrix(b+side).translation;max_error=max(max_error,(start-end).length)
   max_error=max(max_error,matrix('wrist.'+side).translation.length)
   for prefix in chain:
    pose=matrix(prefix+side);min_det=min(min_det,pose.to_3x3().determinant());max_scale_error=max(max_scale_error,max(abs(v-1) for v in pose.to_scale()))
   fore=(Vector(solved['wrist'])-Vector(solved['elbow'])).normalized();rest=rig.data.bones['lowerarm01.'+side];neutral=q@(rest.tail_local-rest.head_local).normalized()
   bend=math.degrees(fore.angle(neutral))
   if bend>max_bend:max_bend=bend;worst={'frame':frame,'side':side,'forearm':list(fore),'neutral':list(neutral)}
 if max_error>.00001 or min_det<.9999 or max_scale_error>.0001 or max_bend>70:failures.append(name)
 report[name]={'sampledPoses':len(frames)*2,'maxJointGapMeters':max_error,'minimumDeterminant':min_det,'maximumScaleError':max_scale_error,'maxWristSwingDegrees':max_bend,'worstWrist':worst}
body=section[section.index('for kind in ['):section.index('# Rebuild all named tracks')]
exec(compile(body,'sample authored poses','exec'))
result={'checks':['parent endpoints connected','wrist stays on authored prop target','no reflection/negative scale','unit bone lengths','wrist swing below 70 degrees across authored poses'],'clips':report,'failures':failures}
(ROOT/'reports/FIRST_PERSON_ARM_VALIDATION.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result),flush=True)
if failures:raise RuntimeError('Connected arm validation failed: '+','.join(failures))
