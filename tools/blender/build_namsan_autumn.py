"""Image-guided autumn summit landscape; keep the existing route and tower.
blender --background --python-exit-code 1 --python tools/blender/build_namsan_autumn.py
"""
import bpy, math, json, random, importlib.util
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('places',Path(__file__).with_name('build_life_places.py'))
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
R=random.Random(930)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/life/namsan.blend'))
for o in list(bpy.context.scene.objects):
 if o.type in ('FONT','LIGHT','CAMERA') or o.name.startswith(('DECIDUOUS_','GEN_EVERGREEN_','GEN_AUTUMN_','GEN_SPRING_','Tree trunk','Tree branch','GEN_40_RoutePosts','ART_signs')):
  bpy.data.objects.remove(o,do_unlink=True)
p.M={m.name:m for m in bpy.data.materials}
def mat(name,color,rough=.88):return p.material(name,color,rough)
mat('NamsanLeafGold',(.94,.52,.085));mat('NamsanLeafCopper',(.79,.255,.04));mat('NamsanLeafAmber',(.96,.66,.14));mat('NamsanLeafRed',(.49,.105,.025))
mat('Namsan Bark',(.22,.145,.082));mat('Namsan autumn soil',(.245,.19,.115));mat('AUTUMN_LITTER warm',(.70,.30,.045));mat('Namsan dried grass',(.43,.31,.16))
bark=p.M['Namsan Bark'];tex=bark.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/'assets-src/textures/cc0/scenery-kit-v1/Bark012_1K-JPG_Color.jpg'),check_existing=True);bark.node_tree.links.new(tex.outputs['Color'],bark.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
stone=p.M['SummitStone'];stone.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.61,.54,.425,1)
tex=stone.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/'assets-src/textures/cc0/cafe-v2/light-microcement/Concrete048_1K-JPG_Color.jpg'),check_existing=True)
mix=stone.node_tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.38;mix.inputs[2].default_value=(.82,.72,.55,1);stone.node_tree.links.new(tex.outputs['Color'],mix.inputs[1]);stone.node_tree.links.new(mix.outputs[0],stone.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
# glTF supports image + base factor. Set the factor explicitly as well.
stone.node_tree.links.remove(next(l for l in list(stone.node_tree.links) if l.to_node==stone.node_tree.nodes.get('Principled BSDF') and l.to_socket.name=='Base Color'))
stone.node_tree.links.new(tex.outputs['Color'],stone.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
stone.diffuse_color=(.80,.72,.60,1)
def ground(z):return .17+(280+z)*.095
def center(z):return 16-(min(z,142)-118)*.16
# The distant ground remains; the walkable shoulders become continuous beds.
for o in bpy.context.scene.objects:
 if o.type=='MESH' and 'NamsanGround' in o.name:
  o.data=o.data.copy();o.data.materials.clear();o.data.materials.append(p.M['Namsan autumn soil'])
  layer=o.data.uv_layers.active or o.data.uv_layers.new()
  for loop in o.data.loops:
   v=o.matrix_world@o.data.vertices[loop.vertex_index].co;layer.data[loop.index].uv=(v.x/2,v.y/2)
 if o.type=='MESH' and ('Approach paving' in o.name or 'TowerPlaza' in o.name):p.uv(o,.65)
for side in [-1,1]:
 verts=[]
 for z in range(110,144):
  x=center(z)+side*5.8
  verts.extend([(x-side*1.5,-z,ground(z)-.03),(x+side*2.6,-z,ground(z)-.03)])
 faces=[(i*2,i*2+1,i*2+3,i*2+2) for i in range(33)]
 p.mesh('Autumn planted shoulder',verts,faces,'Namsan autumn soil');

trunks=[]
trees=[]
for side in [-1,1]:
 for i,z in enumerate([111,123,136,150,166,183,201,216]):
  x=center(z)+side*R.uniform(6.2,8.4);trees.append((x,z,R.uniform(7.2,10.5),R.uniform(3,4.2),['NamsanLeafGold','NamsanLeafCopper','NamsanLeafAmber','NamsanLeafGold'][i%4],True))
for i,(x,z) in enumerate([(-18,157),(31,158),(-27,179),(34,190),(-24,210),(33,215),(-38,136),(42,144),(-40,181),(45,208),(-22,232),(25,235)]):
 trees.append((x,z,R.uniform(8,12),R.uniform(3.5,5),['NamsanLeafAmber','NamsanLeafCopper','NamsanLeafRed'][i%3],False))
# Shared runtime tree meshes own foliage and branches. Preserve editable linked
# instances in the landscape source, but avoid duplicating them in the GLB.
placements=[]
for i,(x,z,h,r,name,near) in enumerate(trees):
 gold=i%3!=1;asset='fan-leaf-tree' if gold else 'multi-stem-tree';scale=h/(5.8 if gold else 5.35)
 placements.append({'asset':asset,'x':round(x,4),'z':z,'scale':round(scale,4),'yaw':round((i*2.399)%(math.tau),4),'radius':140,'collider':{'width':.5,'depth':.5}})
 trunks.append({'x':x,'z':z,'width':.50,'depth':.50})
(ROOT/'src/life/namsanTrees.generated.json').write_text(json.dumps(placements,indent=2)+'\n')
# Restrained leaf litter is clustered beside the route, never a solid ground blanket.
verts=[];faces=[]
for j in range(1800):
 z=R.uniform(112,211);side=-1 if j%2 else 1;x=center(z)+side*R.uniform(3.3,7.2) if z<142 else R.choice([-1,1])*R.uniform(17,35)
 at=len(verts);size=R.uniform(.05,.11);a=R.random()*math.tau
 for dx,dy in [(0,-1),(-.55,0),(0,1),(.55,0)]:verts.append((x+(dx*math.cos(a)-dy*math.sin(a))*size,-z+(dx*math.sin(a)+dy*math.cos(a))*size,ground(z)+.014))
 faces.extend([(at,at+1,at+2),(at,at+2,at+3)])
p.mesh('Autumn edge leaves',verts,faces,'AUTUMN_LITTER warm')
for z in [115,128,140,167,190,209]:
 for side in [-1,1]:
  x=center(z)+side*(5.2 if z<143 else 8.6)
  for j in range(18):
   a=j*2.399;length=R.uniform(.28,.58);xx=x+R.uniform(-.38,.38);yy=-z+R.uniform(-.4,.4);base=ground(z)
   p.mesh('Quiet dry grass',[(xx-.025,yy,base),(xx+.025,yy,base),(xx+math.cos(a)*length*.38,yy+math.sin(a)*length*.38,base+length)],[(0,1,2)],'Namsan dried grass')

meta=json.loads((ROOT/'public/assets/life/namsan.json').read_text())
meta['glb']='/assets/life/namsan-autumn-v1/namsan.glb'
meta['sceneryAssets']={'fan-leaf-tree':'/assets/life/namsan-autumn-v1/golden-ginkgo.glb','multi-stem-tree':'/assets/life/namsan-autumn-v1/copper-maple.glb'};meta['sceneryLods']={'fan-leaf-tree':'/assets/life/namsan-autumn-v1/golden-ginkgo-lod.glb','multi-stem-tree':'/assets/life/namsan-autumn-v1/copper-maple-lod.glb'};meta['sceneryRevision']='namsan-autumn-v1';meta['source']['autumnDesign']='Authored landscape based on current game composition and ImageGen target-v1; not a measured reconstruction.'
meta['colliders']=[v for v in meta['colliders'] if not ((abs(v['width']-.42)<.001 and abs(v['depth']-.42)<.001 and 109<=v['z']<=151) or (abs(v['width']-.50)<.001 and abs(v['depth']-.50)<.001 and 109<=v['z']<=235))]
p.OUT=ROOT/'public/assets/life/namsan-autumn-v1';p.SRC=ROOT/'assets-src/blender/namsan-autumn-v1';p.OUT.mkdir(parents=True,exist_ok=True);p.SRC.mkdir(parents=True,exist_ok=True)
instances=[]
for asset in ['golden-ginkgo','copper-maple']:
 file=p.SRC/(asset+'.blend')
 if not file.exists():continue
 with bpy.data.libraries.load(str(file),link=False) as (available,loaded):loaded.collections=[asset]
 collection=loaded.collections[0]
 for i,placement in enumerate(placements):
  if (placement['asset']=='fan-leaf-tree')!=(asset=='golden-ginkgo'):continue
  o=bpy.data.objects.new('Shared '+asset+' '+str(i),None);bpy.context.scene.collection.objects.link(o);o.instance_type='COLLECTION';o.instance_collection=collection;o.location=(placement['x'],-placement['z'],ground(placement['z']));o.rotation_euler.z=-placement['yaw'];o.scale=(placement['scale'],)*3;instances.append(o)
p.export('namsan',meta,lambda:[bpy.data.objects.remove(o,do_unlink=True) for o in instances])
(ROOT/'public/assets/life/namsan.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
report={'revision':'namsan-autumn-v1','trees':len(trees),'sharedTreePrototypes':2,'target':'assets-src/concepts/namsan-autumn-v1/target-v1.png','seed':930,'routePreserved':True}
(ROOT/'reports/NAMSAN_AUTUMN_V1.json').write_text(json.dumps(report,indent=2)+'\n')
print('AUTUMN_DESIGN',json.dumps(report),flush=True)
