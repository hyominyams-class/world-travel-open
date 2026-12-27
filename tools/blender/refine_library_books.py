"""Authored book-face UV revision. Retains room geometry, LightUV and original source."""
import bpy, json, re
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'assets-src/blender/library-books-v3';OUT.mkdir(parents=True,exist_ok=True)
PUBLIC=ROOT/'public/assets/life/library-books-v3';PUBLIC.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/library-space-v2/library.blend'))
spines=bpy.data.images.load(str(ROOT/'public/assets/travel/book-spines.webp'));covers=bpy.data.images.load(str(ROOT/'public/assets/travel/book-covers.webp'))
for im in [spines,covers]:im.pack()
def art_material(original,name,image):
 m=original.copy();m.name=name;bs=m.node_tree.nodes.get('Principled BSDF')
 for link in list(m.node_tree.links):
  if link.to_node==bs and link.to_socket.name=='Base Color':m.node_tree.links.remove(link)
 tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
 uv=m.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map='UVMap';m.node_tree.links.new(uv.outputs['UV'],tex.inputs['Vector']);m.node_tree.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
 bs.inputs['Roughness'].default_value=.83
 return m
edges=[0,90,175,258,352,435,509,595,681,764,845,937,1019,1104,1181,1275,1361,1444,1537,1628,1714,1818,1915,2003,2079]
faces=0
for ob in list(bpy.context.scene.objects):
 if ob.type!='MESH':continue
 mesh=ob.data;original=mesh.materials[0] if mesh.materials else None
 if not original:continue
 if ob.name.startswith('Library bound volumes Cloth binding'):
  # Original builder emits consecutive six-face cubes: left cover, right cover, spine.
  assert len(mesh.polygons)%18==0,ob.name
  uv=mesh.uv_layers[0];uv.name='UVMap'
  si=len(mesh.materials);mesh.materials.append(art_material(original,original.name+' spine art',spines))
  ci=len(mesh.materials);mesh.materials.append(art_material(original,original.name+' cover art',covers))
  for polygon in mesh.polygons:
   cube=polygon.index//6;part=cube%3;face=polygon.index%6;book=cube//3
   if not (part==2 and face==2 or part==0 and face==5 or part==1 and face==3):continue
   polygon.material_index=si if part==2 else ci
   if part==2:
    col=(book+int(re.search(r'(\d+)',original.name).group(1))*7)%24;x0=(edges[col]+7)/2172;x1=(edges[col+1]-7)/2172;y0=.04;y1=.96
   else:
    col=book%8;x0=(col%4)/4+.008;x1=(col%4+1)/4-.008;y0=1-(col//4+1)/2+.015;y1=1-col//4/2-.015
   for loop,point in zip(polygon.loop_indices,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]):uv.data[loop].uv=point
   faces+=1
 elif re.match(r'book[0-7]$',original.name) and 'cover' in ob.name:
  i=int(original.name[-1]);uv=mesh.uv_layers[0];uv.name='UVMap';slot=len(mesh.materials);mesh.materials.append(art_material(original,'Display front art '+str(i),covers))
  # Covers retain plain edges/back; only the outward large face receives illustration.
  front=ob.name.endswith('cover') or '.00' not in ob.name
  for poly in mesh.polygons:
   if poly.normal.y>-.9:continue
   poly.material_index=slot
   xs=[mesh.vertices[v].co.x for v in poly.vertices];zs=[mesh.vertices[v].co.z for v in poly.vertices]
   for loop in poly.loop_indices:
    v=mesh.vertices[mesh.loops[loop].vertex_index].co;u=(v.x-min(xs))/max(.001,max(xs)-min(xs));w=(v.z-min(zs))/max(.001,max(zs)-min(zs))
    uv.data[loop].uv=((i%4)/4+.008+u*(.25-.016),1-(i//4+1)/2+.015+w*(.5-.03))
   faces+=1
 if 'cover emblem' in ob.name or 'cover rule' in ob.name:bpy.data.objects.remove(ob,do_unlink=True)
# Preserve grain/normal maps while separating floor, linen and paper response.
for m in bpy.data.materials:
 if not m.use_nodes:continue
 bs=m.node_tree.nodes.get('Principled BSDF')
 if not bs:continue
 if m.name=='Library linen':bs.inputs['Base Color'].default_value=(.30,.36,.22,1)
 if m.name in ('paper','Page edges'):bs.inputs['Base Color'].default_value=(.80,.76,.65,1);bs.inputs['Roughness'].default_value=.95
 if m.name=='Library oak dark':bs.inputs['Base Color'].default_value=(.35,.235,.125,1);bs.inputs['Roughness'].default_value=.67
 if m.name=='wall':bs.inputs['Base Color'].default_value=(.78,.73,.62,1)
 if m.name=='Library honed floor':bs.inputs['Roughness'].default_value=.62
for ob in bpy.context.scene.objects:
 if ob.type=='MESH' and ob.data.uv_layers:ob.data.uv_layers.active_index=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'library.blend'))
bpy.ops.export_scene.gltf(filepath=str(PUBLIC/'library.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False)
(OUT/'authored-faces.json').write_text(json.dumps({'authoredArtFaces':faces,'source':'library-space-v2/library.blend','lighting':'rebaked with bake_life_interiors.py'},indent=2))
assert faces>1000, f'Expected authored book faces, got {faces}'
meta=json.loads((ROOT/'public/assets/life/library.json').read_text());meta['interiorRevision']='library-books-v3';(OUT/'library.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
print('AUTHORED_BOOK_FACES',faces,flush=True)
