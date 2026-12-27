"""Batch the already bounded vista by context/facade and retain material boundaries."""
import bpy
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/blender/library-exterior-v1'
def pack():
 for prefix in ['Library exterior context ','Library exterior facade ']:
  objects=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith(prefix)]
  if not objects:continue
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();objects[0].name=prefix+'batched'
 bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'library-exterior.blend'))
 bpy.ops.export_scene.gltf(filepath=str(OUT/'library-exterior.raw.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_extras=True)
if __name__=='__main__':
 bpy.ops.wm.open_mainfile(filepath=str(OUT/'library-exterior.blend'));pack()
