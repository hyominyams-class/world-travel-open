"""Library spatial revision: human-scale furniture in a larger authored reading room.
Production only: creates editable source; no render or validation is run here.
Blender --background --python-exit-code 1 --python tools/blender/expand_library.py
"""
import bpy, importlib.util, math, json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('remodel',Path(__file__).with_name('remodel_journey_interiors.py'))
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
p=r.p
meta=r.library()
# 1. Replace the envelope, retaining detailed book geometry at its real size.
r.remove(['Floor','Ceiling','Side wall','Skirting','Back wall','Front wall','Door lintel','Entry jamb','Window side pier','Window breast','Window header','Library window frame','Library glass','Window deep sill','Window inner reveal','Acoustic ceiling','Reading pendant','Pendant cable','Reading table','Outside','Planter','Plant','Leaf'])
for o in list(bpy.context.scene.objects):
 n=o.name
 if n.startswith('Library bound volumes'):
  for v in o.data.vertices:
   if v.co.x>2.5 and v.co.y<0:v.co.x+=1.8
   else:v.co.y+=1.3
 elif n.startswith(('Library continuous','Library inset','Library cabinet','Library shelf','Library cornice','Shelf support','Display_book','Face-out')):o.location.y+=1.3
 elif n.startswith('Side bookcase'):o.location.x+=1.8
 elif n.startswith('Window bench'):o.location.x-=2.0
 elif n.startswith(('Checkout','Desk fluting')):o.location.x+=1.35;o.location.y-=2.1
 elif n.startswith(('Door lower','Door top','Door stile','Entry glass','Brass kick','Entry pull','Exit mat')):o.location.y-=1.5
p.room(10.8,9,3.6)
bpy.data.objects.remove(bpy.data.objects['Side wall'],do_unlink=True)
for x in [-3.25,3.25]:p.box('Front wall',(x,-4.5,1.8),(4.30,.25,3.6),'wall')
p.box('Door lintel',(0,-4.5,3.1),(2.2,.35,1.0),'stone')
for x in [-1.04,1.04]:p.box('Entry jamb',(x,-4.56,1.35),(.20,.42,2.7),'stone')
p.box('Entry transom',(0,-4.54,2.48),(1.92,.07,.27),'window_glass')
# Tall side openings retain deep stone reveals and several distinct window bays.
for y in [-4.13,4.13]:p.box('Window side pier',(-5.4,y,1.8),(.22,.74,3.6),'wall')
p.box('Window breast',(-5.4,0,.38),(.22,7.55,.76),'wall')
p.box('Window header',(-5.4,0,3.32),(.24,7.55,.56),'wall')
for y in [-3.65,-1.22,1.22,3.65]:
 p.box('Window stone return',(-5.27,y,1.90),(.40,.14,2.35),'stone',.012)
 p.box('Window timber mullion',(-5.41,y,1.90),(.12,.065,2.32),'oak',.005)
for y in [-2.44,0,2.44]:
 p.box('Library glass',(-5.43,y,1.90),(.014,2.30,2.25),'window_glass',0)
 p.box('Window deep sill',(-5.19,y,.75),(.52,2.34,.075),'stone',.012)
for z in [.79,3.02]:p.box('Window timber rail',(-5.41,0,z),(.12,7.37,.065),'oak',.006)
p.box('Outside landing',(0,-6.7,-.09),(12,4.4,.18),'stone')
# 2. Reading bays at left, checkout at right, generous unobstructed central aisle.
for y in [-1.5,1.5]:
 p.box('Reading table',(-3.90,y,.75),(.84,.76,.055),'oak',.016)
 for x in [-4.23,-3.57]:
  for yy in [y-.28,y+.28]:p.box('Reading table leg',(x,yy,.37),(.045,.045,.73),'oak',.005)
# A shallow low bookcase adds room depth without entering the central route.
p.box('Low return cabinet',(3.7,3.94,.54),(2.1,.50,1.08),'Library oak dark',.01)
for z in [.12,.55,1.08]:p.box('Low return shelf',(3.7,3.67,z),(2.14,.56,.035),'oak',.007)
for x in [2.63,3.7,4.77]:p.box('Low return stile',(x,3.90,.60),(.04,.50,1.05),'oak',.006)
for i in range(7):p.book('Return display',2.88+i*.27,3.63,.57,i%8)
# 3. High ceiling with recessed acoustic rafts and warm reading fixtures.
for x in [-3.6,-1.2,1.2,3.6]:
 for y in [-3,-1,1,3]:p.box('Acoustic ceiling panel',(x,y,3.54),(2.28,1.85,.045),'wall',.005)
for x,y in [(-3.65,-1.5),(-3.65,1.5),(0,2.6),(3.2,-1.5)]:
 p.box('Reading pendant rail',(x,y,3.08),(1.30,.12,.09),'Library oak dark',.008)
 p.box('Reading pendant diffuser',(x,y,3.03),(1.20,.08,.012),'lamp',.002)
 for dx in [-.48,.48]:p.cyl('Pendant cable',(x+dx,y,3.32),.004,.40,'dark',8)
# 4. Separate floor, oak and textile response; reuse licensed source PBR maps.
floor=p.M['stone'].copy();floor.name='Library honed floor';floor.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.43,.44,.40,1)
floor.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.78
for link in list(floor.node_tree.links):
 if link.to_socket.name=='Roughness':floor.node_tree.links.remove(link)
bpy.data.objects['Floor'].data.materials[0]=floor
# Oak keeps its grain map with a satin response and stronger, bounded micro-normal.
for name in ['oak','stone']:
 m=p.M[name]
 for node in m.node_tree.nodes:
  if node.type=='NORMAL_MAP':node.inputs['Strength'].default_value=.28 if name=='oak' else .13
for name in ['Library linen','linen','paper','Page edges']:
 p.M[name].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.95
# Fine floor joints are actual narrow recess-colour strips, avoiding heavy black grid lines.
for x in [-4.05,-2.70,-1.35,0,1.35,2.70,4.05]:p.box('Floor fine joint',(x,0,.001),(.002,8.98,.001),'stone',0)
for y in [-3,-1.5,0,1.5,3]:p.box('Floor fine joint',(0,y,.001),(10.78,.002,.001),'stone',0)
meta.update(bounds=[-5.15,5.15,-4.25,4.25],interiorRevision='library-space-v2',floorY=.015)
meta['walkBounds']={'minX':-5.15,'maxX':5.15,'minZ':-4.25,'maxZ':4.25}
meta['colliders']=[
 {'x':0,'z':-3.92,'width':5.96,'depth':.62},
 {'x':4.83,'z':1.15,'width':.50,'depth':1.72},
 {'x':-4.77,'z':-.05,'width':.90,'depth':3.60},
 {'x':3.21,'z':1.5,'width':1.75,'depth':.94},
 {'x':3.7,'z':-3.94,'width':2.16,'depth':.62},
 *[{'x':-3.90,'z':z,'width':.90,'depth':.82} for z in [-1.5,1.5]],
 *[{'x':-2.92,'z':z,'width':.64,'depth':.64} for z in [-1.5,1.5]],
 {'x':1.3,'z':3.95,'width':.36,'depth':.36}]
meta['lights']=[{'position':[x,3.02,z],'intensity':3.2,'color':[1,.90,.76]} for x,z in [(-3.65,-1.5),(-3.65,1.5),(0,-2.6),(3.2,1.5)]]
meta['views']=[
 {'id':'entrance','position':[-.7,1.45,2.4],'target':[-.4,1.1,-3.2],'fov':.88},
 {'id':'shelf','position':[0,1.45,-2.5],'target':[0,1.1,-3.9],'fov':.88},
 {'id':'checkout','position':[1.85,1.45,1.5],'target':[3.2,1,1.5],'fov':.88},
 {'id':'exit','position':[0,1.45,3.2],'target':[0,1.2,5.5],'fov':.88}]
r.OUT=ROOT/'assets-src/blender/library-space-v2';r.OUT.mkdir(parents=True,exist_ok=True)
r.save('library',meta)
