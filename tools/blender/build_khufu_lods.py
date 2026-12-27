"""Offline Khufu LODs preserve original UVs and 4K color. No further API requests."""
import bpy,bmesh,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/egypt/landmarks';OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/egypt/khufu-meshy-v1/khufu-meshy-v1.blend'))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:obj.select_set(True)
bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();obj=bpy.context.object
# Imported UV/normal seams duplicate identical vertices. Weld their geometry
# while keeping face-loop UVs, so decimation cannot open cracks between blocks.
bm=bmesh.new();bm.from_mesh(obj.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.002);bm.to_mesh(obj.data);bm.free();obj.data.update()
def count():return sum(len(p.vertices)-2 for p in obj.data.polygons)
base=count();rows=[]
for slug,target in [('lod1',24000),('lod2',8000)]:
 modifier=obj.modifiers.new('Offline pyramid LOD','DECIMATE');modifier.ratio=min(1,target/count());modifier.delimit={'UV','MATERIAL'};bpy.ops.object.modifier_apply(modifier=modifier.name);obj.name='EG Pyramid Khufu '+slug
 bpy.ops.export_scene.gltf(filepath=str(OUT/f'khufu-meshy-{slug}.glb'),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,use_selection=True,export_lights=False,export_cameras=False)
 rows.append({'url':f'/assets/egypt/landmarks/khufu-meshy-{slug}.glb','triangles':count(),'originalTriangles':base,'texturesShared':True})
(ROOT/'reports/KHUFU_LODS.json').write_text(json.dumps(rows,indent=2)+'\n')
