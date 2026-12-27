"""Normalize a single recorded Meshy candidate to the existing Khufu footprint.
Keep textures/materials and adjust object transforms so imported normals survive.
"""
import bpy,json,math
from pathlib import Path
from mathutils import Vector,Matrix
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/meshy/giza-khufu-v1';OUT=ROOT/'assets-src/blender/egypt/khufu-meshy-v1';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(SRC/'model.glb'))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];points=[o.matrix_world@v.co for o in meshes for v in o.data.vertices]
low=min(v.z for v in points);high=max(v.z for v in points);base=[v for v in points if v.z<low+(high-low)*.045]
def hull(points):
 p=sorted(set((round(v.x,5),round(v.y,5))for v in points))
 def cross(o,a,b):return(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
 lower=[];upper=[]
 for v in p:
  while len(lower)>=2 and cross(lower[-2],lower[-1],v)<=0:lower.pop()
  lower.append(v)
 for v in reversed(p):
  while len(upper)>=2 and cross(upper[-2],upper[-1],v)<=0:upper.pop()
  upper.append(v)
 return lower[:-1]+upper[:-1]
outline=hull(base);angles=[0]+[-math.atan2(b[1]-a[1],b[0]-a[0])for a,b in zip(outline,outline[1:]+outline[:1])]
def box(angle):
 c,s=math.cos(angle),math.sin(angle);x=[v.x*c-v.y*s for v in base];y=[v.x*s+v.y*c for v in base];return min(x),max(x),min(y),max(y)
angle=min(angles,key=lambda a:(box(a)[1]-box(a)[0])*(box(a)[3]-box(a)[2]));turn=Matrix.Rotation(angle,4,'Z');rotated=[turn@p for p in points]
lo=Vector(tuple(min(p[i]for p in rotated)for i in range(3)));hi=Vector(tuple(max(p[i]for p in rotated)for i in range(3)))
geo=json.loads((ROOT/'data/processed/geo/egypt/giza.json').read_text());f=next(f for f in geo['features']if f['tags'].get('name:en')=='Great Pyramid of Giza');ring=f['outer'][0];xs=[p[0]for p in ring];zs=[p[1]for p in ring];centre=Vector(((min(xs)+max(xs))/2,-(min(zs)+max(zs))/2,0));dimensions=Vector((max(xs)-min(xs),max(zs)-min(zs),138.8));scale=Vector(tuple(dimensions[i]/(hi[i]-lo[i])for i in range(3)));origin=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z));transform=Matrix.Translation(centre)@Matrix.Diagonal((*scale,1))@Matrix.Translation(-origin)@turn
for obj in meshes:
 matrix=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=transform@matrix;obj.name='EG Meshy Khufu';bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 for material in obj.data.materials:
  if material and material.use_nodes:
   material.name='EG Meshy Khufu limestone';p=material.node_tree.nodes.get('Principled BSDF')
   if p:
    for link in list(p.inputs['Metallic'].links):material.node_tree.links.remove(link)
    p.inputs['Metallic'].default_value=0;p.inputs['Roughness'].default_value=.94
# Source GLB can carry unused cameras/lights/empties; only landmark mesh is exported.
bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:obj.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'khufu-meshy-v1.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'khufu-meshy-v1.glb'),export_format='GLB',export_yup=True,export_animations=False,export_tangents=True,export_lights=False,export_cameras=False,use_selection=True)
final=[o.matrix_world@v.co for o in meshes for v in o.data.vertices];minimum=[min(p[i]for p in final)for i in range(3)];maximum=[max(p[i]for p in final)for i in range(3)];triangles=sum(len(p.vertices)-2 for o in meshes for p in o.data.polygons)
report={'osmId':f['id'],'centre':[centre.x,0,-centre.y],'dimensions':[dimensions.x,dimensions.z,dimensions.y],'baseAlignedAngle':angle,'minimumBlender':minimum,'maximumBlender':maximum,'triangles':triangles,'source':str((SRC/'model.glb').relative_to(ROOT)),'normalized':str((OUT/'khufu-meshy-v1.glb').relative_to(ROOT)),'mainCharacterOrRoutesChanged':False,'sourceTextureResolution':'4k'}
(ROOT/'reports/KHUFU_MESHY_NORMALIZATION.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
