"""Normalize authorized Meshy assets, preserve originals, export compact GLB + foliage LOD."""
import bpy,json,math,hashlib
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/meshy/korea-props-v1';OUT=ROOT/'public/assets/korea-props-v1';OUT.mkdir(parents=True,exist_ok=True)
EDIT=ROOT/'assets-src/blender/korea-props-v1';EDIT.mkdir(parents=True,exist_ok=True)
items=json.loads((SRC/'manifest.json').read_text())['items'];reports=[]
for item in items:
 slug=item['slug'];path=SRC/slug/'model.glb'
 if not path.exists():continue
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(path))
 objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
 corners=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box]
 low=Vector(tuple(min(v[i] for v in corners) for i in range(3)));high=Vector(tuple(max(v[i] for v in corners) for i in range(3)))
 scale=item['height']/(max(high-low) if slug in ['salt-bread','madeleine','lumbar-cushion'] else high.z-low.z)
 center=Vector(((low.x+high.x)/2,(low.y+high.y)/2,low.z))
 # Bake import transforms into geometry, then normalize vertex positions directly.
 for o in objects:
  transform=o.matrix_world.copy();o.parent=None;o.matrix_world.identity()
  for v in o.data.vertices:v.co=(transform@v.co-center)*scale
  o.name=slug
 for image in bpy.data.images:
  if image.size[0]>1024 or image.size[1]>1024:
   r=1024/max(image.size);image.scale(round(image.size[0]*r),round(image.size[1]*r))
  if image.size[0]>1:
   folder=EDIT/'textures'/slug;folder.mkdir(parents=True,exist_ok=True)
   image.filepath_raw=str(folder/(hashlib.sha256(image.name.encode()).hexdigest()[:10]+'.png'));image.file_format='PNG';image.save();image.pack()
 for m in bpy.data.materials:
  m.name=slug+' '+m.name
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(EDIT/(slug+'.blend')))
 def export(name):
  bpy.ops.export_scene.gltf(filepath=str(OUT/name),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False)
 export(slug+'.glb')
 triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in objects)
 report={'id':item['id'],'slug':slug,'url':'/assets/korea-props-v1/'+slug+'.glb','triangles':triangles,'bytes':(OUT/(slug+'.glb')).stat().st_size,'heightOrExtent':item['height']}
 if slug.startswith('hero-') or slug=='low-shrub':
  for o in objects:
   mod=o.modifiers.new('Distant silhouette','DECIMATE');mod.ratio=.28;mod.use_collapse_triangulate=True
  export(slug+'-lod.glb');report['lodUrl']='/assets/korea-props-v1/'+slug+'-lod.glb'
 reports.append(report);print('PROP_READY',slug,triangles,report['bytes'],flush=True)
(OUT/'manifest.json').write_text(json.dumps({'version':1,'assets':reports},indent=2))
