"""Editable first-person sleeve/glove geometry. Run inside the existing rig export.
Keeps the anatomical hand and skin atlas; garment weights bridge wrist and forearm.
"""
import bpy, math, bmesh
from mathutils import Vector

def garment_material(name, color, roughness):
 m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=roughness
 return m

cotton=garment_material('Cotton',(.075,.11,.12),.91)
cuff=garment_material('Cuff',(.045,.063,.066),.88)
glove=garment_material('WinterGlove',(.055,.067,.074),.94)
for side in ['R','L']:
 rig=bpy.data.objects['HandRig_'+side]
 for ob in list(bpy.data.objects):
  if ob.name in ['Cotton sleeve '+side,'Bound cotton cuff '+side,'Winter glove '+side,'Cotton sleeve strap '+side,'Cotton sleeve seam '+side]:bpy.data.objects.remove(ob,do_unlink=True)
 # A continuous tube reaches below the lens. Shared wrist weights prevent a detached cuff.
 axis=rig.data.bones['lowerarm01.'+side].head_local.normalized()
 u=axis.cross(Vector((0,1,0))).normalized();v=axis.cross(u).normalized()
 profile=[(.025,.030),(.028,.035),(.034,.0355),(.059,.036),(.067,.038),(.079,.043),(.10,.039),(.16,.046),(.22,.051),(.29,.055),(.43,.060),(.58,.062)]
 distances=sorted(set([d for d,_ in profile]+[.08+i*.0125 for i in range(41)]))
 def radius_at(distance):
  for (a,x),(b,y) in zip(profile,profile[1:]):
   if distance<=b:return x+(y-x)*max(0,(distance-a)/(b-a))
  return profile[-1][1]
 rings=[(d,radius_at(d)) for d in distances]
 vertices=[];faces=[];segments=40
 for j,(distance,radius) in enumerate(rings):
  for i in range(segments):
   a=i*math.tau/segments
   # Broad diagonal folds collect behind the cuff; keep knuckles and wrist silhouette smooth.
   envelope=math.sin(min(1,max(0,(distance-.067)/.055))*math.pi/2)
   fold=1+envelope*(.065*math.sin(distance*105+a*2.2)+.025*math.sin(a*7+distance*48))
   vertices.append(axis*distance+(u*math.cos(a)+v*math.sin(a))*radius*fold)
 for j in range(len(rings)-1):
  for i in range(segments):faces.append((j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i))
 data=bpy.data.meshes.new('Continuous sleeve '+side);data.from_pydata(vertices,[],faces);data.update()
 ob=bpy.data.objects.new('Cotton sleeve '+side,data);bpy.context.scene.collection.objects.link(ob);ob.parent=rig
 data.materials.append(cotton);data.materials.append(cuff)
 for poly in data.polygons:poly.use_smooth=True;poly.material_index=1 if rings[poly.index//segments][0]<.064 else 0
 uv=data.uv_layers.new(name='GarmentUV')
 for p in data.polygons:
  for li in p.loop_indices:
   n=data.loops[li].vertex_index;uu=n%segments/segments
   if p.index%segments==segments-1 and n%segments==0:uu=1
   uv.data[li].uv=(uu,(rings[n//segments][0]-.025)/.555)
 wrist=ob.vertex_groups.new(name='wrist.'+side);arm=ob.vertex_groups.new(name='lowerarm01.'+side);upper=ob.vertex_groups.new(name='upperarm.'+side)
 for j,(distance,_) in enumerate(rings):
  blend=max(0,min(1,(distance-.035)/.08));blend=blend*blend*(3-2*blend)
  ids=list(range(j*segments,(j+1)*segments))
  elbow=(rig.data.bones['lowerarm01.'+side].head_local).length
  upper_blend=max(0,min(1,(distance-(elbow-.035))/.07));upper_blend=upper_blend*upper_blend*(3-2*upper_blend)
  wrist.add(ids,1-blend,'REPLACE');arm.add(ids,blend*(1-upper_blend),'REPLACE');upper.add(ids,upper_blend,'REPLACE')
 mod=ob.modifiers.new('Sleeve skinning','ARMATURE');mod.object=rig
 # A raised longitudinal seam follows the same joint weights as the shell.
 seam=ob.copy();seam.data=ob.data.copy();seam.name='Cotton sleeve seam '+side;bpy.context.scene.collection.objects.link(seam)
 bm=bmesh.new();bm.from_mesh(seam.data)
 def keep_seam(vert):
  distance=vert.co.dot(axis);radial=vert.co-axis*distance;angle=math.atan2(radial.dot(v),radial.dot(u))%math.tau
  return .073<distance<.53 and 2.79<angle<3.00
 bmesh.ops.delete(bm,geom=[vert for vert in bm.verts if not keep_seam(vert)],context='VERTS')
 for vert in bm.verts:
  radial=vert.co-axis*vert.co.dot(axis);vert.co+=radial.normalized()*.0008
 bm.to_mesh(seam.data);bm.free()
 for polygon in seam.data.polygons:polygon.material_index=0
 # Slightly raised overlapping cuff strap, matching the target jacket's adjustable closure.
 band=ob.copy();band.data=ob.data.copy();band.name='Cotton sleeve strap '+side;bpy.context.scene.collection.objects.link(band)
 bm=bmesh.new();bm.from_mesh(band.data)
 bmesh.ops.delete(bm,geom=[vert for vert in bm.verts if not .034<vert.co.dot(axis)<.061 or vert.co.dot(u)<-.010],context='VERTS')
 for vert in bm.verts:
  radial=vert.co-axis*vert.co.dot(axis);vert.co+=radial.normalized()*.0018
 bm.to_mesh(band.data);bm.free()
 for polygon in band.data.polygons:polygon.material_index=1
 # Only the visible hand and wrist need skin geometry; the elbow stays inside a continuous sleeve.
 skin=bpy.data.objects['Anatomical hand '+side];bm=bmesh.new();bm.from_mesh(skin.data)
 bmesh.ops.delete(bm,geom=[vert for vert in bm.verts if vert.co.dot(axis)>.080],context='VERTS')
 bm.to_mesh(skin.data);bm.free()
 # Match wrist skin and cuff deformation instead of exposing skin through a differently bent sleeve.
 for vert in skin.data.vertices:
  distance=vert.co.dot(axis)
  if distance<=.005:continue
  weight=max(0,min(1,(distance-.035)/.08));weight=weight*weight*(3-2*weight)
  for group in skin.vertex_groups:group.remove([vert.index])
  skin.vertex_groups['wrist.'+side].add([vert.index],1-weight,'REPLACE')
  skin.vertex_groups['lowerarm01.'+side].add([vert.index],weight,'REPLACE')

 # A separate thin glove uses the exact anatomical skin weights and articulation.
 skin=bpy.data.objects['Anatomical hand '+side];ob=skin.copy();ob.data=skin.data.copy();ob.name='Winter glove '+side;bpy.context.scene.collection.objects.link(ob)
 ob.data.materials.clear();ob.data.materials.append(glove)
 bm=bmesh.new();bm.from_mesh(ob.data)
 bmesh.ops.delete(bm,geom=[vert for vert in bm.verts if vert.co.z<-.068],context='VERTS')
 bm.normal_update()
 for vert in bm.verts:vert.co+=vert.normal*.0012
 bm.to_mesh(ob.data);bm.free()
 for polygon in ob.data.polygons:polygon.material_index=0
print('FIRST_PERSON_CLOTHING_READY',flush=True)
