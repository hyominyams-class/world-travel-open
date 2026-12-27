"""Normalize recorded Meshy outputs to metre-sized props, with tree LODs."""
import bpy,json,sys
from pathlib import Path
from mathutils import Vector,Matrix
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/egypt/models';SRC=ROOT/'assets-src/blender/egypt';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
report=[]
sizes={'date-palm':('height',8.5),'olive-tree':('height',4.2),'dates':('width',.16),'ful':('width',.23),'baladi':('width',.21)}
for slug in sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else sizes:
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(ROOT/f'assets-src/meshy/egypt-v1/{slug}/model.glb'))
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];points=[o.matrix_world@v.co for o in meshes for v in o.data.vertices];lo=Vector([min(p[i]for p in points)for i in range(3)]);hi=Vector([max(p[i]for p in points)for i in range(3)])
 dimension,size=sizes[slug];factor=size/((hi.z-lo.z)if dimension=='height'else max(hi.x-lo.x,hi.y-lo.y));origin=Vector(((hi.x+lo.x)/2,(hi.y+lo.y)/2,lo.z))
 for obj in meshes:
  transform=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=Matrix.Identity(4)
  for v in obj.data.vertices:v.co=(transform@v.co-origin)*factor
  obj.name='EG '+slug
  for material in obj.data.materials:
   material.name='EG '+slug+' PBR'
   if material.use_nodes:
    shader=material.node_tree.nodes.get('Principled BSDF')
    if shader:shader.inputs['Metallic'].default_value=0;shader.inputs['Roughness'].default_value=.87
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(slug+'-v1.blend')))
 for lod,ratio in [('v1',1),('lod1',.42),('lod2',.16)]if dimension=='height'else [('v1',1)]:
  copies=[]
  for original in meshes:
   original.hide_render=True;copy=original.copy();copy.data=original.data.copy();copy.hide_render=False;bpy.context.collection.objects.link(copy);copies.append(copy)
   if ratio<1:
    bpy.context.view_layer.objects.active=copy;mod=copy.modifiers.new('Distance LOD','DECIMATE');mod.ratio=ratio;bpy.ops.object.modifier_apply(modifier=mod.name)
  bpy.ops.object.select_all(action='DESELECT')
  for o in copies:o.select_set(True)
  path=OUT/(slug+'-'+lod+'.glb');bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_tangents=True)
  report.append({'id':slug,'lod':lod,'sizeM':size,'basis':dimension,'polygons':sum(len(o.data.polygons)for o in copies),'url':'/assets/egypt/models/'+path.name})
  for o in copies:bpy.data.objects.remove(o,do_unlink=True)
(ROOT/'reports/EGYPT_STATIC_MODELS.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
