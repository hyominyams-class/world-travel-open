"""New regional shells retain source skin weights, with expanded face coverage and finished seams.
Generated independently of the old Gangnam coat. Source avatar is read-only.
"""
import bpy,bmesh,hashlib,json
from pathlib import Path
from mathutils import Matrix,Vector
ROOT=Path(__file__).resolve().parents[2];source=ROOT/'public/assets/characters/player-cardigan-hair-v2.glb'
rows=[]
for country,kind,padding,color in [('rwanda','coat',.027,(.29,.36,.25)),('russia','coat',.051,(.18,.28,.36)),('russia','gloves',.0045,(.12,.16,.19))]:
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(source))
 rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
 for rig in rigs:
  rig.animation_data_clear()
  for bone in rig.pose.bones:bone.matrix_basis=Matrix.Identity(4)
 bpy.context.view_layer.update()
 garments=[];source_meshes=[o for o in bpy.context.scene.objects if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)]
 mat=bpy.data.materials.new(country+' '+kind+' fabric');mat.use_nodes=True;p=mat.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=.92
 for original in source_meshes:
  ob=original.copy();ob.data=original.data.copy();bpy.context.collection.objects.link(ob);ob.name=country+' woman '+kind
  names={g.index:g.name.split(':')[-1] for g in ob.vertex_groups};world=ob.matrix_world.copy();inverse=world.inverted().to_3x3();normals=world.inverted().transposed().to_3x3();selected=set()
  for v in ob.data.vertices:
   weights={names.get(g.group,''):g.weight for g in v.groups};hand=sum(w for n,w in weights.items() if 'Hand' in n);body=sum(w for n,w in weights.items() if any(k in n for k in ['Spine','Arm','Shoulder','Hips']));head=sum(w for n,w in weights.items() if 'Head' in n or 'Neck' in n);pt=world@v.co
   keep=hand>.28 if kind=='gloves' else body>.28 and hand<.55 and head<.55 and pt.z>.79
   if keep:selected.add(v.index)
  bm=bmesh.new();bm.from_mesh(ob.data);bm.verts.ensure_lookup_table();bm.faces.ensure_lookup_table()
  # Include intersecting boundary faces rather than discarding them, then one ring of seam allowance.
  faces={f for f in bm.faces if any(v.index in selected for v in f.verts)}
  vertices={v for f in faces for v in f.verts};faces.update(f for v in vertices for f in v.link_faces)
  bmesh.ops.delete(bm,geom=[f for f in bm.faces if f not in faces],context='FACES')
  loose=[v for v in bm.verts if not v.link_faces]
  if loose:bmesh.ops.delete(bm,geom=loose,context='VERTS')
  # Weld the source UV seams before offsetting: duplicated vertices can have
  # different normals and otherwise split apart into visible holes.
  bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00015/max(world.to_scale().x,.001))
  bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
  bm.normal_update()
  for v in bm.verts:
   normal=normals@v.normal
   if normal.length:v.co+=inverse@(normal.normalized()*padding)
  if kind=='coat':
   for _ in range(3):bmesh.ops.smooth_vert(bm,verts=list(bm.verts),factor=.42,use_axis_x=True,use_axis_y=True,use_axis_z=True)
   plane=world.inverted()@Vector((0,0,1.43));normal=world.to_3x3().transposed()@Vector((0,0,1))
   bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),plane_co=plane,plane_no=normal,dist=.00001,clear_outer=True,clear_inner=False)
  bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
  if not ob.data.polygons:bpy.data.objects.remove(ob,do_unlink=True);continue
  ob.data.materials.clear();ob.data.materials.append(mat)
  for f in ob.data.polygons:f.material_index=0;f.use_smooth=True
  solid=ob.modifiers.new('Closed seam thickness','SOLIDIFY');solid.thickness=.002/max(world.to_scale().x,.001);solid.offset=-1;solid.use_even_offset=False
  garments.append(ob)
 if not garments:raise RuntimeError('No garment')
 for ob in bpy.context.scene.objects:ob.select_set(False)
 for ob in garments+rigs:ob.select_set(True)
 bpy.context.view_layer.objects.active=garments[0]
 out=ROOT/'public/assets'/country/'clothing';out.mkdir(parents=True,exist_ok=True)
 src=ROOT/'assets-src/blender'/country;src.mkdir(parents=True,exist_ok=True)
 bpy.ops.wm.save_as_mainfile(filepath=str(src/f'woman-{kind}-v2.blend'))
 path=out/f'woman-{kind}.glb';bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_animations=False,export_def_bones=False,export_lights=False,export_cameras=False,export_apply=True)
 rows.append({'country':country,'kind':kind,'source':str(source.relative_to(ROOT)),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'runtime':str(path.relative_to(ROOT)),'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,'paddingM':padding,'qa':'pending pose/contact browser inspection','sourcePreserved':True})
 print('REGIONAL_CLOTHING',country,kind,path.stat().st_size,flush=True)
(ROOT/'data/sources/new-map-clothing-v1.json').write_text(json.dumps({'version':2,'items':rows},indent=2)+'\n')
