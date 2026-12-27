"""Replace only the exterior backdrop, preserving the cafe's existing light UVs."""
import bpy,bmesh,json,sys
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
v4='--myeongdong-v3' in sys.argv
revision='cafe-street-v4' if v4 else 'cafe-street-v3'
md='myeongdong-street-v3' if v4 else 'myeongdong-frontage-v2'
OUT=ROOT/'public/assets/life'/revision;OUT.mkdir(parents=True,exist_ok=True);SRC=ROOT/'assets-src/blender'/revision;SRC.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/public-spaces-v2/cafe-lit.blend'))
removed=0
for o in list(bpy.context.scene.objects):
 if o.type!='MESH':continue
 bm=bmesh.new();bm.from_mesh(o.data)
 faces=[f for f in bm.faces if (o.matrix_world@f.calc_center_median()).x< -4.18]
 removed+=len(faces);bmesh.ops.delete(bm,geom=faces,context='FACES');bm.to_mesh(o.data);bm.free()
rooms=json.loads((ROOT/'public/assets/life'/md/'production.json').read_text())['rooms'];indices=[4,5,6,7] if v4 else [r['id']for r in rooms if r['side']==-1][:4]
source=ROOT/'assets-src/blender'/md/'myeongdong-lit.blend'
prefixes=tuple(f'MD {i:02d} 'for i in indices)
with bpy.data.libraries.load(str(source),link=False)as(a,b):b.objects=[n for n in a.objects if n.startswith(prefixes)]
for ob in b.objects:
 if ob:bpy.context.scene.collection.objects.link(ob)
bpy.context.view_layer.update()
signs=[];centres=[-9,-3,3,9];keys=['life.place.cafe','life.street.bakery','life.shop.books','life.shop.beauty']
for i,z in zip(indices,centres):
 r=rooms[i];dx=-10+r['front'];dy=-z+r['z']
 for o in b.objects:
  if not o or not o.name.startswith(f'MD {i:02d} '):continue
  world=o.matrix_world.copy();world.translation+=Vector((dx,dy,0));o.parent=None;o.matrix_world=world
 if v4:
  mdmeta=json.loads((ROOT/'public/assets/life/myeongdong.json').read_text())
  shopkeys={r['messageKey']}|{'life.md.tenant.'+t['id'] for t in json.loads((ROOT/'assets-src/blender/myeongdong-street-v3/design.json').read_text())['tenants'] if t['shop']==i}
  for sign in mdmeta['signs']:
   if sign['key'] in shopkeys:
    signs.append(dict(sign,position=[sign['position'][0]+dx,sign['position'][1],sign['position'][2]+z-r['z']]))
 else:
  signs.append(dict(position=[-9.681,3.38,z],key=keys[indices.index(i)],side=-1,width=r['width']-.46,height=.51,color='#f0e4d0',background='#29483f'))
bpy.context.view_layer.update()
points=[o.matrix_world@Vector(c)for o in b.objects if o for c in o.bound_box]
bounds=[[min(v[i]for v in points),max(v[i]for v in points)]for i in range(3)]
assert bounds[0][1]<-8.5 and bounds[0][0]>-20 and bounds[1][0]>-20 and bounds[1][1]<20, bounds
print('CAFE_FRONTAGE_BOUNDS',bounds,flush=True)
# Exterior paving is a new mesh; it must not sample the old interior light atlas.
m=bpy.data.materials.new('Cafe street paving');m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(.28,.30,.29,1);p.inputs['Roughness'].default_value=.72
bpy.ops.mesh.primitive_cube_add(size=1,location=(-7.1,0,-.095));o=bpy.context.object;o.name='Cafe exterior pavement';o.dimensions=(6.2,34,.15);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'cafe-street.blend'))
bpy.ops.export_scene.gltf(filepath=str(SRC/'uncompressed.glb'),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False)
meta=json.loads((ROOT/'public/assets/life/cafe.json').read_text());meta.update(glb='/assets/life/'+revision+'/cafe.glb',signs=signs,streetFrontageRevision=revision,frontageBake=dict(texture='/assets/life/'+md+'/irradiance-clean.png',scale=json.loads((ROOT/'public/assets/life'/md/'bake.json').read_text())['scale']))
(SRC/'cafe.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));(OUT/'production.json').write_text(json.dumps(dict(removedExteriorFaces=removed,shopSources=indices,interiorUVs='retained',scope='Fictional opposite shops; indoor meshes and gameplay positions retained'),indent=2));print('CAFE_STREET_READY',removed,flush=True)
