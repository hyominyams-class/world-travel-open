"""Extract a bounded library vista from the deployed plaza; preserve its layout.
Input decode: gltf-transform copy public/assets/life/architecture/cityhall-context-*.glb output/library-exterior-v1/cityhall-decoded.glb
The compact authored interior uses a window vista, not a surveyed continuous floorplan.
"""
import bpy, bmesh, json, math
from pathlib import Path
from mathutils import Vector, Matrix
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/blender/library-exterior-v1';OUT.mkdir(parents=True,exist_ok=True)
DEST=ROOT/'public/assets/life/library-exterior-v1';DEST.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT/'output/library-exterior-v1/cityhall-decoded.glb'))
# Supplement the deployed context's intentionally omitted buildings from the same authored sources.
for file in sorted((ROOT/'assets-src/blender/architecture-quality-v1').glob('*office.blend'))+[ROOT/'assets-src/blender/architecture-quality-v1/civic-curve.blend']:
 with bpy.data.libraries.load(str(file),link=False) as (src,dst):
  dst.objects=[n for n in src.objects if 'LOD2' in n or file.stem=='civic-curve']
 for obj in dst.objects:
  if obj and obj.type=='MESH':bpy.context.collection.objects.link(obj)
# Incoming glTF is converted by Blender to x=east,y=north,z=up.
# Library vista: east = local z - 12, south = 14.6 - local x, height = local y + 3.2.
# Blender output local X=14.6+sourceY, local Y=-sourceX-12, local Z=sourceZ-3.2.
transform=Matrix(((0,1,0,14.6),(-1,0,0,-12),(0,0,1,-3.2),(0,0,0,1)))
counts={'before':0,'after':0};removed=[]
for obj in list(bpy.context.scene.objects):
 if obj.type!='MESH':continue
 name=obj.name
 if any(k in name for k in ['LawnBlades','ClockFace','ClockHands','ClockMarks','ClockCornice','ART_signs','Shop','shop','Canopy','Rain canopy','Door handle','Recessed shop']):
  removed.append(name);bpy.data.objects.remove(obj,do_unlink=True);continue
 # Apply transforms first so face selection has one coordinate system.
 obj.data=obj.data.copy();obj.data.transform(obj.matrix_world);obj.matrix_world=Matrix.Identity(4);obj.parent=None
 counts['before']+=len(obj.data.polygons)
 bm=bmesh.new();bm.from_mesh(obj.data)
 # Keep the near civic district and the southern skyline. Discard ground/objects well outside it.
 delete=[]
 for face in bm.faces:
  c=face.calc_center_median()
  if c.x < -160 or c.x > 190 or c.y < -230 or c.y > 65:delete.append(face)
 bmesh.ops.delete(bm,geom=delete,context='FACES');bm.to_mesh(obj.data);bm.free()
 if not obj.data.polygons:bpy.data.objects.remove(obj,do_unlink=True);continue
 # Merge coplanar triangulation in source furniture; distant fittings do not need bevel loops.
 if name.startswith('cityhall_quality_') and len(obj.data.polygons)>5000:
  bpy.context.view_layer.objects.active=obj
  mod=obj.modifiers.new('Vista fittings budget','DECIMATE');mod.ratio=.3
  bpy.ops.object.modifier_apply(modifier=mod.name)
 # Thin dense foliage for this window-distance asset, leaving original trees untouched.
 if 'leaf' in name.lower() and len(obj.data.polygons)>2500:
  bpy.context.view_layer.objects.active=obj
  mod=obj.modifiers.new('Vista foliage budget','DECIMATE');mod.ratio=.24
  bpy.ops.object.modifier_apply(modifier=mod.name)
 obj.data.transform(transform);counts['after']+=len(obj.data.polygons)
 facade=name.startswith(('LibraryFacade_','GEN_20_','GEN_21_')) or 'civic' in name.lower()
 obj.name=('Library exterior facade ' if facade else 'Library exterior context ')+name
 for mat in obj.data.materials:
  if mat and not mat.name.startswith('Library exterior '):mat.name='Library exterior '+mat.name
for obj in list(bpy.context.scene.objects):
 if obj.type!='MESH':bpy.data.objects.remove(obj,do_unlink=True)
for img in bpy.data.images:
 if img.size[0]>512 or img.size[1]>512:
  ratio=512/max(img.size);img.scale(max(1,round(img.size[0]*ratio)),max(1,round(img.size[1]*ratio)))
  img.pack()
import sys
sys.path.insert(0,str(Path(__file__).parent))
from pack_library_exterior import pack
pack()
(OUT/'extraction.json').write_text(json.dumps({'source':'public/assets/life/architecture/cityhall-context-a08ad7e9d45e.glb','mapping':{'cityX':'localZ - 12','cityZ':'14.6 - localX','cityY':'localY + 3.2'},'counts':counts,'removed':removed,'note':'Window-vista mapping; existing compact interior doorway still uses the plaza portal.'},indent=2))
print('LIBRARY_EXTERIOR_READY',counts,flush=True)
