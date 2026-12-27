"""Authored cafe/observatory refinements; production sources, no QA renders."""
import bpy, math, json, sys, importlib.util
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('remodel',Path(__file__).with_name('remodel_journey_interiors.py'))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r);p=r.p
r.OUT=ROOT/'assets-src/blender/public-spaces-v2';r.OUT.mkdir(parents=True,exist_ok=True)

def cafe():
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cafe-v2/sanchaek-cafe-v2.blend'))
 p.M={m.name:m for m in bpy.data.materials}
 meta=json.loads((ROOT/'public/assets/life/cafe.json').read_text())
 # Clear the central entrance-side table, both chairs and its tableware as assemblies.
 for o in list(bpy.context.scene.objects):
  if o.type not in ('MESH','CURVE'):continue
  center=sum((o.matrix_world@Vector(c) for c in o.bound_box),Vector())/8
  if -1.65<center.x<-.30 and -2.5<center.y<-.50 and .015<center.z<1.2:
   bpy.data.objects.remove(o,do_unlink=True)
 meta['colliders']=[c for c in meta['colliders'] if not(-1.65<c['x']<-.30 and .5<c['z']<2.5)]
 # Retain the rear table; widen the primary aisle by placing it closer to the window.
 for o in bpy.context.scene.objects:
  if o.type not in ('MESH','CURVE'):continue
  center=sum((o.matrix_world@Vector(c) for c in o.bound_box),Vector())/8
  if -1.65<center.x<-.30 and -.35<center.y<1.95 and .015<center.z<1.2:o.location.x-=.30
 for c in meta['colliders']:
  if -1.65<c['x']<-.30 and -1.95<c['z']<.35:c['x']-=.30
 # Deep reveals, acoustic battens and coherent entry threshold/porch.
 for y in [-4.85,-2.5,0,2.5,4.85]:p.box('Cafe window reveal',(-3.76,y,1.70),(.24,.12,2.70),'oakLight',.009)
 for y in [-4,-2,0,2,4]:p.box('Cafe ceiling batten',(0,y,3.07),(7.6,.055,.075),'oak',.006)
 p.box('Cafe door threshold',(0,-5.05,.009),(1.3,.34,.018),'cement',.004)
 p.box('Cafe entry porch',(0,-5.6,-.025),(2.5,1.0,.05),'cement',.005)
 p.box('Cafe entry canopy',(0,-5.5,2.98),(2.2,1.0,.08),'black',.008)
 for x in [-1.02,1.02]:p.box('Canopy tie',(x,-5.25,3.04),(.035,.48,.035),'steel',.003)
 # Entry-facing shallow joinery separates clean cups from returns.
 p.box('Clean cup divider',(2.9,3.9,1.20),(.06,.52,.45),'oak',.009)
 for z in [.15,.34,.53]:p.box('Clean cup shelf',(3.55,2.85,z),(.48,.70,.035),'oak',.006)
 for name in ['cement','plaster','linen','olive','oak','oakLight','steel','steelSoft','terrazzo']:
  if name not in p.M:continue
  m=p.M[name];b=m.node_tree.nodes.get('Principled BSDF')
  if not b:continue
  rough={'cement':.84,'plaster':.92,'linen':.96,'olive':.91,'oak':.58,'oakLight':.58,'steel':.36,'steelSoft':.44,'terrazzo':.57}[name]
  for link in list(m.node_tree.links):
   if link.to_socket==b.inputs['Roughness'] and name in ['cement','steel','steelSoft','terrazzo']:m.node_tree.links.remove(link)
  b.inputs['Roughness'].default_value=rough
  for node in m.node_tree.nodes:
   if node.type=='NORMAL_MAP':node.inputs['Strength'].default_value=.23 if 'oak' in name else .12
 meta['lights']=[{'position':[x,2.78,z],'intensity':2.5,'color':[1,.86,.69]} for x,z in [(-1.6,-3.5),(2.2,.7),(2.2,-1.75)]]
 meta['views']=[{'id':'interior','position':[0,1.45,3.9],'target':[-1.7,1.15,-1.4],'fov':.88},{'id':'counter','position':[.25,1.45,1.5],'target':[2.25,1.15,-.6],'fov':.88},{'id':'window','position':[-2.05,1.45,-1.9],'target':[-7.5,1.2,-1.9],'fov':.9}]
 meta['interiorRevision']='cafe-public-spaces-v2'
 r.save('cafe',meta)

def observatory():
 p.init();meta=p.observatory()
 # Narrow mullions, low window bands, and a setback telescope preserve the downward view.
 for o in list(bpy.context.scene.objects):
  n=o.name
  if n.startswith('Stone tile joint'):bpy.data.objects.remove(o,do_unlink=True);continue
  if n.startswith('Observation pier'):o.scale.x=.60
  if n.startswith('Window band') and o.location.z<1:o.location.z=.14;o.scale.z=.56
  if n.startswith('Window sill'):o.location.z=.31;o.scale.y=.58
  if n.startswith('Observation glass'):o.location.z=1.37;o.scale.z=1.13
  if n.startswith('Telescope'):o.location.x+=.45;o.location.y-=.30
  if n.startswith('Viewing bench'):o.location.y-=.20
 # Add slim core slats and a restrained warm light ribbon on the core side, not the glazing.
 for i in range(-16,17):
  a=math.radians(i*2.1);x,y=math.sin(a)*7.18,math.cos(a)*7.18
  ob=p.box('Observation core slat',(x,y,1.30),(.050,.050,2.5),'oak',.004);ob.rotation_euler.z=-a
 for i in range(-6,7):
  a=math.radians(i*5);x,y=math.sin(a)*8.15,math.cos(a)*8.15
  ob=p.box('Observation ceiling light',(x,y,2.77),(.22,.06,.018),'lamp',.003);ob.rotation_euler.z=-a
 # Entrance landing remains flush with the viewing floor.
 p.box('Observation entry threshold',(0,7.98,.009),(1.8,.28,.018),'stone',.003)
 for name,rough in [('stone',.78),('metal',.40),('linen',.96)]:
  m=p.M[name];b=m.node_tree.nodes.get('Principled BSDF')
  for link in list(m.node_tree.links):
   if link.to_socket==b.inputs['Roughness']:m.node_tree.links.remove(link)
  b.inputs['Roughness'].default_value=rough
  if name=='metal':b.inputs['Base Color'].default_value=(.14,.17,.18,1)
 meta['interiorRevision']='observatory-public-spaces-v2'
 meta['lights']=[{'position':[x,2.65,-8.25],'intensity':1.6,'color':[1,.88,.72]} for x in [-2.8,2.8]]
 meta['walkBounds']={'minX':-3.7,'maxX':3.7,'minZ':-11.05,'maxZ':-8.1}
 meta['colliders']=[{'x':3.95,'z':-9.8,'width':.52,'depth':.62}]
 meta['views'][0].update(position=[-.6,1.45,-8.7],target=[0,.5,-18],fov=.86)
 meta['views'][1].update(position=[.45,1.45,-10.75],target=[.45,-100,-220],fov=.82)
 r.save('observatory',meta)

if __name__=='__main__':
 for place in sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['cafe','observatory']:
  (cafe if place=='cafe' else observatory)()
