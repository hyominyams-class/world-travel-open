"""Fit finger FK poses to the actual held cylinder dimensions, with contact clearance.
Outputs authored joint quaternions; does not change mesh topology or skin weights.
"""
import bpy,math,json,random
from pathlib import Path
from mathutils import Vector,Matrix,Euler,Quaternion
ROOT=Path(__file__).resolve().parents[2]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/first-person/first-person-rig.blend'))
def Q(x=0,y=0,z=0):return Euler(tuple(math.radians(v) for v in (x,y,z))).to_quaternion()
def base_pose(rig,side,kind):
 angles={'water':[42,72,45],'umbrella':[60,83,46],'cap':[34,50,20],'runner':[60,83,46]}[kind]
 result={n:Quaternion() for n in rig.data.bones.keys()}
 for n in result:
  if not n.startswith('finger'):continue
  digit=int(n[6]);segment=int(n[8])
  if digit==1:result[n]=Q(-[10,32,22][segment-1],(18 if side=='R' else -18) if segment==1 else 0,(-22 if side=='R' else 22) if segment==1 else 0)
  else:result[n]=Q(-angles[segment-1]*(1+(digit-3)*.05))
 return result
config=[('water','R',(.22,.58,-.27),(.172,.635,-.365),.036,.265),('umbrella','R',(.249,.60,-.285),(.22,.64,-.315),.018,.114),('cap','L',(.128,.593,-.12),(.172,.635,-.10),.0225,.020),('runner','L',(.177,.60,-.135),(.22,.64,-.115),.012,.045)]
out={};report={}
for kind,side,hpos,opos,radius,height in config:
 rig=bpy.data.objects['HandRig_'+side];bones=rig.data.bones
 rest={n:b.matrix_local.copy() for n,b in bones.items()};parent={n:b.parent.name if b.parent else None for n,b in bones.items()}
 local={n:rest[parent[n]].inverted()@rest[n] if parent[n] else rest[n] for n in rest}
 rotation=Q(0,90,90) if side=='R' else Q(0,-90,-90)
 if kind=='umbrella':rotation=Q(25,0,0)@rotation
 transform=Matrix.Translation(Vector(hpos))@rotation.to_matrix().to_4x4();origin=Vector(opos)
 pose=base_pose(rig,side,kind)
 def geometry(pose,digit):
  matrices={}
  def matrix(n):
   if n not in matrices:matrices[n]=(matrix(parent[n]) if parent[n] else Matrix.Identity(4))@local[n]@pose[n].to_matrix().to_4x4()
   return matrices[n]
  nodes=[f'finger{digit}-{i}.{side}' for i in [1,2,3]]
  points=[transform@matrix(n).translation-origin for n in nodes]
  n=nodes[-1];points.append(transform@(matrix(n)@Vector((0,bones[n].length,0)))-origin)
  return points
 baseline={d:geometry(pose,d)[-1] for d in range(1,6)}
 stats={}
 for digit in range(1,6):
  if kind=='cap' and digit>2:continue
  start=baseline[digit];target_z=start.z
  if kind=='cap':target_z=max(.002,min(.015,target_z))
  if kind=='runner':target_z=max(-.065,min(.015,target_z))
  if kind=='umbrella':target_z=max(.015,min(.096,target_z))
  sign=1 if side=='R' else -1
  desired=Vector(((-.017 if digit<5 else -.004)*sign,radius+.004,target_z))
  desired_xy=Vector((desired.x,desired.y,0)).normalized()*(radius+.005)
  desired.x=desired_xy.x;desired.y=desired_xy.y
  if digit==1:
   old=Vector((start.x,start.y,0)).normalized()*(radius+.005);desired.x=old.x;desired.y=old.y
   values=[10.,32.,22.,18*sign,-22*sign];bounds=[(-30,65),(0,90),(0,80),(-65,65),(-70,70)]
  else:
   base={'water':[42,72,45],'umbrella':[60,83,46],'cap':[34,50,20],'runner':[60,83,46]}[kind]
   values=[a*(1+(digit-3)*.05) for a in base]+[0.];bounds=[(0,85),(5,105),(0,80),(-16,16)]
  initial=values[:]
  def candidate(params):
   trial=pose.copy()
   for j in range(3):trial[f'finger{digit}-{j+1}.{side}']=Q(-params[j],params[3] if digit==1 and j==0 else 0,params[4] if digit==1 and j==0 else params[3] if digit!=1 and j==0 else 0)
   return trial
  def cost(params):
   points=geometry(candidate(params),digit);tip=points[-1];error=(tip-desired).length_squared*10
   for a,b in zip(points,points[1:]):
    for k in range(5):
     p=a.lerp(b,k/4)
     if -.08<p.z<height+.015:
      inside=max(0,radius+.0025-math.hypot(p.x,p.y));error+=inside*inside*35
   error+=sum((a-b)**2 for a,b in zip(params,initial))*0.000000015
   return error
  score=cost(values)
  for step in [16,8,4,2,1,.4]:
   for _ in range(15):
    changed=False
    for i in range(len(values)):
     for direction in [-1,1]:
      trial=values[:];trial[i]=max(bounds[i][0],min(bounds[i][1],trial[i]+step*direction));value=cost(trial)
      if value<score:values=trial;score=value;changed=True
    if not changed:break
  pose=candidate(values);end=geometry(pose,digit)[-1]
  stats[str(digit)]={'beforeRadius':round(math.hypot(start.x,start.y),5),'afterRadius':round(math.hypot(end.x,end.y),5),'targetRadius':radius+.005,'tip':[round(v,5) for v in end],'angles':[round(v,2) for v in values]}
 out[kind+'.'+side]={n:list(q) for n,q in pose.items()};report[kind+'.'+side]=stats
(ROOT/'assets-src/first-person/grip-poses.json').write_text(json.dumps(out,indent=2));(ROOT/'reports/FIRST_PERSON_GRIP_FIT.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
