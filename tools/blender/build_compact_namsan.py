"""Short, shaded summit approach and corrected single-drum tower silhouette."""
import bpy,math,json,random,importlib.util
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];R=random.Random(913)
spec=importlib.util.spec_from_file_location('p',Path(__file__).with_name('build_life_places.py'));p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/journey/namsan.blend'))
for o in list(bpy.context.scene.objects):
 if o.type in ('FONT','LIGHT','CAMERA') or any(n in o.name for n in ['NamsanTower','TowerBase','TowerRings','MainTrail','RouteSigns']):bpy.data.objects.remove(o,do_unlink=True)
 elif o.name.startswith(('DECIDUOUS_LEAVES','DECIDUOUS_BRANCHES')) and (abs(o.location.x)>115 or not -285<o.location.y<-80):
  # A short summit visit never sees the full 700m legacy forest. Keep only its nearby context.
  bpy.data.objects.remove(o,do_unlink=True)
p.M={m.name:m for m in bpy.data.materials}
for name,c,rough,metal in [('SummitStone',(.47,.49,.44),.87,0),('SummitGrout',(.24,.27,.24),.93,0),('Shaft',(.72,.72,.66),.62,0),('ObservationGlass',(.10,.19,.22),.27,.38),('TowerMetal',(.47,.51,.51),.35,.7),('Bark',(.20,.16,.10),.92,0),('Evergreen',(.065,.14,.09),.86,0),('AntennaRed',(.49,.13,.08),.57,.15)]:p.material(name,c,rough,metal)
for i in range(5):p.material('DECIDUOUS_LEAVES_'+str(i),(.12+i*.024,.23+i*.026,.105+i*.008),.83)
p.material('TowerLamp',(.75,.83,1),.25);bs=p.M['TowerLamp'].node_tree.nodes.get('Principled BSDF');bs.inputs['Emission Color'].default_value=(.6,.75,1,1);bs.inputs['Emission Strength'].default_value=1
# Re-project close ground textures in metres; the legacy UV scale caused visible striping.
for o in bpy.context.scene.objects:
 if o.type=='MESH' and any(n in o.name for n in ['NamsanGround','TowerPlaza']):
  o.data=o.data.copy();uv=o.data.uv_layers.active or o.data.uv_layers.new()
  for loop in o.data.loops:
   v=o.matrix_world@o.data.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(v.x/1.5,v.y/1.5)
  if 'NamsanGround' in o.name:
   mat=p.material('Summit forest floor',(.38,.42,.24),.96);tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(ROOT/'public/assets/cityhall/seoul-turf-basecolor.jpg'));mat.node_tree.links.new(tex.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color']);o.data.materials.clear();o.data.materials.append(mat)
  else:o.data.materials.clear();o.data.materials.append(p.M['SummitStone'])
def height(z):return (-280-z)*-.095
# Connector meets the existing summit plaza at z142. Metre-wide slab joints stay restrained.
for z in range(110,144):
 x=16-(z-118)*.16;y=-z
 for j in range(-4,4):
  o=p.box('Approach paving',(x+j+.5,y,height(z)+.145),(.989,.989,.05),'SummitStone',.004);o.rotation_euler.x=-math.atan(.095)
 for side in [-1,1]:p.box('Path edging',(x+side*4.13,y,height(z)+.19),(.19,.99,.10),'SummitStone',.008)
for z in range(115,146,7):
 x=16-(z-118)*.16
 for side in [-1,1]:
  xx=x+side*4.8;p.cyl('Safety post',(xx,-z,height(z)+.65),.025,1.2,'TowerMetal',16)
  p.tube('Safety rail',[(xx,-z,height(z)+1.23),(xx-side*.08,-z-7,height(z+7)+1.23)],.022,'TowerMetal')
# Dense nearby foliage frames the short uphill. Original distant forest remains the background.
trunk_colliders=[]
for side in [-1,1]:
 for z in [109,119,130,141,151]:
  x=16-(min(z,142)-118)*.16+side*R.uniform(6.7,9);y=-z;base=height(z);h=R.uniform(7.5,11)
  trunk_colliders.append({'x':x,'z':z,'width':.42,'depth':.42})
  p.tube('Tree trunk',[(x,y,base),(x+.15,y-.1,base+h*.6),(x-.20,y+.2,base+h)],.14,'Bark')
  for i in range(6):
   a=i*2.399;r=R.uniform(1.4,2.7);xx=x+math.cos(a)*r;yy=y+math.sin(a)*r;zz=base+h-R.uniform(0,2)
   p.tube('Tree branch',[(x,y,base+h*.55),(xx*.6+x*.4,yy*.6+y*.4,zz-.7),(xx,yy,zz)],.055,'Bark')
   # 32-segment smooth canopy lobes instead of flattened cartoon caps.
   o=p.sphere('DECIDUOUS_LEAVES',(xx,yy,zz),(R.uniform(1.8,2.5),R.uniform(1.7,2.4),R.uniform(1.25,1.9)),'DECIDUOUS_LEAVES_'+str(i%5))
   for v in o.data.vertices:v.co*=1+.08*math.sin(v.co.x*8+v.co.y*6+v.co.z*11)
# Low plinth, long uninterrupted shaft, one main glazed observation assembly.
base=49.875;center=(0,-245,base)
profile=[(7,0),(7,3),(5.0,5),(3.8,122),(5.7,130),(12.5,135),(12.5,149),(11.8,151),(6,154),(4,169),(2.2,181),(.7,214),(.15,236.7)]
for i in range(len(profile)-1):
 a,b=profile[i:i+2];mat='ObservationGlass' if 135<=a[1]<149 else 'TowerMetal' if a[1]>=154 else 'Shaft'
 p.lathe('N Seoul Tower',center,[a,b],mat,96)
for z,r in [(130,5.9),(135,12.65),(149,12.65),(151,11.95)]:p.cyl('Observation rim',(0,-245,base+z),r,.32,'Shaft',96)
for i in range(56):
 a=i/56*math.tau;x=math.cos(a)*12.54;y=-245+math.sin(a)*12.54;p.tube('Observation mullion',[(x,y,base+135.4),(x,y,base+148.7)],.065,'TowerMetal')
for z in [135.3,149.3]:p.lathe('Tower light ring',(0,-245,base+z),[(12.68,0),(12.68,.10)],'TowerLamp',96)
for z in range(183,230,7):p.cyl('Mast segment',(0,-245,base+z),max(.22,2.2-(z-181)*.041),2.8,'AntennaRed' if z%2 else 'Shaft',32)
# Keep seasonal leaf identity after material batching.
for o in bpy.context.scene.objects:
 if o.type=='MESH' and 'DECIDUOUS_LEAVES' in o.name and o.data.materials:
  m=o.data.materials[0]
  if not m.name.startswith('DECIDUOUS_LEAVES'):
   clone=p.M.get('DECIDUOUS_LEAVES_'+m.name)
   if not clone:clone=m.copy();clone.name='DECIDUOUS_LEAVES_'+m.name;p.M[clone.name]=clone
   o.data=o.data.copy();o.data.materials[0]=clone
meta=json.loads((ROOT/'public/assets/journey/namsan.json').read_text());meta['glb']='/assets/life/namsan.glb';meta['walkBounds']={'minX':-46,'maxX':46,'minZ':112,'maxZ':220};meta['spawn']=[16,height(118)+.17+1.45,118];meta['lookAt']=[13,height(142)+2,142];meta['source']['compactApproach']='Authored 34m forest connector into summit plaza, about 93m from spawn to tower access; not a measured trail replica.'
meta['colliders']+=trunk_colliders
meta['navObstacles']=[{'ring':[[-46,112],[12.96,112],[8.16,142],[-46,142]]},{'ring':[[20.96,112],[46,112],[46,142],[16.16,142]]}]
p.export('namsan',meta)
