"""Turn chairs toward their tables and open the window-side aisle; preserve source and UVs."""
import bpy,json,math
from pathlib import Path
from mathutils import Vector,Matrix
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/blender/cafe-seating-v5';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cafe-street-v4/cafe-street.blend'))
chairs=[(-2.3,2.65),(.25,2.65),(-1.25,.03),(-1.25,1.37)]
counts=[0]*len(chairs);moved=0
for ob in bpy.context.scene.objects:
 if ob.type!='MESH' or not ob.name.startswith('cafe_'):continue
 inv=ob.matrix_world.inverted()
 for v in ob.data.vertices:
  p=ob.matrix_world@v.co
  # Entire chair assemblies (seat, back, legs), below neighbouring tabletops.
  for i,(x,y) in enumerate(chairs):
   if abs(p.x-x)<.32 and abs(p.y-y)<.32 and .005<p.z<.84:
    p.x=2*x-p.x;p.y=2*y-p.y;counts[i]+=1;break
  # Move the middle table, both turned chairs and tableware away from the window aisle.
  if -1.65<p.x<-.85 and -.35<p.y<1.75 and .005<p.z<1.35:
   p.x+=.5;moved+=1
  v.co=inv@p
 ob.data.update()
assert all(c>100 for c in counts),(counts,moved)
meta=json.loads((ROOT/'public/assets/life/cafe.json').read_text())
for c in meta['colliders']:
 if abs(c['x']+1.25)<.01 and -1.9<c['z']<.4:c['x']+=.5
meta['glb']='/assets/life/cafe-seating-v5/cafe.glb';meta['seatingRevision']='window-aisle-v5'
(OUT/'cafe.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
(OUT/'production.json').write_text(json.dumps({'chairVertexCounts':counts,'islandVerticesMoved':moved,'islandShiftM':.5,'chairsTurnedDegrees':180,'source':'cafe-street-v4/cafe-street.blend','lightUVs':'retained; changed furniture must be visually checked'},indent=2)+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cafe-seating.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'uncompressed.glb'),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False)
print('CAFE_SEATING_DONE',counts,moved,flush=True)
