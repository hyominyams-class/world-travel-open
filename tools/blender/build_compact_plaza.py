"""Compress walking intervals while retaining eye height and nearby prop dimensions."""
import bpy,json,math,importlib.util
from pathlib import Path
from mathutils import Vector
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'assets-src/blender/cityhall/versions/seoul_plaza-before-grass.blend'))
def wx(x):return 5+(x-5)*.78
def wz(z):return z if z<=20 else 20+(z-20)*.48
def warp(p):return Vector((wx(p.x),-wz(-p.y),p.z))
for o in list(bpy.context.scene.objects):
 if o.type not in ('MESH',):
  bpy.data.objects.remove(o,do_unlink=True);continue
 o.data=o.data.copy();inv=o.matrix_world.inverted();vs=o.data.vertices
 if o.name.startswith(('TREE_','GEN_40','ART_')) or 'Entry_' in o.name:
  # Per connected piece transform keeps seats, tree trunks, door widths and sign proportions intact.
  parents=list(range(len(vs)))
  def root(i):
   while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
   return i
  for e in o.data.edges:
   a,b=e.vertices;parents[root(a)]=root(b)
  groups={}
  for v in vs:groups.setdefault(root(v.index),[]).append(v)
  # A tree's leaves must follow its trunk as one assembly, so tree transform uses its whole centre.
  if o.name.startswith('TREE_'):
   origin=o.matrix_world.translation.copy();d=warp(origin)-origin
   for v in vs:v.co=inv@(o.matrix_world@v.co+d)
  else:
   for group in groups.values():
    c=sum((o.matrix_world@v.co for v in group),Vector())/len(group);d=warp(c)-c
    for v in group:v.co=inv@(o.matrix_world@v.co+d)
 else:
  for v in vs:v.co=inv@warp(o.matrix_world@v.co)
 o.data.update()
# Add a small fictional rain shelter/shop, on the western walking edge.
spec=importlib.util.spec_from_file_location('p',Path(__file__).with_name('build_life_places.py'));p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
# Use existing source materials where possible, new shell uses simple unbranded colours.
for n,c,r,mt in [('wall',(.70,.69,.63),.8,0),('sage',(.18,.25,.21),.55,0),('metal',(.46,.49,.48),.3,.7),('dark',(.04,.06,.06),.4,0),('lamp',(1,.82,.52),.3,0),('stone',(.59,.61,.59),.75,0)]:p.material(n,c,r,mt)
p.M['lamp'].node_tree.nodes.get('Principled BSDF').inputs['Emission Color'].default_value=(1,.82,.52,1)
p.M['lamp'].node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=2
x=-38.5;y=-35.4
p.box('Fictional shop shell',(x,y,1.5),(3.2,5.3,3),'wall',.025)
p.box('Recessed shop glazing',(-36.87,y,1.4),(.025,4.8,2.6),'dark',.01)
for yy in [y-2.3,y,y+2.3]:p.box('Shop frame',(-36.79,yy,1.4),(.12,.065,2.8),'metal',.008)
p.box('Shop sign',(-36.67,y,2.95),(.18,5.2,.55),'sage',.012)
p.box('Rain canopy',(-35.75,y,2.58),(2.3,5.6,.1),'metal',.018)
p.box('Canopy light',(-35.9,y,2.51),(.07,4.5,.025),'lamp')
for yy in [y-2.6,y+2.6]:p.cyl('Canopy post',(-34.75,yy,1.3),.035,2.6,'metal')
p.tube('Door handle',[(-36.72,y+.25,.95),(-36.57,y+.25,1.02),(-36.57,y+.25,1.38),(-36.72,y+.25,1.45)],.019,'metal')
# Bus shelter marks one clear return point; no operational route number or external transit branding.
rx=36.2;ry=-82.4
p.box('Return shelter roof',(rx+1.8,ry,2.5),(2.8,3.4,.12),'sage',.02)
for yy in [ry-1.55,ry+1.55]:p.box('Return shelter post',(rx+3,yy,1.3),(.07,.07,2.6),'metal')
p.box('Return shelter bench',(rx+2.3,ry,.48),(.48,2.4,.08),'stone',.025)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets-src/blender/life/cityhall.blend'))
old=meshopt.EXP_FILTER_BITS
try:
 meshopt.EXP_FILTER_BITS=20;bpy.ops.export_scene.gltf(filepath=str(OUT/'cityhall.glb'),export_format='GLB',export_yup=True,export_apply=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=old
m=json.loads((ROOT/'public/assets/journey/cityhall.json').read_text())
def wp(v):return [wx(v[0]),v[1],wz(v[2])]
for r in m['colliders']:
 lo=wz(r['z']-r['depth']/2);hi=wz(r['z']+r['depth']/2)
 r.update(x=wx(r['x']),z=(lo+hi)/2,width=r['width']*.78,depth=hi-lo)
for poly in m['collisionPolygons']:poly['ring']=[[wx(v[0]),wz(v[1])] for v in poly['ring']]
plaza=json.loads((ROOT/'data/processed/geo/cityhall/scene-input.json').read_text())['landmarks']['plaza']['rings'][0]
m['navObstacles']=[{'ring':[[wx(v[0]),wz(-v[1])] for v in plaza]}]
m['colliders'] += [{'x':-38.5,'z':35.4,'width':3.2,'depth':5.3}]
m['walkBounds']={'minX':-44,'maxX':60,'minZ':15.5,'maxZ':89}
m['spawn']=wp([55,1.67,121]);m['lookAt']=wp([-4,8,5]);m['glb']='/assets/life/cityhall.glb'
m['views']=[{'id':'plaza','position':m['spawn'],'target':m['lookAt'],'fov':1.1},{'id':'library','position':wp([-11,1.67,39]),'target':wp([-4,5,4]),'fov':1.0},{'id':'shop','position':[-30,1.67,38],'target':[-37,1.4,35.4],'fov':1.0}]
m['viewpoints']=[];m['spawns']={};m['interactions']=[];m['source']['compression']={'x':.78,'zBeyond20':.48,'reason':'Shorter walks between facilities; door and furniture pieces preserve dimensions; fictional shop and return shelter'}
(OUT/'cityhall.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
print('COMPACT_PLAZA_READY',m['spawn'],flush=True)
