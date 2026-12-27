"""Remove only v4 signs overlapping the rebuilt v5 buildings."""
import bpy,bmesh,json,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/gangnam-facade-v5'
D=json.loads((ROOT/'data/processed/geo/gangnam/scene-input.json').read_text());ids=['way/555228273','way/555228277','way/504508984'];bs=[b for b in D['buildings']if b['id']in ids]
def inside(x,y,ring):
 ok=False
 for a,b in zip(ring,ring[1:]+ring[:1]):
  if (a[1]>y)!=(b[1]>y)and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:ok=not ok
 return ok
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(ROOT/'public/assets/life/gangnam-street-v4/facades.glb'))
removed=0
for o in list(bpy.context.scene.objects):
 if o.type!='MESH':continue
 bm=bmesh.new();bm.from_mesh(o.data);faces=[]
 for f in bm.faces:
  c=o.matrix_world@f.calc_center_median()
  for b in bs:
   ring=b['ring'][:-1];cx=sum(p[0]for p in ring)/len(ring);cy=sum(p[1]for p in ring)/len(ring);dx,dy=cx-c.x,cy-c.y;ll=max(.001,math.hypot(dx,dy))
   if inside(c.x+dx/ll*1.5,c.y+dy/ll*1.5,ring):faces.append(f);break
 removed+=len(faces);bmesh.ops.delete(bm,geom=faces,context='FACES');bm.to_mesh(o.data);bm.free()
 if not len(o.data.polygons):bpy.data.objects.remove(o,do_unlink=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'upper-signs.glb'),export_format='GLB',export_yup=True,export_animations=False,export_lights=False)
print('REMOVED_OVERLAPPING_SIGN_FACES',removed)
