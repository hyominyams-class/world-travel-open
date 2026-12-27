"""Two detailed shared tree prototypes, retaining whole leaves in distant LODs."""
import bpy, math, random, importlib.util, json
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('kit',Path(__file__).with_name('build_scenery_kit.py'));k=importlib.util.module_from_spec(spec);spec.loader.exec_module(k)
OUT=ROOT/'public/assets/life/namsan-autumn-v1';SRC=ROOT/'assets-src/blender/namsan-autumn-v1';OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)

def maple(vs,fs,cs,origin,direction,length,width,tint):
 origin=Vector(origin);d=Vector(direction).normalized();ref=Vector((0,0,1)) if abs(d.z)<.85 else Vector((0,1,0));side=d.cross(ref).normalized();normal=side.cross(d).normalized();at=len(vs)
 # Five pointed lobes, deep sinuses and a raised central vein.
 shape=[(0,0),(.20,-.16),(.22,-.62),(.40,-.32),(.63,-.73),(.60,-.20),(1,0),(.60,.20),(.63,.73),(.40,.32),(.22,.62),(.20,.16)]
 for t,w in shape:vs.append(origin+d*length*t+side*width*w+normal*length*(.09*math.sin(t*math.pi)-.055*t*t));cs.append((*[c*(.84+.16*t) for c in tint],1))
 vs.append(origin+d*length*.45+normal*length*.13);cs.append((*tint,1))
 for j in range(12):fs.append((at+j,at+(j+1)%12,at+12))

def author(asset,gold):
 k.initialize(asset);R=random.Random(930+(0 if gold else 17));h=5.8 if gold else 5.35
 k.M['Leaf'].name='Leaf Namsan Gold' if gold else 'Leaf Namsan Copper'
 vs=[];fs=[];cs=[]
 trunk=[Vector((.09*math.sin(t*3),.12*t*t,h*t)) for t in [0,.12,.3,.53,.76,1]]
 k.tube('Continuous tapering trunk',trunk,[.15,.13,.095,.06,.035,.006],'Bark',14)
 for j in range(5):
  a=j*math.tau/5;end=Vector((math.cos(a)*.42,math.sin(a)*.42,.006));k.tube('Grounded root flare',[Vector((0,0,.25)),end*.5+Vector((0,0,.045)),end],[.055,.029,.008],'Bark',8)
 for j in range(24):
  t=.28+j/24*.64;angle=j*2.399+(0 if gold else .8);radial=(1.95 if gold else 2.30)*math.sin((t-.16)/.90*math.pi)**.55*R.uniform(.82,1.08)
  start=Vector((.09*math.sin(t*3),.12*t*t,h*t));direction=Vector((math.cos(angle),math.sin(angle),0));end=start+direction*radial+Vector((0,0,.58 if gold else .37));mid=start.lerp(end,.43)+Vector((0,0,-.08))
  k.tube('Tapered canopy branch',[start,mid,end],[.040*(1-t)+.014,.021,.004],'Bark',9)
  for branch in range(8):
   f=.18+branch*.105;begin=start.lerp(end,f);a=angle+(-1 if branch%2 else 1)*R.uniform(.55,1.18);tip=begin+Vector((math.cos(a)*R.uniform(.48,.8),math.sin(a)*R.uniform(.48,.8),R.uniform(.15,.48)))
   k.tube('Fine leaf-bearing twig',[begin,begin.lerp(tip,.6),tip],[.009,.004,.0012],'Bark',5)
   for leaf in range(30):
    f=R.uniform(.12,1.05);origin=begin.lerp(tip,f)+Vector((R.uniform(-.24,.24),R.uniform(-.24,.24),R.uniform(-.18,.22)));direction=Vector((R.uniform(-1,1),R.uniform(-1,1),R.uniform(-.25,.8)))
    variation=R.uniform(.75,1.12);tint=tuple(c*variation for c in ((.86,.48,.055) if gold else (.76,.225,.035)))
    if gold:k.leaf_shape(vs,fs,cs,origin,direction,R.uniform(.13,.20),R.uniform(.13,.20),tint,True)
    else:maple(vs,fs,cs,origin,direction,R.uniform(.19,.27),R.uniform(.16,.23),tint)
 foliage=k.mesh('Layered individual autumn leaves',vs,fs,'Leaf',True,colors=cs)
 bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(asset+'.blend')))
 deps=bpy.context.evaluated_depsgraph_get();groups={}
 for original in list(k.C.objects):
  if original.type!='MESH':continue
  mesh=bpy.data.meshes.new_from_object(original.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps);mesh.transform(original.matrix_world);obj=bpy.data.objects.new('Export '+original.name,mesh);bpy.context.scene.collection.objects.link(obj);groups.setdefault(mesh.materials[0].name,[]).append(obj)
 merged=[]
 for material,objects in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();o=bpy.context.object;o.name=asset+'__'+material;o.modifiers.new('Portable bark tangents','TRIANGULATE');merged.append(o)
 def export(name,objects):
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0]
  old=meshopt.EXP_FILTER_BITS
  try:
   meshopt.EXP_FILTER_BITS=18;bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True,export_apply=True,export_tangents=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
  finally:meshopt.EXP_FILTER_BITS=old
  k.strip_unused_tangents(OUT/(name+'.glb'))
 export(asset,merged)
 # Leaves retain complete silhouettes; discard a distributed set of whole leaves.
 for o in merged:
  if not o.name.endswith(k.M['Leaf'].name):continue
  d=o.data;faces=[tuple(v for v in face.vertices) for i,face in enumerate(d.polygons) if (i//(8 if gold else 12))%2==0]
  low=bpy.data.meshes.new('Whole-leaf distant canopy');low.from_pydata([tuple(v.co) for v in d.vertices],[],faces);low.materials.append(k.M['Leaf']);low.update()
  col=low.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT');oldcol=d.color_attributes.get('Tint');col.data.foreach_set('color',[c for v in oldcol.data for c in v.color]);low.color_attributes.active_color=col
  for f in low.polygons:f.use_smooth=True
  o.data=low
 export(asset+'-lod',[o for o in merged if o.name.endswith(k.M['Leaf'].name)])
 return {'id':asset,'leaves':len(fs)//(8 if gold else 12),'leafTriangles':len(fs),'bytes':(OUT/(asset+'.glb')).stat().st_size,'lodBytes':(OUT/(asset+'-lod.glb')).stat().st_size}
result=[author('golden-ginkgo',True),author('copper-maple',False)]
(ROOT/'reports/NAMSAN_TREE_PROTOTYPES.json').write_text(json.dumps(result,indent=2)+'\n');print('TREE_PROTOTYPES',json.dumps(result),flush=True)
