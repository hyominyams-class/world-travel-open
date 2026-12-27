"""A walkable 7.4 x 8.2 m fictional room, with original-size furniture and a clear central aisle.
Writes a new derivative GLB and repoints apartment metadata; preserves old Blender/GLB sources.
"""
import bpy,json,math,importlib.util,hashlib
from pathlib import Path
from io_scene_gltf2.io.exp import meshopt
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life';SRC=ROOT/'assets-src/blender/life'
def module(name):
 spec=importlib.util.spec_from_file_location(name,Path(__file__).with_name(name+'.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
p=module('build_life_places');scenery=module('life_scenery');p.init()
p.material('Room sage fabric',(.23,.33,.27),.95)
p.material('Room bedding',(.67,.68,.59),.94)
p.material('Room curtain',(.68,.64,.53),.97)
p.material('Room soft plaster',(.71,.70,.64),.9)
p.material('Room rug',(.31,.37,.31),1)
# Each enclosing plane remains separately named for the camera cutaway.
p.box('Room floor',(0,0,-.07),(7.4,8.2,.14),'stone',.008)
p.box('Room ceiling',(0,0,3.18),(7.65,8.45,.16),'wall',.008)
for x in [-3.7,3.7]:p.box('Room side wall '+str(x),(x,0,1.55),(.18,8.2,3.1),'wall',.01)
p.box('Room rear wall breast',(0,4.1,.36),(7.4,.18,.72),'wall',.01)
p.box('Room rear wall header',(0,4.1,2.96),(7.4,.18,.28),'wall',.01)
for x in [-3.47,3.47]:p.box('Room rear wall pier '+str(x),(x,4.1,1.77),(.46,.18,2.1),'wall',.01)
# Front wall has a distinct door bay, but may fade when it occludes the third-person camera.
for x,w in [(-3.05,1.30),(1.48,4.45)]:p.box('Room front wall '+str(x),(x,-4.1,1.55),(w,.18,3.1),'wall',.01)
p.box('Room front wall lintel',(-1.76,-4.1,2.72),(1.48,.18,.76),'wall',.01)
p.box('Entry door',(-1.76,-4.075,1.18),(1.36,.075,2.32),'sage',.025)
for x in [-2.49,-1.03]:p.box('Entry casing',(x,-3.99,1.2),(.095,.09,2.4),'oak',.009)
p.box('Entry casing',(-1.76,-3.99,2.4),(1.55,.09,.10),'oak',.009)
p.tube('Entry lever',[(-1.22,-3.995,1.12),(-1.22,-3.94,1.12),(-1.42,-3.94,1.12)],.013,'brass')
# Metre-scaled plank UVs; room expansion changes plank count, not material scale.
for i in range(37):
 x=-3.6+i*.20
 for j in range(8):
  y=-3.57+j*1.02
  p.box('Oak floor plank',(x,y,.011),(.196,1.015,.022),'oak',.001)
for x in [-3.595,3.595]:p.box('Room skirting',(x,0,.075),(.025,8.1,.15),'oak',.004)
for y in [-3.995,3.995]:p.box('Room skirting',(0,y,.075),(7.15,.025,.15),'oak',.004)
p.window(0,4.075,6.05,2.04,.76)
for side in [-1,1]:
 vs=[]
 for j in range(33):
  x=side*3.10+(j-16)*.025;yy=3.87+.045*math.cos(j*math.pi/2)
  vs.extend([(x,yy,.10),(x,yy,2.89)])
 p.mesh('Curtain',vs,[(i*2,i*2+2,i*2+3,i*2+1) for i in range(32)],'Room curtain',True)
p.tube('Curtain rail',[(-3.55,3.87,2.94),(3.55,3.87,2.94)],.017,'brass')
# Window study desk and a tucked-in chair.
p.box('Study desktop',(-.30,3.43,.78),(2.4,.68,.06),'oak',.016)
for x in [-1.38,.78]:
 for y in [3.18,3.66]:p.box('Study leg',(x,y,.39),(.05,.05,.76),'metal',.007)
p.box('Study drawer',(.46,3.44,.66),(.65,.54,.17),'oak',.012)
p.box('Desk chair seat',(-.2,2.74,.47),(.49,.47,.085),'Room sage fabric',.04)
for x in [-.40,0]:
 for y in [2.55,2.93]:p.box('Desk chair leg',(x,y,.235),(.034,.034,.44),'oak',.006)
p.box('Desk chair back',(-.2,2.97,.75),(.47,.07,.48),'Room sage fabric',.035)
p.book('Study book',.42,3.35,.815,0,True)
p.book('Study book',.71,3.42,.815,4,True)
p.cyl('Desk lamp base',(-1.22,3.46,.837),.11,.04,'brass',32)
p.tube('Desk lamp stem',[(-1.22,3.46,.85),(-1.22,3.46,1.22),(-1.09,3.37,1.36)],.014,'brass')
p.lathe('Desk lamp shade',(-1.09,3.37,1.25),[(.14,0),(.09,.12),(.025,.14)],'sage',32)
# Sleeping alcove: bed, rounded mattress, blanket and pillows at human proportions.
p.box('Bed oak platform',(2.60,1.30,.27),(1.73,2.25,.37),'oak',.035)
p.box('Bed shadow plinth',(2.60,1.30,.09),(1.49,2.05,.18),'dark',.024)
p.box('Bed mattress',(2.60,1.30,.555),(1.64,2.15,.24),'Room bedding',.09)
p.box('Bed quilt',(2.60,.95,.716),(1.66,1.45,.12),'Room sage fabric',.055)
for x in [2.20,2.99]:p.box('Bed pillow',(x,2.05,.735),(.67,.48,.16),'Room bedding',.075)
p.box('Bed headboard',(2.60,2.50,.74),(1.87,.12,1.25),'oak',.025)
for i in range(14):p.box('Headboard fine slat',(1.77+i*.127,2.425,.86),(.065,.04,.92),'oak',.006)
p.box('Bedside cabinet',(1.30,2.05,.31),(.57,.59,.59),'oak',.018)
p.box('Bedside stone top',(1.30,2.05,.63),(.60,.62,.05),'stone',.012)
p.book('Bedside book',1.29,2.04,.66,3,True)
# Full-height wardrobe sits against a side wall, leaving the centre open.
p.box('Wardrobe',(-3.23,1.38,1.18),(.68,2.42,2.31),'oak',.025)
for y in [.78,1.98]:
 p.box('Wardrobe inset',(-2.873,y,1.22),(.024,1.13,2.14),'wall',.016)
 p.tube('Wardrobe pull',[(-2.85,y+.42,1.0),(-2.79,y+.42,1.0),(-2.79,y+.42,1.43),(-2.85,y+.42,1.43)],.009,'brass')
# Lounge zone, a low rug and coffee table.
p.box('Lounge sofa base',(-2.30,-1.93,.27),(2.03,.87,.40),'oak',.04)
for x in [-3.10,-1.50]:
 for y in [-2.22,-1.63]:p.cyl('Lounge sofa foot',(x,y,.059),.045,.072,'dark',16)
p.box('Lounge back',(-2.30,-2.30,.66),(2.05,.17,.71),'Room sage fabric',.075)
for x in [-3.27,-1.33]:p.box('Lounge arm',(x,-1.94,.56),(.16,.87,.49),'Room sage fabric',.065)
for x in [-2.75,-1.85]:p.box('Lounge cushion',(x,-1.88,.515),(.87,.69,.16),'Room sage fabric',.065)
p.box('Lounge rug',(-2.18,-.98,.029),(2.62,2.42,.010),'Room rug',.02)
p.cyl('Coffee table',(-2.25,-.49,.43),.47,.055,'oak',48)
for a in [0,2.1,4.2]:p.tube('Coffee table leg',[(-2.25+math.cos(a)*.34,-.49+math.sin(a)*.34,.025),(-2.25+math.cos(a)*.23,-.49+math.sin(a)*.23,.41)],.024,'metal')
p.book('Coffee table book',-2.36,-.48,.462,5,True)
p.lathe('Small ceramic vase',(-2.10,-.39,.46),[(.04,0),(.07,.05),(.055,.13),(.025,.18),(.022,.20)],'ceramic',32)
# Low display shelf along the opposite wall.
p.box('Bookcase backing',(3.48,-2.34,.69),(.055,1.93,1.29),'wall',.012)
for y in [-3.33,-1.35]:p.box('Bookcase side',(3.24,y,.69),(.52,.055,1.34),'oak',.009)
for z in [.06,.48,.91,1.36]:p.box('Bookcase shelf',(3.25,-2.34,z),(.55,2.04,.044),'oak',.009)
for i in range(14):
 ob=p.box('Shelf book',(3.20,-3.16+i*.118,.65),(.25,.046,.30),'book'+str(i%8),.002)
p.box('Entry storage',(-3.27,-3.16,.43),(.60,1.15,.80),'oak',.025)
p.box('Entry stone top',(-3.27,-3.16,.86),(.63,1.19,.06),'stone',.016)
p.box('Entry rug',(.2,-3.12,.029),(2.35,1.26,.010),'wetmat',.035)
# Ceiling light and restrained acoustic ribs are room features, not wearable items.
p.box('Ceiling light canopy',(0,0,3.06),(1.38,.66,.075),'dark',.025)
p.box('Ceiling light diffuser',(0,0,3.015),(1.23,.52,.028),'lamp',.018)
for y in [-3.25,-1.9,1.65]:p.light_strip(0,y,3.075,1.1)
scenery.materials(p);scenery.apartment_exterior(p)
bpy.ops.file.pack_all();source=SRC/'apartment-third-person.blend';bpy.ops.wm.save_as_mainfile(filepath=str(source))
# Retain independently fading enclosing planes. Batch furniture and exterior by material.
bpy.ops.object.select_all(action='DESELECT');objects=[o for o in bpy.context.scene.objects if o.type in ('MESH','CURVE')]
for ob in objects:ob.select_set(True)
bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.convert(target='MESH')
groups={}
for ob in list(bpy.context.scene.objects):
 if ob.type!='MESH' or not ob.data.materials:continue
 key=ob.name if ob.name.startswith(('Room side wall','Room front wall','Room rear wall','Room ceiling')) else ('Exterior_' if ob.name.startswith('Scenery') else 'Room_')+ob.data.materials[0].name
 groups.setdefault(key,[]).append(ob)
for name,obs in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for ob in obs:ob.select_set(True)
 bpy.context.view_layer.objects.active=obs[0]
 if len(obs)>1:bpy.ops.object.join()
 bpy.context.object.name=name
 bpy.context.object.modifiers.new('Portable tangent triangulation','TRIANGULATE')
bits=meshopt.EXP_FILTER_BITS
try:
 meshopt.EXP_FILTER_BITS=20
 path=OUT/'apartment-third-person.glb'
 bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_apply=True,export_tangents=True,export_animations=False,export_lights=False,export_cameras=False,export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
finally:meshopt.EXP_FILTER_BITS=bits
module('build_scenery_kit').strip_unused_tangents(path)
meta_path=OUT/'apartment.json';previous=json.loads(meta_path.read_text());versions=SRC/'versions';versions.mkdir(exist_ok=True)
backup=versions/'apartment-before-third-person.json'
if not backup.exists():backup.write_text(json.dumps(previous,ensure_ascii=False,indent=2)+'\n')
meta={'id':'apartment','glb':'/assets/life/apartment-third-person.glb','floorY':.025,'walkBounds':{'minX':-3.49,'maxX':3.49,'minZ':-3.88,'maxZ':3.88},
 'spawn':[.35,1.475,1.9],'lookAt':[-.3,1.1,-3.4],'meterPosition':[-.35,.955,-3.28],'windowPlaneZ':-4.06,'windowWidth':6.05,
 'views':[{'id':'forecast','position':[.35,1.475,1.9],'target':[-.3,1.1,-3.4]},{'id':'pack','position':[.35,1.475,2.5],'target':[-1.76,1.2,4.0]},{'id':'home','position':[.1,1.475,.9],'target':[2.2,1,-1.3]}],
 'colliders':[{'x':-.3,'z':-3.43,'width':2.4,'depth':.68},{'x':-.2,'z':-2.76,'width':.51,'depth':.52},{'x':2.60,'z':-1.30,'width':1.76,'depth':2.40},{'x':1.30,'z':-2.05,'width':.60,'depth':.62},{'x':-3.23,'z':-1.38,'width':.70,'depth':2.45},{'x':-2.30,'z':1.95,'width':2.20,'depth':.90},{'x':-2.25,'z':.49,'width':.94,'depth':.94},{'x':3.25,'z':2.34,'width':.57,'depth':2.06},{'x':-3.27,'z':3.16,'width':.63,'depth':1.19}],
 'collisionPolygons':[],'lights':[{'position':[0,2.92,0],'intensity':6,'color':[1,.88,.73]},{'position':[-.3,2.8,-3.0],'intensity':4,'color':[.88,.94,1]},{'position':[-2.3,2.7,1.9],'intensity':3,'color':[1,.86,.70]}],
 'source':{'script':'tools/blender/build_third_person_apartment.py','editable':'assets-src/blender/life/apartment-third-person.blend','authoredDimensionsM':[7.4,8.2,3.1],'priorInteriorDimensionsM':[3.5,4,2.3],'scope':'Fictional walkable apartment; authored dimensions, not surveyed property','materials':'Existing ambientCG/Poly Haven CC0 source ledger; no new generated texture'}}
meta_path.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
report={'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'source':str(source.relative_to(ROOT)),'roomDimensionsM':[7.4,8.2,3.1],'meshBatches':len(groups),'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type=='MESH')}
(ROOT/'reports/THIRD_PERSON_APARTMENT.json').write_text(json.dumps(report,indent=2)+'\n');print('THIRD_PERSON_APARTMENT_READY',json.dumps(report),flush=True)
