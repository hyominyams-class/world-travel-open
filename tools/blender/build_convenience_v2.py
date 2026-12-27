"""CU/GS25 photo study -> imagegen target -> authored walkable shop, metres.
Reference photos/target are never embedded in the distributable model.
"""
import bpy,math,json,random,importlib.util
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life/convenience-v2';OUT.mkdir(parents=True,exist_ok=True)
SRC=ROOT/'assets-src/blender/convenience-v2';SRC.mkdir(parents=True,exist_ok=True)
spec=importlib.util.spec_from_file_location('geometry',Path(__file__).with_name('build_seoul.py'));g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
bpy.ops.wm.read_factory_settings(use_empty=True);R=random.Random(919)
for name,c,r,metal,e in [('wall',(.76,.77,.74),.86,0,0),('floor',(.46,.47,.44),.62,0,0),('grout',(.28,.30,.29),.9,0,0),('charcoal',(.036,.046,.051),.52,.15,0),('shelf',(.55,.59,.58),.46,.4,0),('oak',(.56,.40,.24),.65,0,0),('teal',(.025,.27,.30),.6,0,0),('paper',(.89,.86,.75),.82,0,0),('rubber',(.035,.043,.044),.95,0,0),('lamp',(.93,.96,1),.3,0,2.4),('screen',(.12,.30,.32),.45,0,.4),('water',(.17,.41,.49),.26,.15,0)]:g.material('CV '+name,c,r,metal,emission=e)
for i,c in enumerate([(.68,.12,.08),(.76,.43,.07),(.15,.40,.22),(.10,.29,.54),(.61,.31,.45),(.72,.65,.40),(.37,.20,.08),(.65,.69,.66)]):g.material('CV product'+str(i),c,.52)
atlas=bpy.data.images.load(str(ROOT/'assets-src/textures/convenience-v2/snack-atlas.png'))
for i in range(8):
 g.material('CV pack'+str(i),(1,1,1),.48)
 m=g.MATS['CV pack'+str(i)];n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=atlas;m.node_tree.links.new(n.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
g.material('CV glazing',(.73,.87,.90),.14,.05);glass=g.MATS['CV glazing'];glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.06;glass.surface_render_method='DITHERED'
floor=g.MATS['CV floor'];tex=g.tile('convenience-v2-fine-tile',(.56,.56,.53),'stone');node=floor.node_tree.nodes.new('ShaderNodeTexImage');node.image=bpy.data.images.load(str(tex));floor.node_tree.links.new(node.outputs['Color'],floor.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
# Function arguments are game x/y-up/z; convert to Blender x/-z/y.
def box(name,x,y,z,w,h,d,mat):g.box(name,x,-z,y,w,d,h,'CV '+mat)
def cylinder(name,x,y,z,r,h,mat,n=10):g.cylinder(name,x,-z,y,r,h,'CV '+mat,n)
def packet(zone,x,y,z,kind,i):
 color='product'+str(i%8);pack='pack'+str(i%8)
 if kind=='bottle':
  cylinder(zone,x,y+.10,z,.038,.20,'water');cylinder(zone,x,y+.225,z,.018,.07,'water');cylinder(zone,x,y+.268,z,.024,.023,color);cylinder(zone,x,y+.11,z,.039,.065,color)
 elif kind=='cup':
  g.cylinder(zone,x,-z,y+.068,.054,.135,'CV '+color,10,r2=.069);cylinder(zone,x,y+.141,z,.072,.012,'paper')
 else:
  w=.13 if kind=='bag' else .18;h=.21 if kind=='bag' else .13
  box(zone,x,y+h/2,z,w,h,.065 if kind=='bag' else .12,pack)
  if kind!='bag':box(zone,x,y+h*.60,z+.062,w*.35,h*.12,.004,'paper')
  box(zone,x,y+.016,z,w*.93,.015,.073,'charcoal' if kind=='bag' else color)
def shelf(zone,x,z,width,depth,height=1.5,wall=False):
 box(zone+' base',x,.11,z,width,.22,depth,'charcoal')
 box(zone+' back',x,height/2,z,width,height,.035,'shelf')
 for dx in [-width/2+.025,width/2-.025]:box(zone+' upright',x+dx,height/2,z,.045,height,depth,'shelf')
 for row,h in enumerate([.28,.59,.9,1.21,1.52,1.83]):
  if h>height-.02:continue
  box(zone+' shelf',x,h,z,width,.026,depth,'shelf')
  for side in ([1] if wall else [-1,1]):
   zz=z+side*(depth/2-.10)
   box(zone+' ticket rail',x,h+.037,z+side*(depth/2),width,.044,.017,'paper')
   for c in range(int(width/.19)):
    xx=x-width/2+.11+c*.19
    packet(zone+' goods',xx,h+.015,zz,['bag','cup','carton'][row%3],row*3+c+int(x*7))
    if c%2==0:packet(zone+' goods',xx,h+.015,zz-side*.13,['bag','cup','carton'][row%3],row*3+c+1)

box('Floor',0,-.055,0,9.2,.11,10.2,'floor')
for i in range(-7,8):box('Floor tile joints',i*.6,.003,0,.012,.003,10,'grout')
for i in range(-8,9):box('Floor tile joints',0,.003,i*.6,9,.003,.012,'grout')
for x in [-4.6,4.6]:box('Shop side wall',x,1.6,0,.2,3.2,10.2,'wall')
box('Shop rear wall',0,1.6,-5.05,9.2,3.2,.15,'wall');box('Shop ceiling',0,3.24,0,9.2,.12,10.2,'wall')
for x in [-4.48,4.48]:box('Shop skirting',x,.08,0,.035,.16,10,'charcoal')
for x in [-3.8,-1.4,1.4,3.8]:
 for z in [-3.2,0,3.2]:box('Ceiling LED housing',x,3.14,z,.10,.045,2.55,'shelf');box('Ceiling LED diffuser',x,3.11,z,.065,.017,2.47,'lamp')
for x in [-2,2]:
 box('Ceiling cassette air conditioner',x,3.13,-.7,.86,.13,.86,'paper')
 for d in range(8):box('Air return grille',x-.27+d*.078,3.052,-.7,.029,.008,.58,'charcoal')
# Rear wall of seven stocked refrigerators, about 2.2m tall.
for i in range(7):
 x=-3.6+i*1.2
 box('Refrigerator enclosure',x,1.1,-4.46,1.16,2.2,.92,'charcoal');box('Refrigerator interior',x,1.17,-4.02,1.03,1.85,.035,'paper')
 for y in [.35,.69,1.03,1.37,1.71]:
  box('Refrigerator shelves',x,y,-3.99,1.0,.026,.55,'shelf')
  for c in range(8):packet('Refrigerated goods',x-.43+c*.12,y+.02,-3.79,'bottle' if i<4 else 'carton',c+i)
 for dx in [-.56,.56]:box('Cooler door frames',x+dx,1.22,-3.91,.035,1.90,.05,'charcoal')
 box('Cooler door glass',x,1.21,-3.90,1.07,1.90,.013,'glazing');box('Cooler door handle',x+.43,1.15,-3.85,.023,.54,.045,'shelf')
 box('Cooler top light',x,2.13,-3.95,1.02,.033,.06,'lamp')
box('Cooler header',0,2.34,-4.0,8.4,.25,.17,'charcoal');box('Cooler header accent',0,2.48,-4.0,8.4,.032,.18,'teal')
# Central units run front-back. Rotate their generated geometry once around centre.
for x in [-1.35,1.35]:
 before=set(g.GEOS);zone='Gondola left'if x<0 else'Gondola right';shelf(zone,0,0,3.6,.80,1.53)
 for key in set(g.GEOS)-before:
  vs,faces=g.GEOS[key];g.GEOS[key]=[[(x-vy,vx,vz)for vx,vy,vz in vs],faces]
for x in [-1.35,1.35]:shelf('Endcap '+str(x),x,1.94,.80,.28,1.5,True)
# Wall shelves at left; goods face the middle aisle.
before=set(g.GEOS);shelf('Wall snacks',0,0,5.4,.5,2.2,True)
for key in set(g.GEOS)-before:
 vs,faces=g.GEOS[key];g.GEOS[key]=[[(-4.12-vy,vx+.5,vz)for vx,vy,vz in vs],faces]
# Checkout at front right, a queue and the central aisle remain open.
box('Checkout counter',3.10,.50,3.22,2.15,1.0,1.1,'paper');box('Checkout top',3.10,1.025,3.22,2.22,.065,1.17,'charcoal')
for x in [2.75,3.65]:
 box('Checkout monitor base',x,1.10,3.15,.25,.12,.22,'shelf');box('Checkout monitor',x,1.34,3.15,.39,.35,.075,'charcoal');box('Checkout screen',x,1.34,3.20,.33,.29,.008,'screen')
box('Payment terminal',2.30,1.13,3.5,.16,.15,.20,'charcoal')
shelf('Counter impulse',3.1,3.85,1.8,.26,.84,True)
# Right-hand instant food counter, microwave and hot-water boiler.
box('Service counter',3.95,.47,-.75,.88,.94,4.25,'charcoal');box('Service top',3.95,.96,-.75,.94,.055,4.33,'paper')
for z in [-1.9,-.95]:
 box('Microwave',3.94,1.21,z,.71,.47,.65,'shelf');box('Microwave dark door',3.575,1.21,z,.015,.35,.47,'charcoal')
box('Hot water machine',3.95,1.37,.32,.52,.77,.48,'shelf');box('Water dispenser face',3.68,1.42,.32,.02,.37,.26,'charcoal')
box('Coffee brewer',3.95,1.31,1.25,.56,.65,.54,'charcoal')
for z in [.82,1.04]:cylinder('Paper cups',3.66,1.1,z,.06,.23,'paper')
# Entrance glazing and a short seating ledge; no opaque wall cutaway.
for x in [-4.45,-2.2,-.92,.92,2.25,4.45]:box('Front mullion',x,1.5,5,.055,3,.09,'charcoal')
for x,w in [(-3.32,2.16),(-1.56,1.17),(1.57,1.18),(3.35,2.10)]:box('Front window',x,1.50,5,w,2.95,.02,'glazing')
box('Entry lintel',0,3.02,5,9.1,.12,.14,'charcoal')
for x in [-.87,.87]:box('Entry door stile',x,1.44,4.94,.037,2.88,.055,'charcoal');box('Entry door handle',x*.7,1.10,4.84,.025,.55,.035,'shelf')
box('Door glass',0,1.44,4.96,1.7,2.85,.015,'glazing')
box('Window bar',-3.08,.98,4.54,2.35,.065,.44,'oak')
for x in [-3.8,-2.45]:
 cylinder('Window stool seat',x,.65,3.85,.22,.075,'oak',16)
 for dx,dz in [(-.13,-.13),(-.13,.13),(.13,-.13),(.13,.13)]:box('Stool legs',x+dx,.31,3.85+dz,.035,.62,.035,'charcoal')
box('Entry mat',0,.011,4.15,1.6,.022,1.1,'rubber')
box('Umbrella basket',-2.72,.25,2.72,.50,.5,.50,'charcoal')
for i in range(6):
 x=-2.87+(i%3)*.14;z=2.60+(i//3)*.22
 cylinder('Umbrella folded canopy',x,.71,z,.045,.58,'product'+str(i%3+2),8);cylinder('Umbrella handle',x,1.08,z,.018,.19,'charcoal',8)
# Exterior apron, pavement and street context prevent a floating room in blue sky.
box('Outside pavement',0,-.10,8.0,20,.16,6,'floor');box('Outside roadway',0,-.18,13,36,.13,4,'charcoal')
for x in range(-12,14,4):
 box('Neighbour building',x,3.0,18,3.7,6,3,'wall')
 for y in [1.4,3.8]:box('Neighbour glazing',x,y,16.46,2.8,1.5,.06,'water')
g.flush()
# Every printed box face samples exactly one authored tile, with safe inner margins.
for o in bpy.context.scene.objects:
 if o.type!='MESH' or not o.data.materials:continue
 name=o.data.materials[0].name
 if not name.startswith('CV pack'):continue
 i=int(name.removeprefix('CV pack'));col=i%4;row=i//4;u0=col/4+.004;u1=(col+1)/4-.004;v0=(1-row)/2+.004;v1=(2-row)/2-.004
 for face in o.data.polygons:
  for li,uv in zip(face.loop_indices,[(u0,v0),(u1,v0),(u1,v1),(u0,v1)]):o.data.uv_layers.active.data[li].uv=uv
scene=bpy.context.scene;scene.world=bpy.data.worlds.new('Shop ambient');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.72,.78,.83,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.35
for x in [-2.6,2.6]:
 for z in [-2.5,2.5]:
  d=bpy.data.lights.new('Shop ceiling softbox','AREA');d.energy=140;d.shape='DISK';d.size=3;o=bpy.data.objects.new(d.name,d);scene.collection.objects.link(o);o.location=(x,-z,3.02)
camd=bpy.data.cameras.new('Target matching entrance camera');cam=bpy.data.objects.new(camd.name,camd);scene.collection.objects.link(cam);cam.location=(0,-4.6,1.65);cam.rotation_euler=(Vector((0,2.0,1.2))-cam.location).to_track_quat('-Z','Y').to_euler();camd.lens=22;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True;scene.render.resolution_x=1280;scene.render.resolution_y=800;scene.render.resolution_percentage=100
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'convenience-v2.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'convenience.glb'),export_format='GLB',export_yup=True,export_animations=False,export_lights=False,export_cameras=False)
meta=json.loads((ROOT/'public/assets/life/convenience.json').read_text());meta.update(glb='/assets/life/convenience-v2/convenience.glb',interiorRevision='convenience-v2',floorY=.012,bounds=[-4.4,4.4,-4.85,4.85],walkBounds=dict(minX=-4.4,maxX=4.4,minZ=-4.85,maxZ=4.85),colliders=[dict(x=x,z=.1,width=.9,depth=4.0)for x in [-1.35,1.35]]+[dict(x=0,z=-4.46,width=8.6,depth=1.02),dict(x=-4.12,z=-.5,width=.6,depth=5.5),dict(x=3.95,z=-.75,width=1.0,depth=4.4),dict(x=3.1,z=3.22,width=2.3,depth=1.3),dict(x=-3.08,z=4.54,width=2.4,depth=.55),dict(x=-2.72,z=2.72,width=.6,depth=.6)]+[dict(x=x,z=3.85,width=.5,depth=.5)for x in [-3.8,-2.45]],views=[dict(id='display',position=[0,1.462,2.85],target=[-2.72,1.0,2.72]),dict(id='exit',position=[0,1.462,3.4],target=[0,1.4,7]),dict(id='aisle',position=[0,1.462,1.6],target=[0,1.4,-4])],lights=[dict(position=[x,2.85,z],intensity=16,color=[.94,.97,1])for x in [-2.5,2.5]for z in [-2.5,2.5]])
meta.pop('lightmap',None);(ROOT/'public/assets/life/convenience.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2))
(OUT/'production.json').write_text(json.dumps(dict(target='assets-src/targets/convenience-v2/interior-target.png',room=[9,10,3.2],source='CU/GS25 reference study; fictional interior and unbranded products',meshCount=len([o for o in scene.objects if o.type=='MESH']),seed=919),indent=2))
print('CONVENIENCE_V2_READY',flush=True)
