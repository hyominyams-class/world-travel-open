"""Clothing-only derivatives. The supplied avatar GLBs and animation clips are never written."""
import bpy,bmesh,math,json,hashlib
from pathlib import Path
from mathutils import Vector,Matrix
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/travel/clothing';SRC=ROOT/'assets-src/travel/clothing'
OUT.mkdir(parents=True,exist_ok=True);SRC.mkdir(parents=True,exist_ok=True)
ledger=[]
for avatar,filename in [('woman','player-cardigan-hair-v2.glb'),('man','player-man-combined.glb')]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 original=ROOT/'public/assets/characters'/filename
 bpy.ops.import_scene.gltf(filepath=str(original))
 rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
 for rig in rigs:
  rig.animation_data_clear()
  for bone in rig.pose.bones:bone.matrix_basis=Matrix.Identity(4)
 bpy.context.view_layer.update()
 sources=[o for o in bpy.context.scene.objects if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)]
 for kind in ['coat','gloves']:
  garments=[]
  material=bpy.data.materials.new(f'{avatar} winter {kind}');material.use_nodes=True
  bs=material.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.19,.26,.235,1) if kind=='coat' else (.105,.14,.15,1);bs.inputs['Roughness'].default_value=.92;bs.inputs['Metallic'].default_value=0
  for source in sources:
   garment=source.copy();garment.data=source.data.copy();bpy.context.collection.objects.link(garment);garment.name=f'Travel {avatar} {kind}'
   garment.data.materials.clear();garment.data.materials.append(material)
   names={g.index:g.name.split(':')[-1] for g in garment.vertex_groups}
   world=garment.matrix_world.copy();inverse=world.inverted().to_3x3();normal_matrix=world.inverted().transposed().to_3x3()
   selected=set();normals=[v.normal.copy() for v in garment.data.vertices]
   for v in garment.data.vertices:
    weights={names.get(g.group,''):g.weight for g in v.groups}
    hand=sum(w for n,w in weights.items() if 'Hand' in n)
    body=sum(w for n,w in weights.items() if any(k in n for k in ['Spine','Arm','Shoulder','Hips']))
    p=world@v.co
    keep=(hand>.45) if kind=='gloves' else (body>.34 and hand<.32 and .78<p.z<1.455)
    if keep:selected.add(v.index)
    n=normal_matrix@normals[v.index]
    if n.length>0:n.normalize()
    offset=.0035 if kind=='gloves' else .022+.007*(.5+.5*math.cos((p.z-.8)*math.tau/.10))
    v.co+=inverse@(n*offset)
   bm=bmesh.new();bm.from_mesh(garment.data);bm.verts.ensure_lookup_table()
   keep_faces=[f for f in bm.faces if all(v.index in selected for v in f.verts)]
   keep_set=set(keep_faces);bmesh.ops.delete(bm,geom=[f for f in bm.faces if f not in keep_set],context='FACES')
   loose=[v for v in bm.verts if not v.link_faces]
   if loose:bmesh.ops.delete(bm,geom=loose,context='VERTS')
   bm.to_mesh(garment.data);bm.free()
   if not garment.data.polygons:bpy.data.objects.remove(garment,do_unlink=True);continue
   for face in garment.data.polygons:face.material_index=0;face.use_smooth=True
   # Close cuff/hem borders; leave the source skin and knit untouched underneath.
   solid=garment.modifiers.new('Clothing edge thickness','SOLIDIFY');solid.thickness=.0018/max(world.to_scale().x,.001);solid.offset=0
   garments.append(garment)
  if not garments:raise RuntimeError(f'No {kind} geometry for {avatar}')
  for o in bpy.context.scene.objects:o.select_set(False)
  for o in garments+rigs:o.select_set(True)
  bpy.context.view_layer.objects.active=garments[0]
  path=OUT/f'{avatar}-{kind}.glb'
  bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=False,export_def_bones=False,export_lights=False,export_cameras=False,export_apply=True)
  ledger.append(dict(avatar=avatar,kind=kind,source=str(original.relative_to(ROOT)),sourceSha256=hashlib.sha256(original.read_bytes()).hexdigest(),runtime=str(path.relative_to(ROOT)),sha256=hashlib.sha256(path.read_bytes()).hexdigest(),bytes=path.stat().st_size,sourcePreserved=True,change='Clothing surfaces only, outward padded shell, closed hems, independent fabric material; no animation exported'))
  print('CLOTHING_DONE',avatar,kind,path.stat().st_size,flush=True)
  for o in garments:bpy.data.objects.remove(o,do_unlink=True)
 (SRC/f'{avatar}-source-rig.txt').write_text('\n'.join(b.name for r in rigs for b in r.data.bones))
(SRC/'manifest.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2))
(OUT/'manifest.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2))
