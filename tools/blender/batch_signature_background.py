"""Batch static far landmark surfaces by 200m sector and material, preserving near lightmap objects."""
import bpy,math
from mathutils import Vector

def batch():
 groups={};before=0
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH'or not o.name.startswith('GEN_SignatureFar'):continue
  if len(o.data.materials)!=1:continue
  corners=[o.matrix_world@Vector(p)for p in o.bound_box];x=(min(p.x for p in corners)+max(p.x for p in corners))/2;y=(min(p.y for p in corners)+max(p.y for p in corners))/2
  key=(math.floor(x/200),math.floor(y/200),o.data.materials[0].name);groups.setdefault(key,[]).append(o);before+=1
 for (x,y,mat),objects in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0]
  if len(objects)>1:bpy.ops.object.join()
  objects[0].name=f'GEN_SignatureFar sector {x} {y} {mat}'
 bpy.ops.object.select_all(action='DESELECT');print('SIGNATURE_FAR_BATCH',before,len(groups),flush=True)
 return {'farMeshesBefore':before,'farMeshesAfter':len(groups),'sectorMeters':200}

if __name__=='__main__':
 import json
 from pathlib import Path
 root=Path(__file__).resolve().parents[2];src=root/'assets-src/blender/gangnam/signatures-v8';out=root/'public/assets/life/gangnam-signatures-v8'
 bpy.ops.wm.open_mainfile(filepath=str(src/'gangnam-signatures-v8.blend'));report=batch()
 bpy.ops.wm.save_as_mainfile(filepath=str(src/'gangnam-signatures-v8.blend'))
 bpy.ops.export_scene.gltf(filepath=str(src/'uncompressed.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True)
 p=out/'bake.json';data=json.loads(p.read_text());data['batching']=report;p.write_text(json.dumps(data,ensure_ascii=False,indent=2))
