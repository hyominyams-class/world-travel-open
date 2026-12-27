"""Connected arm chains and deterministic elbow poles for authored first-person grips.
The wrist target remains on the prop; the elbow solves the two-link arm on a fixed side.
"""
import bpy, math
from mathutils import Vector, Matrix, Quaternion

def connect_arm_chains(rigs):
 for side,rig in rigs.items():
  bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='EDIT')
  bones=rig.data.edit_bones;fore=bones['lowerarm01.'+side];distal=bones['lowerarm02.'+side]
  direction=(distal.tail-fore.head).normalized()
  upper=bones.get('upperarm.'+side) or bones.new('upperarm.'+side)
  upper.tail=fore.head;upper.head=fore.head-direction*.34;upper.align_roll(fore.z_axis)
  fore.parent=upper;fore.use_connect=True;distal.parent=fore;distal.use_connect=True
  wrist=bones['wrist.'+side];wrist.parent=distal;wrist.use_connect=True
  bpy.ops.object.mode_set(mode='OBJECT');rig.select_set(False)
  for bone in rig.pose.bones:bone.rotation_mode='QUATERNION';bone.matrix_basis=Matrix.Identity(4)

def aim_matrix(rest,position,direction,hand_rotation):
 rest_rotation=rest.matrix_local.to_quaternion()
 swing=(hand_rotation@(rest.tail_local-rest.head_local).normalized()).rotation_difference(direction.normalized())
 orientation=(swing@hand_rotation@rest_rotation).normalized()
 return Matrix.Translation(position)@orientation.to_matrix().to_4x4()

def solve_arm(rig,side,wrist_position,hand_rotation):
 bones=rig.data.bones;upper=bones['upperarm.'+side];fore=bones['lowerarm01.'+side];distal=bones['lowerarm02.'+side];wrist=bones['wrist.'+side]
 sign=1 if side=='R' else -1
 shoulder=Vector((sign*.20,.025,-.27));target=wrist_position
 l1=upper.length;l2=(distal.tail_local-fore.head_local).length
 direction=target-shoulder;distance=direction.length;direction.normalize()
 # Modest shoulder translation accommodates first-person prop framing without stretching bones.
 maximum=l1+l2-.009
 if distance>maximum:shoulder+=direction*(distance-maximum);distance=maximum
 distance=max(abs(l1-l2)+.005,distance)
 pole=Vector((sign*.85,-.20,-1.0));pole-=direction*pole.dot(direction)
 if pole.length<.01:pole=Vector((sign,0,0))-direction*(sign*direction.x)
 pole.normalize()
 along=(l1*l1-l2*l2+distance*distance)/(2*distance)
 height=math.sqrt(max(0,l1*l1-along*along))
 center=shoulder+direction*along
 # Let forearm pronation guide the elbow within the same outward bend hemisphere.
 # A bounded pole angle prevents the IK solution changing sides near a straight arm.
 neutral=hand_rotation@(distal.tail_local-fore.head_local).normalized()
 preferred=(target-neutral*l2)-center;preferred-=direction*preferred.dot(direction)
 tangent=direction.cross(pole).normalized()
 angle=math.atan2(preferred.dot(tangent),preferred.dot(pole)) if preferred.length>.00001 else 0
 angle=max(-math.radians(70),min(math.radians(70),angle))
 pole=pole*math.cos(angle)+tangent*math.sin(angle)
 elbow=center+pole*height
 forward=(target-elbow).normalized()
 inv=hand_rotation.inverted()
 local_shoulder=inv@(shoulder-target);local_elbow=inv@(elbow-target)
 # Desired transforms are in armature space; derive each local basis from its connected parent.
 desired={
  upper.name:aim_matrix(upper,local_shoulder,inv@(elbow-shoulder),Quaternion()),
  fore.name:aim_matrix(fore,local_elbow,inv@forward,Quaternion()),
  distal.name:aim_matrix(distal,local_elbow+inv@forward*fore.length,inv@forward,Quaternion()),
  wrist.name:wrist.matrix_local.copy(),
 }
 for name in [upper.name,fore.name,distal.name,wrist.name]:
  rest=bones[name];parent=rest.parent
  basis=rest.matrix_local.inverted()@desired[name] if parent is None else rest.matrix_local.inverted()@parent.matrix_local@desired[parent.name].inverted()@desired[name]
  rig.pose.bones[name].matrix_basis=basis
 return {'shoulder':list(shoulder),'elbow':list(elbow),'wrist':list(target),'upperLength':l1,'forearmLength':l2,'poleHeight':height}
