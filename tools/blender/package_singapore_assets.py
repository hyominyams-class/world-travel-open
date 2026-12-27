"""Normalize reviewed candidates, share texture data across 3 LOD meshes, export GLB."""
import bpy,json,math,hashlib,random
import numpy as np
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];SRC=ROOT/'assets-src/meshy/singapore-v1';OUT=ROOT/'public/assets/singapore/models';OUT.mkdir(parents=True,exist_ok=True)
items=json.loads((SRC/'manifest.json').read_text())['items'];manifest={}
for item in items:
 slug=item['slug'];raw=SRC/slug/'model.glb'
 if not raw.exists():continue
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(raw));meshes=[ob for ob in bpy.context.scene.objects if ob.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
 for ob in meshes:ob.select_set(True)
 bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join();ob=bpy.context.object
 bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
 points=[ob.matrix_world@Vector(v) for v in ob.bound_box];lo=Vector(tuple(min(p[a] for p in points) for a in range(3)));hi=Vector(tuple(max(p[a] for p in points) for a in range(3)));size=hi-lo
 scale=1/max(.001,max(size) if slug=='curry-puff' else size.z)
 for vertex in ob.data.vertices:vertex.co=(ob.matrix_world@vertex.co-Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z)))*scale
 ob.matrix_world.identity();ob.name='SG '+slug+' LOD0'
 # Keep units, pivots, texture channels and role names explicit.
 vegetation=slug not in ['merlion','curry-puff']
 for material in ob.data.materials:
  if not material:continue
  material.name=('SG foliage ' if vegetation else 'SG model ')+slug
  bs=material.node_tree.nodes.get('Principled BSDF')
  if bs:bs.inputs['Metallic'].default_value=0;bs.inputs['Roughness'].default_value=.7 if vegetation else .76
 # Separate foliage and bark by the reviewed source atlas; only foliage receives wind.
 foliageFaces=0
 if vegetation and ob.data.uv_layers.active:
  uv=ob.data.uv_layers.active.data
  for materialIndex,material in enumerate(list(ob.data.materials)):
   if not material:continue
   bs=material.node_tree.nodes.get('Principled BSDF');links=bs.inputs['Base Color'].links if bs else []
   image=links[0].from_node.image if links and links[0].from_node.type=='TEX_IMAGE' else None
   if not image:continue
   pixels=np.empty(len(image.pixels),dtype=np.float32);image.pixels.foreach_get(pixels);w,h=image.size
   leaf=material.copy();leaf.name='SG foliage '+slug;material.name='SG bark-model '+slug;leafIndex=len(ob.data.materials);ob.data.materials.append(leaf)
   for polygon in ob.data.polygons:
    if polygon.material_index!=materialIndex:continue
    u=sum(uv[k].uv.x for k in polygon.loop_indices)/len(polygon.loop_indices);v=sum(uv[k].uv.y for k in polygon.loop_indices)/len(polygon.loop_indices);pixel=((int(v*h)%h)*w+int(u*w)%w)*4;red,green,blue=pixels[pixel:pixel+3]
    if green>red*1.08 and green>blue*1.08:polygon.material_index=leafIndex;foliageFaces+=1
   del pixels
  if foliageFaces==0:raise RuntimeError('No foliage segmentation for '+slug)

 # These two generation candidates omitted most leaves. Build the missing canopy around
 # their actual upper branches, preserving the reviewed trunk/branch model and zero extra API spend.
 if slug in ['rain-tree','buttress-tree']:
  rng=random.Random(926);points=[v.co.copy() for v in ob.data.vertices if v.co.z>.48 and math.hypot(v.co.x,v.co.y)>.08];rng.shuffle(points);verts=[];faces=[];colors=[]
  for center in points[:720]:
   for k in range(9):
    angle=rng.random()*math.tau;length=rng.uniform(.009,.019) if slug=='buttress-tree' else rng.uniform(.007,.014);width=length*.37
    base=center+Vector((rng.uniform(-.042,.042),rng.uniform(-.042,.042),rng.uniform(-.018,.035)));direction=Vector((math.cos(angle)*length,math.sin(angle)*length,rng.uniform(-.006,.008)));side=Vector((-math.sin(angle)*width,math.cos(angle)*width,0));middle=base+direction*.48+Vector((0,0,.0015));i=len(verts)
    verts.extend([base,base+direction*.45+side,base+direction,base+direction*.45-side,middle]);faces.extend([(i,i+1,i+4),(i+1,i+2,i+4),(i+2,i+3,i+4),(i+3,i,i+4)]);colors.extend([rng.randrange(4)]*4)
  mesh=bpy.data.meshes.new('Authored individual tropical leaves');mesh.from_pydata(verts,[],faces);mesh.update();leaves=bpy.data.objects.new('SG authored canopy',mesh);bpy.context.collection.objects.link(leaves)
  for i,color in enumerate([(.055,.19,.055),(.095,.29,.065),(.13,.32,.075),(.18,.37,.085)]):
   material=bpy.data.materials.new('SG foliage '+slug+' leaves '+str(i));material.diffuse_color=(*color,1);material.use_nodes=True;bs=material.node_tree.nodes['Principled BSDF'];bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=.68;mesh.materials.append(material)
  for poly,c in zip(mesh.polygons,colors):poly.material_index=c;poly.use_smooth=True
  mesh.uv_layers.new(name='UVMap');bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);leaves.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.join();foliageFaces+=len(faces)
 for i,ratio in [(1,.46),(2,.18)]:
  dup=ob.copy();dup.data=ob.data.copy();bpy.context.collection.objects.link(dup);dup.name='SG '+slug+' LOD'+str(i);bpy.context.view_layer.objects.active=dup;bpy.ops.object.select_all(action='DESELECT');dup.select_set(True)
  mod=dup.modifiers.new('Bounded background detail','DECIMATE');mod.ratio=ratio;bpy.ops.object.modifier_apply(modifier=mod.name)
 bpy.ops.wm.save_as_mainfile(filepath=str(SRC/slug/'normalized.blend'))
 file=OUT/f'{slug}.glb';bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=True)
 manifest[slug]={'url':'/assets/singapore/models/'+file.name,'heightM':item['heightM'],'lodDistances':[24,65],'bytes':file.stat().st_size,'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),'sourceTask':json.loads((SRC/slug/'task.json').read_text())['result'],'reference':item['reference'],'foliageFaces':foliageFaces,'lodTriangles':{o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH'}}
 print(slug,manifest[slug]['bytes'],manifest[slug]['lodTriangles'],flush=True)
 # A real bite variant is cut from the same pastry mesh and texture; no extra paid request.
 if slug=='curry-puff':
  import bmesh
  for obj in [o for o in bpy.context.scene.objects if o.type=='MESH']:
   bm=bmesh.new();bm.from_mesh(obj.data);remove=[v for v in bm.verts if v.co.x>.20 and v.co.z>.10];bmesh.ops.delete(bm,geom=remove,context='VERTS');bm.to_mesh(obj.data);bm.free()
  file=OUT/'curry-puff-bitten.glb';bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_yup=True,export_tangents=True,export_animations=False,export_cameras=False,export_lights=False)
  manifest['curry-puff-bitten']={**manifest[slug],'url':'/assets/singapore/models/'+file.name,'bytes':file.stat().st_size,'sha256':hashlib.sha256(file.read_bytes()).hexdigest()}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
