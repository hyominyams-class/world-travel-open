"""Upgrade the current baked apartment exterior and cityhall shelter without rebaking interiors.
Original source files remain intact; save separately named editable scenery derivatives.
"""
import bpy,bmesh,json,importlib.util,sys
from pathlib import Path
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life';SRC=ROOT/'assets-src/blender/life'
def module(name):
 spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
p=module('build_life_places');scenery=module('life_scenery')
for place in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['apartment','cityhall']):
 bpy.ops.wm.open_mainfile(filepath=str(SRC/('apartment-lit.blend' if place=='apartment' else 'cityhall.blend')))
 if place=='apartment':
  # Baked material batches contain both interior and old distant cubes. Preserve all interior UVs.
  for ob in list(bpy.context.scene.objects):
   if ob.type!='MESH':continue
   bm=bmesh.new();bm.from_mesh(ob.data);remove=[v for v in bm.verts if (ob.matrix_world@v.co).y>5]
   if remove:bmesh.ops.delete(bm,geom=remove,context='VERTS');bm.to_mesh(ob.data)
   bm.free()
 else:
  for ob in list(bpy.context.scene.objects):
   if ob.name.startswith('Return shelter'):bpy.data.objects.remove(ob,do_unlink=True)
 existing=set(bpy.context.scene.objects);scenery.materials(p)
 (scenery.apartment_exterior if place=='apartment' else scenery.return_shelter)(p)
 new=set(bpy.context.scene.objects)-existing
 # Keep editable pieces in a dedicated derivative source.
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(place+'-scenery.blend')))
 bpy.ops.object.select_all(action='DESELECT')
 for ob in new:ob.select_set(True)
 bpy.context.view_layer.objects.active=next(iter(new));bpy.ops.object.convert(target='MESH')
 groups={}
 for ob in set(bpy.context.scene.objects)-existing:
  if ob.type=='MESH' and ob.data.materials:groups.setdefault(ob.data.materials[0].name,[]).append(ob)
 for name,objects in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for ob in objects:ob.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name=place+'_scenery_'+name
 old=meshopt.EXP_FILTER_BITS
 try:
  meshopt.EXP_FILTER_BITS=20
  target=OUT/(place+'-next.glb')
  bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
  target.replace(OUT/(place+'.glb'))
 finally:meshopt.EXP_FILTER_BITS=old
 meta=json.loads((OUT/(place+'.json')).read_text());meta.setdefault('source',{})['scenery']={'script':'tools/blender/upgrade_life_scenery.py','editable':f'assets-src/blender/life/{place}-scenery.blend','authored':'2026-09-12','scope':'Fictional residential surroundings' if place=='apartment' else 'Fictional return shelter; not an operating transit stop'}
 if place=='cityhall':
  shapes=[{'id':'return-shelter-back','x':39.14,'z':82.4,'width':.10,'depth':3.15},{'id':'return-shelter-side','x':38.15,'z':83.965,'width':1.95,'depth':.10},{'id':'return-shelter-bench','x':38.47,'z':82.4,'width':.65,'depth':2.5}]
  meta['colliders']=[c for c in meta['colliders'] if c.get('id') not in {v['id'] for v in shapes}]+shapes
 (OUT/(place+'.json')).write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
 print('LIFE_SCENERY_READY',place,(OUT/(place+'.glb')).stat().st_size,flush=True)
